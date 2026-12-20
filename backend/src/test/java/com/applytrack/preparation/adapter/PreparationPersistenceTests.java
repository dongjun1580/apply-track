package com.applytrack.preparation.adapter;

import com.applytrack.files.application.FileFailure;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationFailure;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.PreparationView;
import com.applytrack.preparation.application.QuestionInput;
import com.applytrack.preparation.application.QuestionView;
import com.applytrack.preparation.application.ReplaceQuestionsInput;
import com.applytrack.preparation.domain.CaptureImageMedia;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class PreparationPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired PreparationOperations preparations;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void emptyPreparationStartsAtRevisionZeroAndKeepsApplicationRevision() {
        var owner = owner();
        var application = preparingApplication(owner);
        var before = applicationStamp(application);

        var view = preparations.get(owner, application);

        assertThat(view.applicationId()).isEqualTo(application);
        assertThat(view.submissionStatus()).isEqualTo("PREPARING");
        assertThat(view.revision()).isZero();
        assertThat(view.automaticExtractionAvailable()).isFalse();
        assertThat(view.captures()).isEmpty();
        assertThat(view.questions()).isEmpty();
        assertThat(applicationStamp(application)).isEqualTo(before);
    }

    @Test
    void captureAcceptsReadyPngAndJpegAndRejectsPdf() {
        var owner = owner();
        var application = preparingApplication(owner);
        var png = readyFile(owner, "questions.png", CaptureImageMedia.PNG);
        var jpeg = readyFile(owner, "questions.jpg", CaptureImageMedia.JPEG);
        var pdf = readyFile(owner, "questions.pdf", "application/pdf");

        var created = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), png, 0L));
        assertThat(created.preparation().revision()).isEqualTo(1);
        assertThat(created.preparation().captures()).singleElement().satisfies(capture -> {
            assertThat(capture.id()).isEqualTo(created.captureId());
            assertThat(capture.position()).isEqualTo(1);
            assertThat(capture.file().id()).isEqualTo(png);
            assertThat(capture.file().mediaType()).isEqualTo(CaptureImageMedia.PNG);
        });

        var second = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), jpeg, 1L));
        assertThat(second.preparation().captures()).extracting(capture -> capture.file().id())
                .containsExactly(png, jpeg);
        assertThat(second.preparation().revision()).isEqualTo(2);

        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), pdf, 2L)))
                .isInstanceOf(PreparationFailure.Invalid.class);
        assertThat(preparations.get(owner, application).captures()).hasSize(2);
        assertThat(jdbc.queryForObject("select count(*) from file_asset where id=?", Integer.class, pdf)).isEqualTo(1);
    }

    @Test
    void parentLookupHidesForeignTrashAndMissingFilesUntilApplicationIsVisible() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var otherApplication = preparingApplication(other);
        var file = readyFile(owner, "mine.png", CaptureImageMedia.PNG);
        var otherFile = readyFile(other, "other.png", CaptureImageMedia.PNG);
        var uploading = uploadingFile(owner, "pending.png");
        var trashed = preparingApplication(owner);
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        assertThatThrownBy(() -> preparations.get(other, application))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThatThrownBy(() -> preparations.get(owner, trashed))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThatThrownBy(() -> preparations.get(owner, UUID.randomUUID()))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThatThrownBy(() -> preparations.addCapture(
                other, application, new CaptureInput(UUID.randomUUID(), otherFile, 0L)))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), otherFile, 0L)))
                .isInstanceOf(FileFailure.class);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), uploading, 0L)))
                .isInstanceOf(FileFailure.class);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, otherApplication, new CaptureInput(UUID.randomUUID(), file, 0L)))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThat(preparations.get(owner, application).revision()).isZero();
    }

    @Test
    void captureReplayDeleteAndSameFileRulesPreserveRevisionAndFiles() {
        var owner = owner();
        var application = preparingApplication(owner);
        var file = readyFile(owner, "capture.png", CaptureImageMedia.PNG);
        var request = UUID.randomUUID();
        var created = preparations.addCapture(owner, application, new CaptureInput(request, file, 0L));
        var laterFile = readyFile(owner, "later.png", CaptureImageMedia.PNG);
        preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), laterFile, 1L));

        var replayed = preparations.addCapture(owner, application, new CaptureInput(request, file, 0L));
        assertThat(replayed.captureId()).isEqualTo(created.captureId());
        assertThat(replayed.preparation().revision()).isEqualTo(2);

        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(request, laterFile, 2L)))
                .isInstanceOf(PreparationFailure.RequestConflict.class);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), file, 2L)))
                .isInstanceOf(PreparationFailure.CaptureExists.class);

        var hidden = preparations.hideCapture(owner, application, created.captureId(), 2L);
        assertThat(hidden.revision()).isEqualTo(3);
        assertThat(hidden.captures()).extracting(capture -> capture.file().id()).containsExactly(laterFile);

        var replayAfterRemove = preparations.addCapture(owner, application, new CaptureInput(request, file, 0L));
        assertThat(replayAfterRemove.captureId()).isEqualTo(created.captureId());
        assertThat(replayAfterRemove.preparation().revision()).isEqualTo(3);
        assertThat(replayAfterRemove.preparation().captures()).hasSize(1);

        var repeatedDelete = preparations.hideCapture(owner, application, created.captureId(), 0L);
        assertThat(repeatedDelete.revision()).isEqualTo(3);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), file, 3L)))
                .isInstanceOf(PreparationFailure.CaptureExists.class);
        assertThatThrownBy(() -> preparations.hideCapture(owner, application, laterCaptureId(hidden), 2L))
                .isInstanceOf(PreparationFailure.RevisionConflict.class);
        assertThat(jdbc.queryForObject("select count(*) from file_asset where id=?", Integer.class, file)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "select max(position) from question_capture where application_id=?", Integer.class, application))
                .isEqualTo(2);
    }

    @Test
    void captureLimitCountsOnlyActiveRowsAndKeepsSequentialPositions() {
        var owner = owner();
        var application = preparingApplication(owner);
        UUID firstCapture = null;
        for (int index = 0; index < 20; index++) {
            var file = readyFile(owner, "capture-" + index + ".png", CaptureImageMedia.PNG);
            var created = preparations.addCapture(
                    owner, application, new CaptureInput(UUID.randomUUID(), file, (long) index));
            if (index == 0) {
                firstCapture = created.captureId();
            }
        }
        var extra = readyFile(owner, "extra.png", CaptureImageMedia.PNG);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), extra, 20L)))
                .isInstanceOf(PreparationFailure.CaptureLimitReached.class);
        assertThat(preparations.get(owner, application).captures()).hasSize(20);
        assertThat(preparations.get(owner, application).revision()).isEqualTo(20);

        preparations.hideCapture(owner, application, firstCapture, 20L);
        var added = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), extra, 21L));
        assertThat(added.preparation().captures()).hasSize(20);
        assertThat(added.preparation().captures().getLast().position()).isEqualTo(21);
        assertThat(added.preparation().revision()).isEqualTo(22);
    }

    @Test
    void submittedPreparationIsReadableAndRejectsNewWrites() {
        var owner = owner();
        var application = preparingApplication(owner);
        var file = readyFile(owner, "capture.png", CaptureImageMedia.PNG);
        var questionId = UUID.randomUUID();
        preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), file, 0L));
        preparations.replaceQuestions(owner, application, questions(1L, question(questionId, "문항", true)));
        markSubmitted(application);
        var before = applicationStamp(application);
        var current = preparations.get(owner, application);

        assertThat(current.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(current.questions()).hasSize(1);
        var replayed = preparations.replaceQuestions(
                owner, application, questions(0L, question(questionId, "문항", true)));
        assertThat(replayed.revision()).isEqualTo(current.revision());

        var extra = readyFile(owner, "later.png", CaptureImageMedia.PNG);
        assertThatThrownBy(() -> preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), extra, current.revision())))
                .isInstanceOf(PreparationFailure.Closed.class);
        assertThatThrownBy(() -> preparations.replaceQuestions(
                owner, application, questions(current.revision(), question(questionId, "다른 문항", true))))
                .isInstanceOf(PreparationFailure.Closed.class);
        assertThatThrownBy(() -> preparations.hideCapture(
                owner, application, current.captures().getFirst().id(), current.revision()))
                .isInstanceOf(PreparationFailure.Closed.class);
        assertThat(preparations.get(owner, application).revision()).isEqualTo(current.revision());
        assertThat(applicationStamp(application)).isEqualTo(before);
        assertThat(jdbc.queryForObject(
                "select submitted_company_name from job_application where id=?", String.class, application))
                .isEqualTo("Example");
    }

    @Test
    void questionsKeepStableIdsAcrossReorderHideRestoreAndNoop() {
        var owner = owner();
        var application = preparingApplication(owner);
        var first = UUID.randomUUID();
        var second = UUID.randomUUID();
        var saved = preparations.replaceQuestions(owner, application, questions(
                0L,
                question(first, "  첫 문항  ", false),
                question(second, "둘째 문항", true)
        ));
        assertThat(saved.revision()).isEqualTo(1);
        assertThat(saved.questions()).extracting(QuestionView::id).containsExactly(first, second);
        assertThat(saved.questions().getFirst().prompt()).isEqualTo("첫 문항");
        assertThat(saved.questions().getFirst().position()).isEqualTo(1);

        var reordered = preparations.replaceQuestions(owner, application, questions(
                1L,
                question(second, "둘째 문항", true),
                question(first, "첫 문항", false)
        ));
        assertThat(reordered.questions()).extracting(QuestionView::id).containsExactly(second, first);
        assertThat(reordered.questions()).extracting(QuestionView::position).containsExactly(1, 2);
        assertThat(reordered.revision()).isEqualTo(2);

        var hidden = preparations.replaceQuestions(owner, application, questions(2L, question(second, "둘째 문항", true)));
        assertThat(hidden.questions()).extracting(QuestionView::id).containsExactly(second);
        assertThat(jdbc.queryForObject("select removed_at is not null from question where id=?", Boolean.class, first))
                .isTrue();

        var restored = preparations.replaceQuestions(owner, application, questions(
                3L,
                question(first, "첫 문항 수정", false),
                question(second, "둘째 문항", true)
        ));
        assertThat(restored.questions()).extracting(QuestionView::id).containsExactly(first, second);
        assertThat(restored.questions().getFirst().prompt()).isEqualTo("첫 문항 수정");
        assertThat(restored.revision()).isEqualTo(4);

        var noop = preparations.replaceQuestions(owner, application, questions(
                0L,
                question(first, "첫 문항 수정", false),
                question(second, "둘째 문항", true)
        ));
        assertThat(noop.revision()).isEqualTo(4);
        assertThatThrownBy(() -> preparations.replaceQuestions(
                owner, application, questions(3L, question(first, "다른 내용", false))))
                .isInstanceOf(PreparationFailure.RevisionConflict.class);
        assertThat(preparations.get(owner, application).questions()).hasSize(2);
    }

    @Test
    void invalidQuestionsAndForeignIdsLeaveCurrentRowsUnchanged() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var otherApplication = preparingApplication(other);
        var kept = UUID.randomUUID();
        preparations.replaceQuestions(owner, application, questions(0L, question(kept, "유지", false)));
        var foreign = UUID.randomUUID();
        preparations.replaceQuestions(other, otherApplication, questions(0L, question(foreign, "타인", false)));

        var duplicate = UUID.randomUUID();
        assertThatThrownBy(() -> preparations.replaceQuestions(
                owner, application, new ReplaceQuestionsInput(1L, List.of(
                        question(duplicate, "하나", false),
                        question(duplicate, "둘", false)
                ))))
                .isInstanceOf(PreparationFailure.Invalid.class);
        assertThatThrownBy(() -> new QuestionInput(UUID.randomUUID(), "문항", null, "UNKNOWN", "UNKNOWN", null))
                .isInstanceOf(PreparationFailure.Invalid.class);
        assertThatThrownBy(() -> preparations.replaceQuestions(
                owner, application, questions(1L, question(foreign, "가로채기", false))))
                .isInstanceOf(PreparationFailure.Invalid.class);
        assertThatThrownBy(() -> preparations.replaceQuestions(
                owner, application, new ReplaceQuestionsInput(1L, tooManyQuestions())))
                .isInstanceOf(PreparationFailure.Invalid.class);

        var current = preparations.get(owner, application);
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.questions()).extracting(QuestionView::id).containsExactly(kept);
        assertThat(jdbc.queryForObject("select application_id from question where id=?", UUID.class, foreign))
                .isEqualTo(otherApplication);
    }

    @Test
    void concurrentDifferentWritesKeepOneWinner() throws Exception {
        var owner = owner();
        var application = preparingApplication(owner);
        var left = UUID.randomUUID();
        var right = UUID.randomUUID();

        var results = runConcurrently(
                () -> preparations.replaceQuestions(owner, application, questions(0L, question(left, "왼쪽", false))),
                () -> preparations.replaceQuestions(owner, application, questions(0L, question(right, "오른쪽", false)))
        );

        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(PreparationFailure.RevisionConflict.class);
        assertThat(preparations.get(owner, application).revision()).isEqualTo(1);
        assertThat(preparations.get(owner, application).questions()).hasSize(1);
    }

    @Test
    void concurrentGlobalQuestionIdCollisionFailsSafely() throws Exception {
        var owner = owner();
        var firstApp = preparingApplication(owner);
        var secondApp = preparingApplication(owner);
        var firstKept = UUID.randomUUID();
        var secondKept = UUID.randomUUID();
        preparations.replaceQuestions(owner, firstApp, questions(0L, question(firstKept, "첫째 유지", false)));
        preparations.replaceQuestions(owner, secondApp, questions(0L, question(secondKept, "둘째 유지", false)));
        var shared = UUID.randomUUID();

        var results = runConcurrently(
                () -> preparations.replaceQuestions(owner, firstApp, questions(
                        1L, question(firstKept, "첫째 유지", false), question(shared, "공유", false))),
                () -> preparations.replaceQuestions(owner, secondApp, questions(
                        1L, question(secondKept, "둘째 유지", false), question(shared, "공유", false)))
        );

        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(PreparationFailure.Invalid.class);
        assertThat(jdbc.queryForObject("select count(*) from question where id=?", Integer.class, shared)).isEqualTo(1);
        var firstView = preparations.get(owner, firstApp);
        var secondView = preparations.get(owner, secondApp);
        assertThat(firstView.revision() + secondView.revision()).isEqualTo(3);
        if (firstView.revision() == 1) {
            assertThat(firstView.questions()).extracting(QuestionView::id).containsExactly(firstKept);
            assertThat(secondView.questions()).extracting(QuestionView::id).containsExactly(secondKept, shared);
        } else {
            assertThat(secondView.revision()).isEqualTo(1);
            assertThat(secondView.questions()).extracting(QuestionView::id).containsExactly(secondKept);
            assertThat(firstView.questions()).extracting(QuestionView::id).containsExactly(firstKept, shared);
        }
    }

    @Test
    void captureDeleteRejectsOtherApplicationAndOwner() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var sibling = preparingApplication(owner);
        var file = readyFile(owner, "capture.png", CaptureImageMedia.PNG);
        var created = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), file, 0L));

        assertThatThrownBy(() -> preparations.hideCapture(owner, sibling, created.captureId(), 0L))
                .isInstanceOf(PreparationFailure.MissingCapture.class);
        assertThatThrownBy(() -> preparations.hideCapture(other, application, created.captureId(), 0L))
                .isInstanceOf(PreparationFailure.MissingApplication.class);
        assertThatThrownBy(() -> preparations.hideCapture(owner, application, UUID.randomUUID(), 1L))
                .isInstanceOf(PreparationFailure.MissingCapture.class);
        assertThat(preparations.get(owner, application).captures()).hasSize(1);
    }

    private UUID laterCaptureId(PreparationView view) {
        return view.captures().getFirst().id();
    }

    private ReplaceQuestionsInput questions(long revision, QuestionInput... items) {
        return new ReplaceQuestionsInput(revision, List.of(items));
    }

    private QuestionInput question(UUID id, String prompt, boolean confirmed) {
        return new QuestionInput(id, prompt, null, "UNKNOWN", "UNKNOWN", confirmed);
    }

    private List<QuestionInput> tooManyQuestions() {
        var items = new ArrayList<QuestionInput>();
        for (int index = 0; index < 31; index++) {
            items.add(question(UUID.randomUUID(), "문항 " + index, false));
        }
        return items;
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
