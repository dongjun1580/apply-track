package com.applytrack.preparationsources.adapter;

import com.applytrack.documents.application.AppendVersionInput;
import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.files.application.FileFailure;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.QuestionInput;
import com.applytrack.preparation.application.ReplaceQuestionsInput;
import com.applytrack.preparationsources.application.ReplaceSourcesInput;
import com.applytrack.preparationsources.application.SelectedSourceQuery;
import com.applytrack.preparationsources.application.SourceChoice;
import com.applytrack.preparationsources.application.SourceSelectionFailure;
import com.applytrack.preparationsources.application.SourceSelectionOperations;
import com.applytrack.preparationsources.application.SourceView;
import com.applytrack.preparationsources.domain.AcceptedSourceMedia;
import java.time.OffsetDateTime;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class SourceSelectionPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String FINGERPRINT = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

    @Autowired SourceSelectionOperations sources;
    @Autowired SelectedSourceQuery selectedSources;
    @Autowired DocumentOperations documents;
    @Autowired PreparationOperations preparations;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from preparation_source where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void emptySelectionStartsAtRevisionZeroAndKeepsApplicationStamp() {
        var owner = owner();
        var application = preparingApplication(owner);
        var before = applicationStamp(application);

        var view = sources.get(owner, application);

        assertThat(view.applicationId()).isEqualTo(application);
        assertThat(view.submissionStatus()).isEqualTo("PREPARING");
        assertThat(view.revision()).isZero();
        assertThat(view.sources()).isEmpty();
        assertThat(selectedSources.selected(owner, application)).isEmpty();
        assertThat(applicationStamp(application)).isEqualTo(before);
    }

    @Test
    void selectedVersionStaysFixedAfterReplaceAndHideAndKeepsDownloadInfo() {
        var owner = owner();
        var application = preparingApplication(owner);
        var firstFile = readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "기본 이력서", firstFile));
        var selected = sources.replace(owner, application, selection(0L, choice("RESUME", document.latestVersion().id())));
        var before = applicationStamp(application);

        var secondFile = readyFile(owner, "resume-v2.docx", AcceptedSourceMedia.DOCX);
        documents.append(owner, document.id(), new AppendVersionInput(UUID.randomUUID(), secondFile, 0L));
        documents.hide(owner, document.id());

        var view = sources.get(owner, application);
        assertThat(view.revision()).isEqualTo(1);
        assertThat(view.sources()).singleElement().satisfies(source -> {
            assertThat(source.kind()).isEqualTo("RESUME");
            assertThat(source.documentId()).isEqualTo(document.id());
            assertThat(source.documentVersionId()).isEqualTo(document.latestVersion().id());
            assertThat(source.versionNo()).isEqualTo(1);
            assertThat(source.documentTitle()).isEqualTo("기본 이력서");
            assertThat(source.inLibrary()).isFalse();
            assertThat(source.file().id()).isEqualTo(firstFile);
            assertThat(source.file().originalName()).isEqualTo("resume.pdf");
        });
        assertThat(selectedSources.selected(owner, application)).extracting(SourceView::documentVersionId)
                .containsExactly(document.latestVersion().id());
        assertThat(applicationStamp(application)).isEqualTo(before);
        assertThat(selected.sources().getFirst().file().id()).isEqualTo(firstFile);
    }

    @Test
    void retainedHiddenSelectionCanStayWhileOtherRoleChangesAndNewHiddenIsRejected() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resumeFile = readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF);
        var coverFile = readyFile(owner, "cover.docx", AcceptedSourceMedia.DOCX);
        var resume = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", resumeFile));
        var cover = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "COVER_LETTER", "자소서", coverFile));
        sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id())));
        documents.hide(owner, resume.id());

        var kept = sources.replace(owner, application, selection(
                1L,
                choice("COVER_LETTER", cover.latestVersion().id()),
                choice("RESUME", resume.latestVersion().id())
        ));
        assertThat(kept.revision()).isEqualTo(2);
        assertThat(kept.sources()).extracting(SourceView::kind).containsExactly("COVER_LETTER", "RESUME");
        assertThat(kept.sources().get(1).inLibrary()).isFalse();
        assertThat(kept.sources().get(1).documentVersionId()).isEqualTo(resume.latestVersion().id());

        documents.hide(owner, cover.id());
        var beforeClear = applicationStamp(application);

        var replayedHidden = sources.replace(owner, application, selection(
                0L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(replayedHidden.revision()).isEqualTo(2);
        assertThat(replayedHidden.sources()).extracting(SourceView::kind).containsExactly("COVER_LETTER", "RESUME");
        assertThat(replayedHidden.sources()).allSatisfy(source -> assertThat(source.inLibrary()).isFalse());

        var clearedResume = sources.replace(owner, application, selection(
                2L,
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(clearedResume.revision()).isEqualTo(3);
        assertThat(clearedResume.sources()).singleElement().satisfies(source -> {
            assertThat(source.kind()).isEqualTo("COVER_LETTER");
            assertThat(source.documentVersionId()).isEqualTo(cover.latestVersion().id());
            assertThat(source.inLibrary()).isFalse();
        });
        assertThat(jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application))
                .isEqualTo(1);
        assertThat(applicationStamp(application)).isEqualTo(beforeClear);

        var replayedAfterClear = sources.replace(owner, application, selection(
                1L,
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(replayedAfterClear.revision()).isEqualTo(3);
        assertThat(replayedAfterClear.sources()).singleElement()
                .extracting(SourceView::documentVersionId)
                .isEqualTo(cover.latestVersion().id());

        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                3L,
                choice("COVER_LETTER", cover.latestVersion().id()),
                choice("RESUME", resume.latestVersion().id())
        ))).isInstanceOf(SourceSelectionFailure.MissingVersion.class);

        var hiddenNew = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "숨긴 자소서", readyFile(owner, "hidden.docx", AcceptedSourceMedia.DOCX)));
        documents.hide(owner, hiddenNew.id());
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                3L,
                choice("COVER_LETTER", hiddenNew.latestVersion().id())
        ))).isInstanceOf(SourceSelectionFailure.MissingVersion.class);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                3L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", hiddenNew.latestVersion().id())
        ))).isInstanceOf(SourceSelectionFailure.MissingVersion.class);

        var afterRejected = sources.get(owner, application);
        assertThat(afterRejected.revision()).isEqualTo(3);
        assertThat(afterRejected.sources()).singleElement().satisfies(source -> {
            assertThat(source.kind()).isEqualTo("COVER_LETTER");
            assertThat(source.documentVersionId()).isEqualTo(cover.latestVersion().id());
            assertThat(source.inLibrary()).isFalse();
        });

        var emptied = sources.replace(owner, application, selection(3L));
        assertThat(emptied.revision()).isEqualTo(4);
        assertThat(emptied.sources()).isEmpty();
        assertThat(jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application))
                .isZero();

        var replayedEmpty = sources.replace(owner, application, selection(0L));
        assertThat(replayedEmpty.revision()).isEqualTo(4);
        assertThat(replayedEmpty.sources()).isEmpty();
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                4L, choice("COVER_LETTER", cover.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.MissingVersion.class);
        assertThat(sources.get(owner, application).revision()).isEqualTo(4);
        assertThat(sources.get(owner, application).sources()).isEmpty();
        assertThat(applicationStamp(application)).isEqualTo(beforeClear);
    }

    @Test
    void wrongKindOwnerAndReadinessAreRejectedWithoutChangingSelection() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var resumeFile = readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF);
        var resume = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", resumeFile));
        var cover = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "자소서", readyFile(owner, "cover.pdf", AcceptedSourceMedia.PDF)));
        var otherResume = documents.create(other, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "타인", readyFile(other, "other.pdf", AcceptedSourceMedia.PDF)));
        sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id())));

        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                1L, choice("RESUME", cover.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                1L, choice("RESUME", otherResume.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.MissingVersion.class);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                1L, choice("RESUME", UUID.randomUUID()))))
                .isInstanceOf(SourceSelectionFailure.MissingVersion.class);

        var uploading = uploadingFile(owner, "pending.pdf");
        var uploadingVersion = insertOwnedVersion(owner, "RESUME", "미완료", uploading, true);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(1L, choice("RESUME", uploadingVersion))))
                .isInstanceOf(FileFailure.class);

        var png = readyFile(owner, "scan.png", "image/png");
        var pngVersion = insertOwnedVersion(owner, "RESUME", "이미지", png, true);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(1L, choice("RESUME", pngVersion))))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);

        var current = sources.get(owner, application);
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.sources()).extracting(SourceView::documentVersionId)
                .containsExactly(resume.latestVersion().id());
    }

    @Test
    void sameSelectionReplaysEvenWhenRevisionIsStaleOrPreparationIsClosed() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var cover = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "자소서", readyFile(owner, "cover.docx", AcceptedSourceMedia.DOCX)));
        sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id())));
        sources.replace(owner, application, selection(
                1L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id())
        ));

        var replayed = sources.replace(owner, application, selection(
                0L,
                choice("COVER_LETTER", cover.latestVersion().id()),
                choice("RESUME", resume.latestVersion().id())
        ));
        assertThat(replayed.revision()).isEqualTo(2);
        assertThat(replayed.sources()).hasSize(2);

        markSubmitted(application);
        var before = applicationStamp(application);
        var closedReplay = sources.replace(owner, application, selection(
                0L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(closedReplay.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(closedReplay.revision()).isEqualTo(2);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(2L)))
                .isInstanceOf(SourceSelectionFailure.Closed.class);
        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                1L, choice("RESUME", resume.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.Closed.class);
        assertThat(sources.get(owner, application).revision()).isEqualTo(2);
        assertThat(applicationStamp(application)).isEqualTo(before);
    }

    @Test
    void clearMaxAndDuplicateSelectionsFollowTheContract() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var cover = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "자소서", readyFile(owner, "cover.docx", AcceptedSourceMedia.DOCX)));
        var extra = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "다른 이력서", readyFile(owner, "resume-2.pdf", AcceptedSourceMedia.PDF)));

        var both = sources.replace(owner, application, selection(
                0L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(both.sources()).extracting(SourceView::kind).containsExactly("COVER_LETTER", "RESUME");
        assertThat(both.revision()).isEqualTo(1);

        assertThatThrownBy(() -> sources.replace(owner, application, new ReplaceSourcesInput(1L, List.of(
                choice("RESUME", resume.latestVersion().id()),
                choice("RESUME", extra.latestVersion().id())
        )))).isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new ReplaceSourcesInput(1L, List.of(
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id()),
                choice("RESUME", extra.latestVersion().id())
        ))).isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> sources.replace(owner, application, new ReplaceSourcesInput(null, List.of())))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);

        var cleared = sources.replace(owner, application, selection(1L));
        assertThat(cleared.sources()).isEmpty();
        assertThat(cleared.revision()).isEqualTo(2);
        assertThat(jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application))
                .isZero();

        var replayedClear = sources.replace(owner, application, selection(0L));
        assertThat(replayedClear.revision()).isEqualTo(2);
        assertThat(replayedClear.sources()).isEmpty();

        var restored = sources.replace(owner, application, selection(
                2L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", cover.latestVersion().id())
        ));
        assertThat(restored.revision()).isEqualTo(3);
        assertThat(restored.sources()).extracting(SourceView::kind).containsExactly("COVER_LETTER", "RESUME");
        assertThat(restored.sources()).extracting(SourceView::documentVersionId)
                .containsExactly(cover.latestVersion().id(), resume.latestVersion().id());
        assertThat(jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application))
                .isEqualTo(2);
    }

    @Test
    void failedSecondSourceRollsBackTheWholeSelection() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var hiddenCover = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "자소서", readyFile(owner, "cover.pdf", AcceptedSourceMedia.PDF)));
        documents.hide(owner, hiddenCover.id());
        sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id())));
        var before = applicationStamp(application);

        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                1L,
                choice("RESUME", resume.latestVersion().id()),
                choice("COVER_LETTER", hiddenCover.latestVersion().id())
        ))).isInstanceOf(SourceSelectionFailure.MissingVersion.class);

        var current = sources.get(owner, application);
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.sources()).extracting(SourceView::documentVersionId)
                .containsExactly(resume.latestVersion().id());
        assertThat(jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application))
                .isEqualTo(1);
        assertThat(applicationStamp(application)).isEqualTo(before);
    }

    @Test
    void parentLookupHidesForeignTrashAndMissingApplications() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var trashed = preparingApplication(owner);
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));

        assertThatThrownBy(() -> sources.get(other, application))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThatThrownBy(() -> sources.get(owner, trashed))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThatThrownBy(() -> sources.get(owner, UUID.randomUUID()))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThatThrownBy(() -> selectedSources.selected(other, application))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThatThrownBy(() -> sources.replace(other, application, selection(
                0L, choice("RESUME", resume.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThatThrownBy(() -> sources.replace(owner, trashed, selection(
                0L, choice("RESUME", resume.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.MissingApplication.class);
        assertThat(sources.get(owner, application).revision()).isZero();
    }

    @Test
    void selectedQueryJoinsTheCallersTransaction() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var write = new TransactionTemplate(transactionManager);

        write.executeWithoutResult(status -> {
            jdbc.update("""
                    insert into preparation_source(application_id, owner_id, kind, document_id, document_version_id)
                    values (?, ?, 'RESUME', ?, ?)
                    """, application, owner, resume.id(), resume.latestVersion().id());
            assertThat(selectedSources.selected(owner, application)).singleElement()
                    .extracting(SourceView::documentVersionId)
                    .isEqualTo(resume.latestVersion().id());
            status.setRollbackOnly();
        });

        assertThat(sources.get(owner, application).sources()).isEmpty();
    }

    @Test
    void concurrentSourceAndQuestionWritesShareTheApplicationRowLock() throws Exception {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var questionId = UUID.randomUUID();

        var results = runConcurrently(
                () -> sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id()))),
                () -> preparations.replaceQuestions(owner, application, new ReplaceQuestionsInput(
                        0L, List.of(new QuestionInput(questionId, "문항", null, "UNKNOWN", "UNKNOWN", false))))
        );

        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOfAny(
                SourceSelectionFailure.RevisionConflict.class,
                com.applytrack.preparation.application.PreparationFailure.RevisionConflict.class
        );
        assertThat(jdbc.queryForObject(
                "select preparation_revision from job_application where id=?", Long.class, application))
                .isEqualTo(1);
        var sourceCount = jdbc.queryForObject(
                "select count(*) from preparation_source where application_id=?", Integer.class, application);
        var questionCount = jdbc.queryForObject(
                "select count(*) from question where application_id=? and removed_at is null", Integer.class, application);
        assertThat(sourceCount + questionCount).isEqualTo(1);
    }

    @Test
    void concurrentHideAndNewSelectionSerializeOnTheDocumentRow() throws Exception {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));

        var results = runConcurrently(
                () -> sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id()))),
                () -> {
                    documents.hide(owner, resume.id());
                    return Boolean.TRUE;
                }
        );

        assertThat(jdbc.queryForObject("select in_library from document where id=?", Boolean.class, resume.id())).isFalse();
        var current = sources.get(owner, application);
        if (current.sources().isEmpty()) {
            assertThat(results.errors()).anyMatch(SourceSelectionFailure.MissingVersion.class::isInstance);
            assertThat(current.revision()).isZero();
        } else {
            assertThat(current.revision()).isEqualTo(1);
            assertThat(current.sources()).singleElement().satisfies(source -> {
                assertThat(source.documentVersionId()).isEqualTo(resume.latestVersion().id());
                assertThat(source.inLibrary()).isFalse();
                assertThat(source.file().id()).isEqualTo(resume.latestVersion().file().id());
            });
        }
    }

    @Test
    void staleDifferentSelectionConflictsAndDoesNotChangeApplicationRevision() {
        var owner = owner();
        var application = preparingApplication(owner);
        var resume = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "RESUME", "이력서", readyFile(owner, "resume.pdf", AcceptedSourceMedia.PDF)));
        var cover = documents.create(owner, new CreateDocumentInput(
                UUID.randomUUID(), "COVER_LETTER", "자소서", readyFile(owner, "cover.pdf", AcceptedSourceMedia.PDF)));
        sources.replace(owner, application, selection(0L, choice("RESUME", resume.latestVersion().id())));
        var before = applicationStamp(application);

        assertThatThrownBy(() -> sources.replace(owner, application, selection(
                0L, choice("COVER_LETTER", cover.latestVersion().id()))))
                .isInstanceOf(SourceSelectionFailure.RevisionConflict.class);
        assertThat(sources.get(owner, application).sources()).extracting(SourceView::kind).containsExactly("RESUME");
        assertThat(applicationStamp(application)).isEqualTo(before);
        assertThat(jdbc.queryForObject("select revision from job_application where id=?", Long.class, application)).isZero();
    }

    private ReplaceSourcesInput selection(long revision, SourceChoice... items) {
        return new ReplaceSourcesInput(revision, List.of(items));
    }

    private SourceChoice choice(String kind, UUID versionId) {
        return new SourceChoice(kind, versionId);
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

    private UUID insertOwnedVersion(UUID owner, String kind, String title, UUID fileId, boolean inLibrary) {
        UUID documentId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, in_library, revision, creation_fingerprint)
                values (?, ?, ?, ?, ?, ?, 0, ?)
                """, documentId, owner, UUID.randomUUID(), kind, title, inLibrary, FINGERPRINT);
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, 1, ?)
                """, versionId, documentId, owner, fileId, UUID.randomUUID());
        return versionId;
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private void markSubmitted(UUID application) {
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name='Example', submitted_posting_title='Backend', revision=revision+1
                where id=?
                """, application);
    }

    private ApplicationStamp applicationStamp(UUID application) {
        return jdbc.queryForObject("""
                select revision, updated_at, submission_status, submitted_company_name
                from job_application where id=?
                """, (row, index) -> new ApplicationStamp(
                row.getLong("revision"),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getString("submission_status"),
                row.getString("submitted_company_name")
        ), application);
    }

    private ConcurrentResult<Object> runConcurrently(Callable<?> first, Callable<?> second) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<Object>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return first.call();
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return second.call();
                    }
            );
            var values = new ArrayList<Object>();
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

    private record ApplicationStamp(
            long revision,
            OffsetDateTime updatedAt,
            String submissionStatus,
            String submittedCompanyName
    ) {
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
