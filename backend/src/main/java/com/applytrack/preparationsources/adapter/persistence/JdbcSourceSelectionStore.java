package com.applytrack.preparationsources.adapter.persistence;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparationsources.application.ReplaceSourcesInput;
import com.applytrack.preparationsources.application.SourceChoice;
import com.applytrack.preparationsources.application.SourceSelectionFailure;
import com.applytrack.preparationsources.application.SourceSelectionStore;
import com.applytrack.preparationsources.application.StoredSource;
import com.applytrack.preparationsources.application.StoredSourceSelection;
import com.applytrack.preparationsources.domain.AcceptedSourceMedia;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcSourceSelectionStore implements SourceSelectionStore {
    private final JdbcTemplate jdbc;
    private final ReadyFileQuery files;
    private final TransactionTemplate write;

    public JdbcSourceSelectionStore(JdbcTemplate jdbc, PlatformTransactionManager manager, ReadyFileQuery files) {
        this.jdbc = jdbc;
        this.files = files;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public StoredSourceSelection visible(UUID owner, UUID applicationId) {
        requireVisibleApplication(owner, applicationId);
        return load(owner, applicationId);
    }

    public StoredSourceSelection replace(UUID owner, UUID applicationId, ReplaceSourcesInput input) {
        return write.execute(tx -> replaceLocked(owner, applicationId, input));
    }

    private StoredSourceSelection replaceLocked(UUID owner, UUID applicationId, ReplaceSourcesInput input) {
        var application = lockVisibleApplication(owner, applicationId);
        var current = loadSources(owner, applicationId);
        if (sameSelection(current, input.sources())) {
            return load(owner, applicationId);
        }
        requirePreparing(application);
        requireRevision(application, input.revision());
        var resolved = resolveIncoming(owner, current, input.sources());
        lockDocuments(owner, resolved);
        requireSelectable(owner, current, resolved);
        replaceRows(owner, applicationId, resolved);
        incrementPreparationRevision(owner, applicationId);
        return load(owner, applicationId);
    }

    private List<ResolvedSource> resolveIncoming(UUID owner, List<StoredSource> current, List<SourceChoice> incoming) {
        var retained = retainedKeys(current);
        var resolved = new ArrayList<ResolvedSource>(incoming.size());
        for (SourceChoice choice : incoming) {
            var version = findOwnedVersion(owner, choice.documentVersionId())
                    .orElseThrow(SourceSelectionFailure.MissingVersion::new);
            if (!choice.kind().equals(version.kind())) {
                throw new SourceSelectionFailure.Invalid();
            }
            requireReadyDocumentFile(owner, version.fileId());
            boolean unchanged = retained.contains(choice.kind() + ":" + choice.documentVersionId());
            resolved.add(new ResolvedSource(choice.kind(), version, unchanged));
        }
        return resolved;
    }

    private void lockDocuments(UUID owner, List<ResolvedSource> resolved) {
        Set<UUID> documentIds = new HashSet<>();
        for (ResolvedSource source : resolved) {
            documentIds.add(source.version().documentId());
        }
        documentIds.stream()
                .sorted(Comparator.comparing(UUID::toString))
                .forEach(documentId -> lockOwnedDocument(owner, documentId));
    }

    private void requireSelectable(UUID owner, List<StoredSource> current, List<ResolvedSource> resolved) {
        var retained = retainedKeys(current);
        for (ResolvedSource source : resolved) {
            var document = findOwnedDocument(owner, source.version().documentId())
                    .orElseThrow(SourceSelectionFailure.MissingVersion::new);
            if (!source.kind().equals(document.kind())) {
                throw new SourceSelectionFailure.Invalid();
            }
            boolean unchanged = retained.contains(source.kind() + ":" + source.version().id());
            if (!unchanged && !document.inLibrary()) {
                throw new SourceSelectionFailure.MissingVersion();
            }
        }
    }

    private void replaceRows(UUID owner, UUID applicationId, List<ResolvedSource> resolved) {
        jdbc.update(
                "delete from preparation_source where application_id = ? and owner_id = ?",
                applicationId,
                owner
        );
        var now = nowMicros();
        for (ResolvedSource source : resolved) {
            jdbc.update("""
                    insert into preparation_source(
                        application_id, owner_id, kind, document_id, document_version_id, updated_at)
                    values (?, ?, ?, ?, ?, ?)
                    """,
                    applicationId,
                    owner,
                    source.kind(),
                    source.version().documentId(),
                    source.version().id(),
                    now
            );
        }
    }

    private void requireReadyDocumentFile(UUID owner, UUID fileId) {
        var file = files.requireReady(owner, fileId);
        try {
            AcceptedSourceMedia.requireAccepted(file.mediaType());
        } catch (IllegalArgumentException error) {
            throw new SourceSelectionFailure.Invalid();
        }
    }

    private StoredSourceSelection load(UUID owner, UUID applicationId) {
        var application = findVisibleApplication(owner, applicationId)
                .orElseThrow(SourceSelectionFailure.MissingApplication::new);
        return new StoredSourceSelection(
                application.id(),
                owner,
                application.submissionStatus(),
                application.preparationRevision(),
                loadSources(owner, applicationId)
        );
    }

    private List<StoredSource> loadSources(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select kind, document_id, document_version_id
                from preparation_source
                where application_id = ? and owner_id = ?
                order by kind
                """, (row, index) -> new SourceRow(
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class)
        ), applicationId, owner);
        List<StoredSource> sources = new ArrayList<>(rows.size());
        for (SourceRow row : rows) {
            sources.add(loadStoredSource(owner, row));
        }
        return sources;
    }

    private StoredSource loadStoredSource(UUID owner, SourceRow row) {
        var versions = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no,
                       d.kind, d.title, d.in_library
                from document_version v
                join document d on d.id = v.document_id and d.owner_id = v.owner_id
                where v.id = ? and v.document_id = ? and v.owner_id = ?
                """, this::mapStoredSource, row.documentVersionId(), row.documentId(), owner);
        if (versions.isEmpty()) {
            throw new IllegalStateException("Preparation source reference is missing");
        }
        var stored = versions.getFirst();
        if (!row.kind().equals(stored.kind())) {
            throw new IllegalStateException("Preparation source kind does not match the document");
        }
        return stored;
    }

    private Optional<OwnedVersion> findOwnedVersion(UUID owner, UUID versionId) {
        var rows = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no, d.kind, d.in_library
                from document_version v
                join document d on d.id = v.document_id and d.owner_id = v.owner_id
                where v.id = ? and v.owner_id = ?
                """, this::mapOwnedVersion, versionId, owner);
        return rows.stream().findFirst();
    }

    private Optional<OwnedDocument> findOwnedDocument(UUID owner, UUID documentId) {
        var rows = jdbc.query("""
                select id, kind, in_library
                from document
                where id = ? and owner_id = ?
                """, this::mapOwnedDocument, documentId, owner);
        return rows.stream().findFirst();
    }

    private void lockOwnedDocument(UUID owner, UUID documentId) {
        var ids = jdbc.query("""
                select id from document where id = ? and owner_id = ? for update
                """, (row, index) -> row.getObject("id", UUID.class), documentId, owner);
        if (ids.isEmpty()) {
            throw new SourceSelectionFailure.MissingVersion();
        }
    }

    private boolean sameSelection(List<StoredSource> current, List<SourceChoice> incoming) {
        if (current.size() != incoming.size()) {
            return false;
        }
        Map<String, UUID> currentByKind = new HashMap<>();
        for (StoredSource source : current) {
            currentByKind.put(source.kind(), source.documentVersionId());
        }
        for (SourceChoice choice : incoming) {
            if (!choice.documentVersionId().equals(currentByKind.get(choice.kind()))) {
                return false;
            }
        }
        return true;
    }

    private static Set<String> retainedKeys(List<StoredSource> current) {
        Set<String> keys = new HashSet<>();
        for (StoredSource source : current) {
            keys.add(source.kind() + ":" + source.documentVersionId());
        }
        return keys;
    }

    private void incrementPreparationRevision(UUID owner, UUID applicationId) {
        int updated = jdbc.update("""
                update job_application
                set preparation_revision = preparation_revision + 1
                where id = ? and owner_id = ?
                """, applicationId, owner);
        if (updated != 1) {
            throw new IllegalStateException("Preparation revision was not updated");
        }
    }

    private void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new SourceSelectionFailure.MissingApplication();
        }
    }

    private ApplicationLock lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, this::mapApplication, applicationId, owner);
        if (rows.isEmpty()) {
            throw new SourceSelectionFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private Optional<ApplicationLock> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, this::mapApplication, applicationId, owner);
        return rows.stream().findFirst();
    }

    private static void requirePreparing(ApplicationLock application) {
        if (!"PREPARING".equals(application.submissionStatus())) {
            throw new SourceSelectionFailure.Closed();
        }
    }

    private static void requireRevision(ApplicationLock application, long expected) {
        if (application.preparationRevision() != expected) {
            throw new SourceSelectionFailure.RevisionConflict();
        }
    }

    private ApplicationLock mapApplication(ResultSet row, int index) throws SQLException {
        return new ApplicationLock(
                row.getObject("id", UUID.class),
                row.getString("submission_status"),
                row.getLong("preparation_revision")
        );
    }

    private StoredSource mapStoredSource(ResultSet row, int index) throws SQLException {
        return new StoredSource(
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("id", UUID.class),
                row.getInt("version_no"),
                row.getString("title"),
                row.getBoolean("in_library"),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class)
        );
    }

    private OwnedVersion mapOwnedVersion(ResultSet row, int index) throws SQLException {
        return new OwnedVersion(
                row.getObject("id", UUID.class),
                row.getObject("document_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getInt("version_no"),
                row.getString("kind"),
                row.getBoolean("in_library")
        );
    }

    private OwnedDocument mapOwnedDocument(ResultSet row, int index) throws SQLException {
        return new OwnedDocument(
                row.getObject("id", UUID.class),
                row.getString("kind"),
                row.getBoolean("in_library")
        );
    }

    private static OffsetDateTime nowMicros() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    private record ApplicationLock(UUID id, String submissionStatus, long preparationRevision) {
    }

    private record SourceRow(String kind, UUID documentId, UUID documentVersionId) {
    }

    private record OwnedVersion(
            UUID id,
            UUID documentId,
            UUID fileId,
            int versionNo,
            String kind,
            boolean inLibrary
    ) {
    }

    private record OwnedDocument(UUID id, String kind, boolean inLibrary) {
    }

    private record ResolvedSource(String kind, OwnedVersion version, boolean unchanged) {
    }
}
