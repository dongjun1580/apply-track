package com.applytrack.documents.adapter;

import com.applytrack.documents.application.AppendVersionInput;
import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentFailure;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.application.DocumentView;
import com.applytrack.documents.application.SubmitDocumentInput;
import com.applytrack.documents.application.SubmittedDocumentView;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class DocumentPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired DocumentOperations documents;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from letter_version where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void createStoresFirstVersionAndReplaysCurrentViewOnlyForIdenticalInput() {
        var owner = owner();
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var request = UUID.randomUUID();
        var created = documents.create(owner, new CreateDocumentInput(request, "RESUME", "  기본 이력서  ", file));

        assertThat(created.title()).isEqualTo("기본 이력서");
        assertThat(created.kind()).isEqualTo("RESUME");
        assertThat(created.inLibrary()).isTrue();
        assertThat(created.revision()).isZero();
        assertThat(created.latestVersion().versionNo()).isEqualTo(1);
        assertThat(created.latestVersion().file().id()).isEqualTo(file);
        assertThat(documents.list(owner, 0, 20).items()).extracting(DocumentView::id).containsExactly(created.id());

        var replacement = readyFile(owner, "resume-v2.pdf", AcceptedDocumentMedia.PDF);
        documents.append(owner, created.id(), new AppendVersionInput(UUID.randomUUID(), replacement, 0L));
        var replayed = documents.create(owner, new CreateDocumentInput(request, "RESUME", "기본 이력서", file));
        assertThat(replayed.id()).isEqualTo(created.id());
        assertThat(replayed.revision()).isEqualTo(1);
        assertThat(replayed.latestVersion().file().id()).isEqualTo(replacement);

        assertThatThrownBy(() -> documents.create(owner, new CreateDocumentInput(request, "RESUME", "다른 제목", file)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThat(jdbc.queryForObject("select count(*) from document where owner_id=?", Integer.class, owner)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "select creation_fingerprint from document where id=?", String.class, created.id()))
                .matches("^[0-9a-f]{64}$");
    }

    @Test
    void replaceAndHideKeepSubmittedOriginalVersion() {
        var owner = owner();
        var application = submittedApplication(owner);
        var firstFile = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", firstFile));
        var submitted = documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null));

        var secondFile = readyFile(owner, "resume-v2.docx", AcceptedDocumentMedia.DOCX);
        documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), secondFile, 0L));
        documents.hide(owner, document.id());
        documents.hide(owner, document.id());

        assertThatThrownBy(() -> documents.get(owner, document.id())).isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThat(documents.list(owner, 0, 20).totalElements()).isZero();
        var retained = documents.listSubmitted(owner, application).items();
        assertThat(retained).singleElement().satisfies(item -> {
            assertThat(item.id()).isEqualTo(submitted.id());
            assertThat(item.documentVersionId()).isEqualTo(document.latestVersion().id());
            assertThat(item.versionNo()).isEqualTo(1);
            assertThat(item.file().id()).isEqualTo(firstFile);
        });
        assertThat(jdbc.queryForObject("select revision from document where id=?", Long.class, document.id())).isEqualTo(2);
        assertThat(jdbc.queryForObject("select in_library from document where id=?", Boolean.class, document.id())).isFalse();
        assertThat(jdbc.queryForObject("select count(*) from document_version where document_id=?", Integer.class, document.id()))
                .isEqualTo(2);
    }

    @Test
    void directFileCreatesHiddenDocumentOutsideLibrary() {
        var owner = owner();
        var application = submittedApplication(owner);
        var file = readyFile(owner, "cover.docx", AcceptedDocumentMedia.DOCX);
        var submitted = documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, file));

        assertThat(submitted.kind()).isEqualTo("COVER_LETTER");
        assertThat(submitted.file().id()).isEqualTo(file);
        assertThat(submitted.versionNo()).isEqualTo(1);
        assertThat(documents.list(owner, 0, 20).totalElements()).isZero();
        assertThat(jdbc.queryForObject("select in_library from document where id=?", Boolean.class, submitted.documentId()))
                .isFalse();
        assertThatThrownBy(() -> documents.get(owner, submitted.documentId()))
                .isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThat(documents.listSubmitted(owner, application).items()).hasSize(1);
    }

    @Test
    void hiddenOwnedVersionCanStillBeSubmitted() {
        var owner = owner();
        var application = submittedApplication(owner);
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        documents.hide(owner, document.id());

        var submitted = documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null));
        assertThat(submitted.documentVersionId()).isEqualTo(document.latestVersion().id());
        assertThat(submitted.file().id()).isEqualTo(file);
    }

    @Test
    void foreignOwnerMissingReadyAndInvalidKindAreRejected() {
        var owner = owner();
        var other = owner();
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var application = submittedApplication(owner);

        assertThatThrownBy(() -> documents.get(other, document.id())).isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThatThrownBy(() -> documents.append(other, document.id(), new AppendVersionInput(UUID.randomUUID(), file, 0L)))
                .isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThatThrownBy(() -> documents.hide(other, document.id())).isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThatThrownBy(() -> documents.submit(other, application, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.MissingApplication.class);
        var otherApplication = submittedApplication(other);
        assertThatThrownBy(() -> documents.submit(other, otherApplication, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.MissingVersion.class);
        assertThatThrownBy(() -> documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "resume", "이력서", file)))
                .isInstanceOf(DocumentFailure.Invalid.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "PORTFOLIO", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.Invalid.class);

        var uploading = uploadingFile(owner, "pending.pdf");
        assertThatThrownBy(() -> documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "미완료", uploading)))
                .isInstanceOf(RuntimeException.class);
        assertThat(jdbc.queryForObject("select count(*) from document where owner_id=? and title=?", Integer.class, owner, "미완료"))
                .isZero();

        var otherFile = readyFile(other, "other.pdf", AcceptedDocumentMedia.PDF);
        assertThatThrownBy(() -> documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "타인파일", otherFile)))
                .isInstanceOf(RuntimeException.class);
    }

    @Test
    void preparingTrashAndUnsubmittedRulesAreEnforced() {
        var owner = owner();
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var preparing = preparingApplication(owner);
        var submitted = submittedApplication(owner);
        var trashed = submittedApplication(owner);
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        assertThat(documents.listSubmitted(owner, preparing).items()).isEmpty();
        assertThatThrownBy(() -> documents.submit(owner, preparing, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.ApplicationNotSubmitted.class);
        assertThatThrownBy(() -> documents.listSubmitted(owner, trashed))
                .isInstanceOf(DocumentFailure.MissingApplication.class);
        assertThatThrownBy(() -> documents.submit(owner, trashed, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.MissingApplication.class);

        documents.submit(owner, submitted, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null));
        assertThat(jdbc.queryForObject("select submission_status from job_application where id=?", String.class, submitted))
                .isEqualTo("SUBMITTED");
        assertThat(jdbc.queryForObject("select revision from job_application where id=?", Long.class, submitted)).isZero();
        assertThat(jdbc.queryForObject(
                "select submitted_company_name from job_application where id=?", String.class, submitted))
                .isEqualTo("Example");
    }

    @Test
    void submittedReplayRequiresIdenticalInputAndRejectsSecondKind() {
        var owner = owner();
        var application = submittedApplication(owner);
        var otherApplication = submittedApplication(owner);
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var request = UUID.randomUUID();
        var first = documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null));
        var replayed = documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null));
        assertThat(replayed.id()).isEqualTo(first.id());

        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", application);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.MissingApplication.class);
        jdbc.update("update job_application set trashed_at=null where id=?", application);

        var otherFile = readyFile(owner, "other.pdf", AcceptedDocumentMedia.PDF);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", null, otherFile)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThatThrownBy(() -> documents.submit(owner, otherApplication, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "RESUME", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.SubmittedDocumentExists.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", document.latestVersion().id(), null)))
                .isInstanceOf(DocumentFailure.Invalid.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", document.latestVersion().id(), file)))
                .isInstanceOf(DocumentFailure.Invalid.class);
    }

    @Test
    void appendReplayReturnsOriginalVersionEvenAfterLaterRevision() {
        var owner = owner();
        var firstFile = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", firstFile));
        var secondFile = readyFile(owner, "resume-v2.pdf", AcceptedDocumentMedia.PDF);
        var request = UUID.randomUUID();
        var appended = documents.append(owner, document.id(), new AppendVersionInput(request, secondFile, 0L));
        var thirdFile = readyFile(owner, "resume-v3.pdf", AcceptedDocumentMedia.PDF);
        documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), thirdFile, 1L));

        var replayed = documents.append(owner, document.id(), new AppendVersionInput(request, secondFile, 0L));
        assertThat(replayed.version().id()).isEqualTo(appended.version().id());
        assertThat(replayed.version().versionNo()).isEqualTo(2);
        assertThat(replayed.revision()).isEqualTo(2);
        assertThat(documents.get(owner, document.id()).revision()).isEqualTo(2);
        assertThat(documents.versions(owner, document.id(), 0, 20).items())
                .extracting(version -> version.versionNo())
                .containsExactly(3, 2, 1);

        assertThatThrownBy(() -> documents.append(owner, document.id(), new AppendVersionInput(request, thirdFile, 2L)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThatThrownBy(() -> documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), thirdFile, 0L)))
                .isInstanceOf(DocumentFailure.RevisionConflict.class);

        documents.hide(owner, document.id());
        assertThatThrownBy(() -> documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), firstFile, 2L)))
                .isInstanceOf(DocumentFailure.MissingDocument.class);
        assertThatThrownBy(() -> documents.versions(owner, document.id(), 0, 20))
                .isInstanceOf(DocumentFailure.MissingDocument.class);
    }

    @Test
    void concurrentAppendsSerializeOnDocumentRevision() throws Exception {
        var owner = owner();
        var firstFile = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", firstFile));
        var left = readyFile(owner, "left.pdf", AcceptedDocumentMedia.PDF);
        var right = readyFile(owner, "right.pdf", AcceptedDocumentMedia.PDF);

        var results = runConcurrently(
                () -> documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), left, 0L)),
                () -> documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), right, 0L))
        );

        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(DocumentFailure.RevisionConflict.class);
        assertThat(documents.get(owner, document.id()).revision()).isEqualTo(1);
        assertThat(documents.versions(owner, document.id(), 0, 20).totalElements()).isEqualTo(2);
    }

    @Test
    void concurrentSubmittedRequestsKeepOneKindAndReplaySameKey() throws Exception {
        var owner = owner();
        var application = submittedApplication(owner);
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var sameRequest = UUID.randomUUID();

        var sameKey = runConcurrently(
                () -> documents.submit(owner, application, new SubmitDocumentInput(
                        sameRequest, "RESUME", document.latestVersion().id(), null)),
                () -> documents.submit(owner, application, new SubmitDocumentInput(
                        sameRequest, "RESUME", document.latestVersion().id(), null))
        );
        assertThat(sameKey.errors()).isEmpty();
        assertThat(sameKey.values()).extracting(SubmittedDocumentView::id).containsOnly(sameKey.values().getFirst().id());

        var otherApplication = submittedApplication(owner);
        var otherFile = readyFile(owner, "cover.pdf", AcceptedDocumentMedia.PDF);
        var cover = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "COVER_LETTER", "자소서", otherFile));
        var raced = runConcurrently(
                () -> documents.submit(owner, otherApplication, new SubmitDocumentInput(
                        UUID.randomUUID(), "COVER_LETTER", cover.latestVersion().id(), null)),
                () -> documents.submit(owner, otherApplication, new SubmitDocumentInput(
                        UUID.randomUUID(), "COVER_LETTER", null, otherFile))
        );
        assertThat(raced.values()).hasSize(1);
        assertThat(raced.errors()).hasSize(1);
        assertThat(raced.errors().getFirst()).isInstanceOf(DocumentFailure.SubmittedDocumentExists.class);
        assertThat(documents.listSubmitted(owner, otherApplication).items()).hasSize(1);
    }

    @Test
    void concurrentSameRequestAcrossApplicationsConflicts() throws Exception {
        var owner = owner();
        var firstApp = submittedApplication(owner);
        var secondApp = submittedApplication(owner);
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var request = UUID.randomUUID();

        var results = runConcurrently(
                () -> documents.submit(owner, firstApp, new SubmitDocumentInput(
                        request, "RESUME", document.latestVersion().id(), null)),
                () -> documents.submit(owner, secondApp, new SubmitDocumentInput(
                        request, "RESUME", document.latestVersion().id(), null))
        );

        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThat(jdbc.queryForObject("select count(*) from submitted_document where owner_id=?", Integer.class, owner))
                .isEqualTo(1);
    }

    @Test
    void confirmedLetterSubmitKeepsNullableFileFieldsAndReplaysSameRequest() {
        var owner = owner();
        var application = submittedApplication(owner);
        var letter = letter(owner, application, "CONFIRMED");
        var request = UUID.randomUUID();
        var submitted = documents.submit(owner, application, new SubmitDocumentInput(
                request, "COVER_LETTER", null, null, letter));

        assertThat(submitted.kind()).isEqualTo("COVER_LETTER");
        assertThat(submitted.letterVersionId()).isEqualTo(letter);
        assertThat(submitted.documentId()).isNull();
        assertThat(submitted.documentVersionId()).isNull();
        assertThat(submitted.versionNo()).isNull();
        assertThat(submitted.documentTitle()).isNull();
        assertThat(submitted.file()).isNull();
        assertThat(jdbc.queryForObject(
                "select letter_version_id from submitted_document where id=?", UUID.class, submitted.id()))
                .isEqualTo(letter);
        assertThat(jdbc.queryForObject(
                "select document_id from submitted_document where id=?", UUID.class, submitted.id()))
                .isNull();

        var replayed = documents.submit(owner, application, new SubmitDocumentInput(
                request, "COVER_LETTER", null, null, letter));
        assertThat(replayed.id()).isEqualTo(submitted.id());
        assertThat(documents.listSubmitted(owner, application).items()).singleElement().satisfies(item -> {
            assertThat(item.id()).isEqualTo(submitted.id());
            assertThat(item.letterVersionId()).isEqualTo(letter);
            assertThat(item.file()).isNull();
        });
        assertThat(jdbc.queryForObject("select submission_status from job_application where id=?", String.class, application))
                .isEqualTo("SUBMITTED");
        assertThat(jdbc.queryForObject("select revision from job_application where id=?", Long.class, application)).isZero();
    }

    @Test
    void draftForeignLetterAndPreparingApplicationAreRejected() {
        var owner = owner();
        var other = owner();
        var submitted = submittedApplication(owner);
        var preparing = preparingApplication(owner);
        var otherApplication = submittedApplication(owner);
        var confirmed = letter(owner, submitted, "CONFIRMED");
        var draft = letter(owner, submitted, "DRAFT");
        var otherLetter = letter(owner, otherApplication, "CONFIRMED");
        var foreignLetter = letter(other, submittedApplication(other), "CONFIRMED");

        assertThatThrownBy(() -> documents.submit(owner, submitted, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, draft)))
                .isInstanceOf(DocumentFailure.LetterNotConfirmed.class);
        assertThatThrownBy(() -> documents.submit(owner, preparing, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, letter(owner, preparing, "CONFIRMED"))))
                .isInstanceOf(DocumentFailure.ApplicationNotSubmitted.class);
        assertThatThrownBy(() -> documents.submit(owner, submitted, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, otherLetter)))
                .isInstanceOf(DocumentFailure.MissingLetter.class);
        assertThatThrownBy(() -> documents.submit(owner, submitted, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, foreignLetter)))
                .isInstanceOf(DocumentFailure.MissingLetter.class);
        assertThatThrownBy(() -> documents.submit(other, submitted, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, confirmed)))
                .isInstanceOf(DocumentFailure.MissingApplication.class);
        assertThat(jdbc.queryForObject("select count(*) from submitted_document where owner_id=?", Integer.class, owner))
                .isZero();
    }

    @Test
    void letterReplayConflictsWithDifferentSourceAndExistingFileCoverLetter() {
        var owner = owner();
        var application = submittedApplication(owner);
        var letter = letter(owner, application, "CONFIRMED");
        var otherLetter = letter(owner, application, "CONFIRMED");
        var file = readyFile(owner, "cover.pdf", AcceptedDocumentMedia.PDF);
        var request = UUID.randomUUID();
        documents.submit(owner, application, new SubmitDocumentInput(
                request, "COVER_LETTER", null, null, letter));

        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                request, "COVER_LETTER", null, file, null)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                request, "COVER_LETTER", null, null, otherLetter)))
                .isInstanceOf(DocumentFailure.RequestConflict.class);
        assertThatThrownBy(() -> documents.submit(owner, application, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, file)))
                .isInstanceOf(DocumentFailure.SubmittedDocumentExists.class);

        var fileApplication = submittedApplication(owner);
        documents.submit(owner, fileApplication, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, file));
        assertThatThrownBy(() -> documents.submit(owner, fileApplication, new SubmitDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", null, null, letter(owner, fileApplication, "CONFIRMED"))))
                .isInstanceOf(DocumentFailure.SubmittedDocumentExists.class);
        assertThat(documents.listSubmitted(owner, fileApplication).items()).singleElement()
                .satisfies(item -> assertThat(item.file().id()).isEqualTo(file));
    }

    @Test
    void fileSubmittedRowsStillReplayAndKeepLetterVersionNull() {
        var owner = owner();
        var application = submittedApplication(owner);
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        var request = UUID.randomUUID();
        var submitted = documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null));
        assertThat(submitted.letterVersionId()).isNull();
        assertThat(submitted.file().id()).isEqualTo(file);
        assertThat(documents.submit(owner, application, new SubmitDocumentInput(
                request, "RESUME", document.latestVersion().id(), null)).id()).isEqualTo(submitted.id());
        assertThat(documents.listSubmitted(owner, application).items()).singleElement()
                .satisfies(item -> assertThat(item.letterVersionId()).isNull());
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private UUID readyFile(UUID owner, String name, String mediaType) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, id, owner, UUID.randomUUID(), name, "store-" + id, mediaType, SHA256);
        return id;
    }

    private UUID uploadingFile(UUID owner, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status)
                values (?, ?, ?, ?, ?, 'UPLOADING')
                """, id, owner, UUID.randomUUID(), name, "store-" + id);
        return id;
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private UUID letter(UUID owner, UUID application, String status) {
        UUID id = UUID.randomUUID();
        if ("CONFIRMED".equals(status)) {
            jdbc.update("""
                    insert into letter_version(
                        id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                        company_name, posting_title, confirmed_at)
                    values (?, ?, ?, ?, 0, 'MANUAL', 'CONFIRMED', 1, 'Example', 'Backend', current_timestamp)
                    """, id, application, owner, UUID.randomUUID());
        } else {
            jdbc.update("""
                    insert into letter_version(
                        id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                        company_name, posting_title)
                    values (?, ?, ?, ?, 0, 'MANUAL', 'DRAFT', 0, 'Example', 'Backend')
                    """, id, application, owner, UUID.randomUUID());
        }
        return id;
    }

    private UUID submittedApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind,
                    submission_status, submitted_on, submitted_company_name, submitted_posting_title)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'SUBMITTED', current_date, 'Example', 'Backend')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private <T> ConcurrentResult<T> runConcurrently(Callable<T> first, Callable<T> second) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<T>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return first.call();
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return second.call();
                    }
            );
            var values = new ArrayList<T>();
            var errors = new ArrayList<Throwable>();
            for (var future : executor.invokeAll(tasks)) {
                try {
                    values.add(future.get());
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentResult<>(values, errors);
        }
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
