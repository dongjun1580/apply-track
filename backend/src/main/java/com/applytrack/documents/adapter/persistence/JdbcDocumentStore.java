package com.applytrack.documents.adapter.persistence;

import com.applytrack.documents.application.AppendVersionInput;
import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentFailure;
import com.applytrack.documents.application.DocumentPage;
import com.applytrack.documents.application.DocumentStore;
import com.applytrack.documents.application.StoredAppend;
import com.applytrack.documents.application.StoredDocument;
import com.applytrack.documents.application.StoredSubmitted;
import com.applytrack.documents.application.StoredVersion;
import com.applytrack.documents.application.SubmitDocumentInput;
import com.applytrack.documents.domain.DocumentFingerprints;
import com.applytrack.documents.domain.DocumentKind;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcDocumentStore implements DocumentStore {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcDocumentStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public StoredDocument createLibraryDocument(UUID owner, CreateDocumentInput input) {
        var existing = findOwnedByCreationRequest(owner, input.requestId());
        if (existing.isPresent()) {
            return replayCreation(existing.get(), input);
        }
        try {
            return write.execute(tx -> insertLibraryDocument(owner, input));
        } catch (DataIntegrityViolationException error) {
            var winner = findOwnedByCreationRequest(owner, input.requestId());
            if (winner.isEmpty()) {
                throw error;
            }
            return replayCreation(winner.get(), input);
        }
    }

    public Optional<StoredDocument> findOwnedByCreationRequest(UUID owner, UUID requestId) {
        var rows = jdbc.query("""
                select d.id, d.owner_id, d.request_id, d.kind, d.title, d.in_library, d.revision,
                       d.creation_fingerprint, d.created_at, d.updated_at,
                       v.id as version_id, v.file_asset_id, v.version_no, v.request_id as version_request_id,
                       v.created_at as version_created_at
                from document d
                join document_version v on v.document_id = d.id
                where d.owner_id = ? and d.request_id = ?
                  and v.version_no = (select max(version_no) from document_version where document_id = d.id)
                """, this::mapDocument, owner, requestId);
        return rows.stream().findFirst();
    }

    public StoredDocument visibleDocument(UUID owner, UUID documentId) {
        return findVisible(owner, documentId).orElseThrow(DocumentFailure.MissingDocument::new);
    }

    public DocumentPage<StoredDocument> listVisible(UUID owner, int page, int size) {
        long total = jdbc.queryForObject(
                "select count(*) from document where owner_id = ? and in_library",
                Long.class,
                owner
        );
        var items = jdbc.query("""
                select d.id, d.owner_id, d.request_id, d.kind, d.title, d.in_library, d.revision,
                       d.creation_fingerprint, d.created_at, d.updated_at,
                       v.id as version_id, v.file_asset_id, v.version_no, v.request_id as version_request_id,
                       v.created_at as version_created_at
                from document d
                join document_version v on v.document_id = d.id
                where d.owner_id = ? and d.in_library
                  and v.version_no = (select max(version_no) from document_version where document_id = d.id)
                order by d.created_at desc, d.id
                limit ? offset ?
                """, this::mapDocument, owner, size, (long) page * size);
        return pageOf(items, page, size, total);
    }

    public StoredAppend appendVersion(UUID owner, UUID documentId, AppendVersionInput input) {
        try {
            return write.execute(tx -> appendLocked(owner, documentId, input));
        } catch (DataIntegrityViolationException error) {
            var replayed = replayAppend(owner, documentId, input);
            if (replayed != null) {
                return replayed;
            }
            throw error;
        }
    }

    public DocumentPage<StoredVersion> listVisibleVersions(UUID owner, UUID documentId, int page, int size) {
        visibleDocument(owner, documentId);
        long total = jdbc.queryForObject(
                "select count(*) from document_version where document_id = ? and owner_id = ?",
                Long.class,
                documentId,
                owner
        );
        var items = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no, v.request_id, v.created_at,
                       d.kind, d.title, d.in_library
                from document_version v
                join document d on d.id = v.document_id
                where v.document_id = ? and v.owner_id = ?
                order by v.version_no desc
                limit ? offset ?
                """, this::mapVersion, documentId, owner, size, (long) page * size);
        return pageOf(items, page, size, total);
    }

    public void hide(UUID owner, UUID documentId) {
        write.executeWithoutResult(tx -> {
            var locked = lockOwnedDocument(owner, documentId);
            if (locked == null) {
                throw new DocumentFailure.MissingDocument();
            }
            if (!locked.inLibrary()) {
                return;
            }
            jdbc.update("""
                    update document
                    set in_library = false, revision = revision + 1, updated_at = ?
                    where id = ? and owner_id = ?
                    """, nowMicros(), documentId, owner);
        });
    }

    public StoredVersion ownedVersion(UUID owner, UUID versionId) {
        var rows = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no, v.request_id, v.created_at,
                       d.kind, d.title, d.in_library
                from document_version v
                join document d on d.id = v.document_id
                where v.id = ? and v.owner_id = ?
                """, this::mapVersion, versionId, owner);
        return rows.stream().findFirst().orElseThrow(DocumentFailure.MissingVersion::new);
    }

    public List<StoredSubmitted> listSubmitted(UUID owner, UUID applicationId) {
        requireOwnedActiveApplication(owner, applicationId, false);
        return jdbc.query("""
                select s.id, s.application_id, s.owner_id, s.kind, s.document_id, s.document_version_id,
                       s.letter_version_id, s.request_id, s.request_fingerprint, s.created_at,
                       v.version_no, v.file_asset_id, d.title
                from submitted_document s
                left join document_version v on v.id = s.document_version_id
                left join document d on d.id = s.document_id
                where s.application_id = ? and s.owner_id = ?
                order by s.kind, s.created_at, s.id
                """, this::mapSubmitted, applicationId, owner);
    }

    public StoredSubmitted submitExistingVersion(UUID owner, UUID applicationId, SubmitDocumentInput input) {
        return submit(owner, applicationId, input, null);
    }

    public StoredSubmitted submitDirectFile(UUID owner, UUID applicationId, SubmitDocumentInput input, String hiddenTitle) {
        return submit(owner, applicationId, input, hiddenTitle);
    }

    public StoredSubmitted submitLetterVersion(UUID owner, UUID applicationId, SubmitDocumentInput input) {
        return submit(owner, applicationId, input, null);
    }

    public Optional<StoredSubmitted> findSubmittedByRequest(UUID owner, UUID requestId) {
        var rows = jdbc.query("""
                select s.id, s.application_id, s.owner_id, s.kind, s.document_id, s.document_version_id,
                       s.letter_version_id, s.request_id, s.request_fingerprint, s.created_at,
                       v.version_no, v.file_asset_id, d.title
                from submitted_document s
                left join document_version v on v.id = s.document_version_id
                left join document d on d.id = s.document_id
                where s.owner_id = ? and s.request_id = ?
                """, this::mapSubmitted, owner, requestId);
        return rows.stream().findFirst();
    }

    private StoredDocument insertLibraryDocument(UUID owner, CreateDocumentInput input) {
        var raced = findOwnedByCreationRequest(owner, input.requestId());
        if (raced.isPresent()) {
            return replayCreation(raced.get(), input);
        }
        UUID documentId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        var now = nowMicros();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, in_library, revision, creation_fingerprint, created_at, updated_at)
                values (?, ?, ?, ?, ?, true, 0, ?, ?, ?)
                """, documentId, owner, input.requestId(), input.kind(), input.title(), input.fingerprint(), now, now);
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id, created_at)
                values (?, ?, ?, ?, 1, ?, ?)
                """, versionId, documentId, owner, input.fileId(), input.requestId(), now);
        return visibleDocument(owner, documentId);
    }

    private StoredDocument replayCreation(StoredDocument existing, CreateDocumentInput input) {
        if (!input.fingerprint().equals(existing.creationFingerprint())) {
            throw new DocumentFailure.RequestConflict();
        }
        return existing;
    }

    private StoredAppend appendLocked(UUID owner, UUID documentId, AppendVersionInput input) {
        var locked = lockOwnedDocument(owner, documentId);
        if (locked == null || !locked.inLibrary()) {
            throw new DocumentFailure.MissingDocument();
        }
        var existing = findVersionByRequest(documentId, input.requestId());
        if (existing.isPresent()) {
            return replayExistingAppend(locked, existing.get(), input);
        }
        if (locked.revision() != input.revision()) {
            throw new DocumentFailure.RevisionConflict();
        }
        int nextVersion = locked.latestVersion().versionNo() + 1;
        UUID versionId = UUID.randomUUID();
        var now = nowMicros();
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """, versionId, documentId, owner, input.fileId(), nextVersion, input.requestId(), now);
        jdbc.update("""
                update document
                set revision = revision + 1, updated_at = ?
                where id = ? and owner_id = ?
                """, now, documentId, owner);
        var version = findVersionByRequest(documentId, input.requestId()).orElseThrow();
        return new StoredAppend(documentId, locked.revision() + 1, version);
    }

    private StoredAppend replayAppend(UUID owner, UUID documentId, AppendVersionInput input) {
        var document = findOwned(owner, documentId);
        if (document.isEmpty() || !document.get().inLibrary()) {
            return null;
        }
        var existing = findVersionByRequest(documentId, input.requestId());
        if (existing.isEmpty()) {
            return null;
        }
        return replayExistingAppend(document.get(), existing.get(), input);
    }

    private StoredAppend replayExistingAppend(StoredDocument document, StoredVersion existing, AppendVersionInput input) {
        if (!existing.fileId().equals(input.fileId())) {
            throw new DocumentFailure.RequestConflict();
        }
        return new StoredAppend(document.id(), document.revision(), existing);
    }

    private StoredSubmitted submit(UUID owner, UUID applicationId, SubmitDocumentInput input, String hiddenTitle) {
        try {
            return write.execute(tx -> submitLocked(owner, applicationId, input, hiddenTitle));
        } catch (DataIntegrityViolationException error) {
            requireOwnedActiveApplication(owner, applicationId, false);
            var winner = findSubmittedByRequest(owner, input.requestId());
            if (winner.isPresent()) {
                return replaySubmitted(winner.get(), applicationId, input);
            }
            if (submittedKindExists(owner, applicationId, input.kind())) {
                throw new DocumentFailure.SubmittedDocumentExists();
            }
            throw error;
        }
    }

    private StoredSubmitted submitLocked(UUID owner, UUID applicationId, SubmitDocumentInput input, String hiddenTitle) {
        var application = lockOwnedActiveApplication(owner, applicationId);
        if (application == null) {
            throw new DocumentFailure.MissingApplication();
        }
        var replay = findSubmittedByRequest(owner, input.requestId());
        if (replay.isPresent()) {
            return replaySubmitted(replay.get(), applicationId, input);
        }
        if (!"SUBMITTED".equals(application.submissionStatus())) {
            throw new DocumentFailure.ApplicationNotSubmitted();
        }
        if (submittedKindExists(owner, applicationId, input.kind())) {
            throw new DocumentFailure.SubmittedDocumentExists();
        }
        UUID documentId = null;
        UUID versionId = null;
        UUID letterVersionId = null;
        if (input.usesLetterVersion()) {
            requireConfirmedCoverLetter(owner, applicationId, input.letterVersionId());
            letterVersionId = input.letterVersionId();
        } else if (input.usesExistingVersion()) {
            var version = ownedVersion(owner, input.documentVersionId());
            if (!version.documentKind().equals(input.kind())) {
                throw new DocumentFailure.Invalid();
            }
            documentId = version.documentId();
            versionId = version.id();
        } else {
            documentId = UUID.randomUUID();
            versionId = UUID.randomUUID();
            var now = nowMicros();
            UUID hiddenRequestId = UUID.randomUUID();
            String fingerprint = DocumentFingerprints.creation(
                    DocumentKind.valueOf(input.kind()),
                    hiddenTitle,
                    input.fileId()
            );
            jdbc.update("""
                    insert into document(id, owner_id, request_id, kind, title, in_library, revision, creation_fingerprint, created_at, updated_at)
                    values (?, ?, ?, ?, ?, false, 0, ?, ?, ?)
                    """, documentId, owner, hiddenRequestId, input.kind(), hiddenTitle, fingerprint, now, now);
            jdbc.update("""
                    insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id, created_at)
                    values (?, ?, ?, ?, 1, ?, ?)
                    """, versionId, documentId, owner, input.fileId(), input.requestId(), now);
        }
        UUID submittedId = UUID.randomUUID();
        var createdAt = nowMicros();
        jdbc.update("""
                insert into submitted_document(
                    id, application_id, owner_id, kind, document_id, document_version_id, letter_version_id,
                    request_id, request_fingerprint, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, submittedId, applicationId, owner, input.kind(), documentId, versionId, letterVersionId,
                input.requestId(), input.fingerprint(applicationId), createdAt);
        return findSubmittedByRequest(owner, input.requestId()).orElseThrow();
    }

    private void requireConfirmedCoverLetter(UUID owner, UUID applicationId, UUID letterVersionId) {
        var rows = jdbc.query("""
                select status
                from letter_version
                where id = ? and owner_id = ? and application_id = ?
                """, (row, index) -> row.getString("status"), letterVersionId, owner, applicationId);
        if (rows.isEmpty()) {
            throw new DocumentFailure.MissingLetter();
        }
        if (!"CONFIRMED".equals(rows.getFirst())) {
            throw new DocumentFailure.LetterNotConfirmed();
        }
    }

    private StoredSubmitted replaySubmitted(StoredSubmitted existing, UUID applicationId, SubmitDocumentInput input) {
        if (!input.fingerprint(applicationId).equals(existing.requestFingerprint())) {
            throw new DocumentFailure.RequestConflict();
        }
        return existing;
    }

    private Optional<StoredDocument> findVisible(UUID owner, UUID documentId) {
        return findOwned(owner, documentId).filter(StoredDocument::inLibrary);
    }

    private Optional<StoredDocument> findOwned(UUID owner, UUID documentId) {
        var rows = jdbc.query("""
                select d.id, d.owner_id, d.request_id, d.kind, d.title, d.in_library, d.revision,
                       d.creation_fingerprint, d.created_at, d.updated_at,
                       v.id as version_id, v.file_asset_id, v.version_no, v.request_id as version_request_id,
                       v.created_at as version_created_at
                from document d
                join document_version v on v.document_id = d.id
                where d.id = ? and d.owner_id = ?
                  and v.version_no = (select max(version_no) from document_version where document_id = d.id)
                """, this::mapDocument, documentId, owner);
        return rows.stream().findFirst();
    }

    private StoredDocument lockOwnedDocument(UUID owner, UUID documentId) {
        var ids = jdbc.query("""
                select id from document where id = ? and owner_id = ? for update
                """, (row, index) -> row.getObject("id", UUID.class), documentId, owner);
        if (ids.isEmpty()) {
            return null;
        }
        return findOwned(owner, documentId).orElse(null);
    }

    private Optional<StoredVersion> findVersionByRequest(UUID documentId, UUID requestId) {
        var rows = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no, v.request_id, v.created_at,
                       d.kind, d.title, d.in_library
                from document_version v
                join document d on d.id = v.document_id
                where v.document_id = ? and v.request_id = ?
                """, this::mapVersion, documentId, requestId);
        return rows.stream().findFirst();
    }

    private ApplicationLock lockOwnedActiveApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, (row, index) -> new ApplicationLock(
                row.getObject("id", UUID.class),
                row.getString("submission_status")
        ), applicationId, owner);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private void requireOwnedActiveApplication(UUID owner, UUID applicationId, boolean lock) {
        if (lock) {
            if (lockOwnedActiveApplication(owner, applicationId) == null) {
                throw new DocumentFailure.MissingApplication();
            }
            return;
        }
        try {
            jdbc.queryForObject("""
                    select id from job_application
                    where id = ? and owner_id = ? and trashed_at is null
                    """, UUID.class, applicationId, owner);
        } catch (EmptyResultDataAccessException error) {
            throw new DocumentFailure.MissingApplication();
        }
    }

    private boolean submittedKindExists(UUID owner, UUID applicationId, String kind) {
        Integer count = jdbc.queryForObject("""
                select count(*) from submitted_document
                where application_id = ? and owner_id = ? and kind = ?
                """, Integer.class, applicationId, owner, kind);
        return count != null && count > 0;
    }

    private StoredDocument mapDocument(ResultSet row, int index) throws SQLException {
        var version = new StoredVersion(
                row.getObject("version_id", UUID.class),
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getInt("version_no"),
                row.getObject("version_request_id", UUID.class),
                row.getString("kind"),
                row.getString("title"),
                row.getBoolean("in_library"),
                row.getObject("version_created_at", OffsetDateTime.class)
        );
        return new StoredDocument(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("kind"),
                row.getString("title"),
                row.getBoolean("in_library"),
                row.getLong("revision"),
                row.getString("creation_fingerprint"),
                version,
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }

    private StoredVersion mapVersion(ResultSet row, int index) throws SQLException {
        return new StoredVersion(
                row.getObject("id", UUID.class),
                row.getObject("document_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getInt("version_no"),
                row.getObject("request_id", UUID.class),
                row.getString("kind"),
                row.getString("title"),
                row.getBoolean("in_library"),
                row.getObject("created_at", OffsetDateTime.class)
        );
    }

    private StoredSubmitted mapSubmitted(ResultSet row, int index) throws SQLException {
        return new StoredSubmitted(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class),
                row.getObject("version_no", Integer.class),
                row.getString("title"),
                row.getObject("file_asset_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("request_fingerprint"),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("letter_version_id", UUID.class)
        );
    }

    private static <T> DocumentPage<T> pageOf(List<T> items, int page, int size, long total) {
        int totalPages = total == 0 ? 0 : (int) Math.ceil((double) total / size);
        return new DocumentPage<>(items, page, size, total, totalPages);
    }

    private static OffsetDateTime nowMicros() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    private record ApplicationLock(UUID id, String submissionStatus) {
    }
}
