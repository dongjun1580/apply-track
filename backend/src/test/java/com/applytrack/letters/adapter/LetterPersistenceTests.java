package com.applytrack.letters.adapter;

import com.applytrack.letters.application.AnswerInput;
import com.applytrack.letters.application.CreateLetterInput;
import com.applytrack.letters.application.LetterFailure;
import com.applytrack.letters.application.LetterOperations;
import com.applytrack.letters.application.LetterView;
import com.applytrack.letters.application.SaveAnswersInput;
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
class LetterPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String PDF = "application/pdf";

    @Autowired LetterOperations letters;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from letter_answer where owner_id=?", owner);
            jdbc.update("delete from letter_input where owner_id=?", owner);
            jdbc.update("delete from letter_version where owner_id=?", owner);
            jdbc.update("delete from preparation_source where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void createSnapshotsCurrentPostingQuestionsAndSourcesWithoutChangingApplication() {
        var owner = owner();
        var application = preparingApplication(owner, "현재회사", "현재공고", "https://example.test/job", "업무 원문", "자격 원문");
        var first = question(owner, application, 1, "첫 문항", 1000, "CHARACTERS", "INCLUDED", true);
        var second = question(owner, application, 2, "둘째 문항", null, "UNKNOWN", "UNKNOWN", true);
        var resume = selectedSource(owner, application, "RESUME", "기본 이력서", "resume.pdf");
        var before = applicationStamp(application);

        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));

        assertThat(created.origin()).isEqualTo("MANUAL");
        assertThat(created.status()).isEqualTo("DRAFT");
        assertThat(created.revision()).isZero();
        assertThat(created.preparationRevision()).isZero();
        assertThat(created.posting().companyName()).isEqualTo("현재회사");
        assertThat(created.posting().postingTitle()).isEqualTo("현재공고");
        assertThat(created.posting().sourceUrl()).isEqualTo("https://example.test/job");
        assertThat(created.posting().jobDescription()).isEqualTo("업무 원문");
        assertThat(created.posting().qualifications()).isEqualTo("자격 원문");
        assertThat(created.answers()).extracting(answer -> answer.questionId()).containsExactly(first, second);
        assertThat(created.answers()).extracting(answer -> answer.text()).containsExactly("", "");
        assertThat(created.answers().getFirst().prompt()).isEqualTo("첫 문항");
        assertThat(created.answers().getFirst().limitValue()).isEqualTo(1000);
        assertThat(created.inputs()).singleElement().satisfies(input -> {
            assertThat(input.kind()).isEqualTo("RESUME");
            assertThat(input.documentId()).isEqualTo(resume.documentId());
            assertThat(input.documentVersionId()).isEqualTo(resume.versionId());
            assertThat(input.versionNo()).isEqualTo(1);
            assertThat(input.documentTitle()).isEqualTo("기본 이력서");
            assertThat(input.file().originalName()).isEqualTo("resume.pdf");
        });
        assertThat(applicationStamp(application)).isEqualTo(before);
        assertThat(letters.list(owner, application, 0, 20).items()).singleElement().satisfies(summary -> {
            assertThat(summary.id()).isEqualTo(created.id());
            assertThat(summary.questionCount()).isEqualTo(2);
            assertThat(summary.inputCount()).isEqualTo(1);
        });
    }

    @Test
    void detailKeepsFrozenSnapshotAfterQuestionPostingSourceAndDocumentChanges() {
        var owner = owner();
        var application = preparingApplication(owner, "원래회사", "원래공고", null, "원래업무", "원래자격");
        var kept = question(owner, application, 1, "원래 문항", null, "UNKNOWN", "UNKNOWN", true);
        var hidden = question(owner, application, 2, "숨길 문항", null, "UNKNOWN", "UNKNOWN", true);
        var resume = selectedSource(owner, application, "RESUME", "원래 이력서", "resume.pdf");
        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));

        jdbc.update("update question set prompt=?, confirmed=false, updated_at=current_timestamp where id=?",
                "수정된 문항", kept);
        jdbc.update("update question set removed_at=current_timestamp where id=?", hidden);
        jdbc.update("""
                update job_application
                set company_name='바뀐회사', posting_title='바뀐공고', job_description='바뀐업무',
                    qualifications='바뀐자격', preparation_revision=preparation_revision+1
                where id=?
                """, application);
        jdbc.update("update document set title='바뀐 이력서', in_library=false, revision=revision+1 where id=?",
                resume.documentId());
        var replacementFile = readyFile(owner, "resume-v2.pdf", PDF);
        UUID replacementVersion = UUID.randomUUID();
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, 2, ?)
                """, replacementVersion, resume.documentId(), owner, replacementFile, UUID.randomUUID());
        jdbc.update("""
                update preparation_source
                set document_version_id=?, updated_at=current_timestamp
                where application_id=? and kind='RESUME'
                """, replacementVersion, application);

        var detail = letters.get(owner, application, created.id());
        assertThat(detail.posting().companyName()).isEqualTo("원래회사");
        assertThat(detail.posting().jobDescription()).isEqualTo("원래업무");
        assertThat(detail.answers()).extracting(answer -> answer.questionId()).containsExactly(kept, hidden);
        assertThat(detail.answers()).extracting(answer -> answer.prompt()).containsExactly("원래 문항", "숨길 문항");
        assertThat(detail.inputs()).singleElement().satisfies(input -> {
            assertThat(input.documentVersionId()).isEqualTo(resume.versionId());
            assertThat(input.versionNo()).isEqualTo(1);
            assertThat(input.documentTitle()).isEqualTo("원래 이력서");
            assertThat(input.file().id()).isEqualTo(resume.fileId());
        });
        assertThat(jdbc.queryForObject("select title from document where id=?", String.class, resume.documentId()))
                .isEqualTo("바뀐 이력서");
    }

    @Test
    void requestReplayReturnsCurrentDraftAndRejectsChangedPreparationRevision() {
        var owner = owner();
        var application = preparingApplication(owner);
        var questionId = question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var request = UUID.randomUUID();
        var created = letters.create(owner, application, new CreateLetterInput(request, 0L));
        var saved = letters.saveAnswers(owner, application, created.id(), answers(0L, questionId, "직접 작성"));
        jdbc.update("update job_application set preparation_revision=3, submission_status='SUBMITTED', submitted_on=current_date, submitted_company_name='Example', submitted_posting_title='Backend' where id=?",
                application);

        var replayed = letters.create(owner, application, new CreateLetterInput(request, 0L));
        assertThat(replayed.id()).isEqualTo(created.id());
        assertThat(replayed.revision()).isEqualTo(saved.revision());
        assertThat(replayed.answers().getFirst().text()).isEqualTo("직접 작성");
        assertThatThrownBy(() -> letters.create(owner, application, new CreateLetterInput(request, 3L)))
                .isInstanceOf(LetterFailure.RequestConflict.class);
        assertThat(jdbc.queryForObject("select count(*) from letter_version where application_id=?", Integer.class, application))
                .isEqualTo(1);
    }

    @Test
    void createRequiresConfirmedQuestionsPreparingStatusAndExactPreparationRevision() {
        var owner = owner();
        var application = preparingApplication(owner);
        assertThatThrownBy(() -> letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L)))
                .isInstanceOf(LetterFailure.QuestionsNotConfirmed.class);

        var questionId = question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", false);
        assertThatThrownBy(() -> letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L)))
                .isInstanceOf(LetterFailure.QuestionsNotConfirmed.class);

        jdbc.update("update question set confirmed=true where id=?", questionId);
        jdbc.update("update job_application set preparation_revision=2 where id=?", application);
        assertThatThrownBy(() -> letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L)))
                .isInstanceOf(LetterFailure.RevisionConflict.class);

        var submitted = preparingApplication(owner);
        question(owner, submitted, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        markSubmitted(submitted);
        assertThatThrownBy(() -> letters.create(owner, submitted, new CreateLetterInput(UUID.randomUUID(), 0L)))
                .isInstanceOf(LetterFailure.Closed.class);
        assertThat(jdbc.queryForObject("select count(*) from letter_version where owner_id=?", Integer.class, owner))
                .isZero();
    }

    @Test
    void savePreservesTextNormalizesCrlfAllowsEmptyAndRejectsInvalidSets() {
        var owner = owner();
        var application = preparingApplication(owner);
        var first = question(owner, application, 1, "첫 문항", null, "UNKNOWN", "UNKNOWN", true);
        var second = question(owner, application, 2, "둘째 문항", null, "UNKNOWN", "UNKNOWN", true);
        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));
        var before = applicationStamp(application);

        var saved = letters.saveAnswers(owner, application, created.id(), new SaveAnswersInput(0L, List.of(
                new AnswerInput(second, ""),
                new AnswerInput(first, "  유지할 공백\r\n둘째 줄  ")
        )));
        assertThat(saved.revision()).isEqualTo(1);
        assertThat(saved.answers().getFirst().text()).isEqualTo("  유지할 공백\n둘째 줄  ");
        assertThat(saved.answers().get(1).text()).isEmpty();
        assertThat(applicationStamp(application)).isEqualTo(before);

        var replayed = letters.saveAnswers(owner, application, created.id(), new SaveAnswersInput(0L, List.of(
                new AnswerInput(first, "  유지할 공백\n둘째 줄  "),
                new AnswerInput(second, "")
        )));
        assertThat(replayed.revision()).isEqualTo(1);
        assertThat(replayed.updatedAt()).isEqualTo(saved.updatedAt());

        assertThatThrownBy(() -> letters.saveAnswers(owner, application, created.id(), new SaveAnswersInput(1L, List.of(
                new AnswerInput(first, "하나")
        )))).isInstanceOf(LetterFailure.Invalid.class);
        assertThatThrownBy(() -> letters.saveAnswers(owner, application, created.id(), new SaveAnswersInput(1L, List.of(
                new AnswerInput(first, "하나"),
                new AnswerInput(UUID.randomUUID(), "둘")
        )))).isInstanceOf(LetterFailure.Invalid.class);
        assertThatThrownBy(() -> new AnswerInput(first, "본문\u0001"))
                .isInstanceOf(LetterFailure.Invalid.class);
        assertThatThrownBy(() -> new SaveAnswersInput(1L, List.of(
                new AnswerInput(first, "하나"),
                new AnswerInput(first, "중복")
        ))).isInstanceOf(LetterFailure.Invalid.class);
        assertThat(letters.get(owner, application, created.id()).answers().getFirst().text())
                .isEqualTo("  유지할 공백\n둘째 줄  ");
    }

    @Test
    void submittedDraftAllowsIdenticalReplayAndRejectsChangedAnswers() {
        var owner = owner();
        var application = preparingApplication(owner);
        var questionId = question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));
        letters.saveAnswers(owner, application, created.id(), answers(0L, questionId, "저장된 답"));
        markSubmitted(application);

        var replayed = letters.saveAnswers(owner, application, created.id(), answers(0L, questionId, "저장된 답"));
        assertThat(replayed.revision()).isEqualTo(1);
        assertThat(replayed.answers().getFirst().text()).isEqualTo("저장된 답");
        assertThatThrownBy(() -> letters.saveAnswers(
                owner, application, created.id(), answers(1L, questionId, "다른 답")))
                .isInstanceOf(LetterFailure.Closed.class);
        assertThat(letters.get(owner, application, created.id()).answers().getFirst().text()).isEqualTo("저장된 답");
    }

    @Test
    void ownershipTrashAndForeignParentHideLetters() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var sibling = preparingApplication(owner);
        var questionId = question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));
        var trashed = preparingApplication(owner);
        question(owner, trashed, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        assertThatThrownBy(() -> letters.list(other, application, 0, 20))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThatThrownBy(() -> letters.get(other, application, created.id()))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThatThrownBy(() -> letters.get(owner, sibling, created.id()))
                .isInstanceOf(LetterFailure.MissingLetter.class);
        assertThatThrownBy(() -> letters.get(owner, application, UUID.randomUUID()))
                .isInstanceOf(LetterFailure.MissingLetter.class);
        assertThatThrownBy(() -> letters.list(owner, trashed, 0, 20))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThatThrownBy(() -> letters.get(owner, trashed, created.id()))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThatThrownBy(() -> letters.create(owner, trashed, new CreateLetterInput(UUID.randomUUID(), 0L)))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThatThrownBy(() -> letters.saveAnswers(other, application, created.id(), answers(0L, questionId, "침범")))
                .isInstanceOf(LetterFailure.MissingApplication.class);
        assertThat(letters.get(owner, application, created.id()).answers().getFirst().text()).isEmpty();
    }

    @Test
    void listOrdersNewestFirstAndRejectsInvalidPages() {
        var owner = owner();
        var application = preparingApplication(owner);
        question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var first = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));
        jdbc.update("update letter_version set created_at = created_at - interval '1 minute' where id=?", first.id());
        var second = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));

        var page = letters.list(owner, application, 0, 20);
        assertThat(page.items()).extracting(summary -> summary.id()).containsExactly(second.id(), first.id());
        assertThat(page.totalElements()).isEqualTo(2);
        assertThatThrownBy(() -> letters.list(owner, application, -1, 20))
                .isInstanceOf(LetterFailure.Invalid.class);
        assertThatThrownBy(() -> letters.list(owner, application, 0, 101))
                .isInstanceOf(LetterFailure.Invalid.class);
    }

    @Test
    void concurrentCreateSameKeyReturnsOneDraftAndDifferentKeysKeepBoth() throws Exception {
        var owner = owner();
        var application = preparingApplication(owner);
        question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var sameKey = UUID.randomUUID();

        var same = runConcurrently(
                () -> letters.create(owner, application, new CreateLetterInput(sameKey, 0L)),
                () -> letters.create(owner, application, new CreateLetterInput(sameKey, 0L))
        );
        assertThat(same.errors()).isEmpty();
        assertThat(same.values()).hasSize(2);
        assertThat(same.values().get(0).id()).isEqualTo(same.values().get(1).id());
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_version where application_id=? and request_id=?",
                Integer.class, application, sameKey)).isEqualTo(1);

        var different = runConcurrently(
                () -> letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L)),
                () -> letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L))
        );
        assertThat(different.errors()).isEmpty();
        assertThat(different.values()).extracting(LetterView::id).doesNotHaveDuplicates();
        assertThat(jdbc.queryForObject("select count(*) from letter_version where application_id=?", Integer.class, application))
                .isEqualTo(3);
    }

    @Test
    void concurrentSavesKeepOneLetterRevisionWinner() throws Exception {
        var owner = owner();
        var application = preparingApplication(owner);
        var questionId = question(owner, application, 1, "문항", null, "UNKNOWN", "UNKNOWN", true);
        var created = letters.create(owner, application, new CreateLetterInput(UUID.randomUUID(), 0L));

        var results = runConcurrently(
                () -> letters.saveAnswers(owner, application, created.id(), answers(0L, questionId, "왼쪽")),
                () -> letters.saveAnswers(owner, application, created.id(), answers(0L, questionId, "오른쪽"))
        );
        assertThat(results.values()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(LetterFailure.RevisionConflict.class);
        var current = letters.get(owner, application, created.id());
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.answers().getFirst().text()).isIn("왼쪽", "오른쪽");
        assertThat(applicationStamp(application).preparationRevision()).isZero();
    }

    private SaveAnswersInput answers(long revision, UUID questionId, String text) {
        return new SaveAnswersInput(revision, List.of(new AnswerInput(questionId, text)));
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private UUID preparingApplication(UUID owner) {
        return preparingApplication(owner, "Example", "Backend", null, null, null);
    }

    private UUID preparingApplication(
            UUID owner,
            String company,
            String title,
            String sourceUrl,
            String jobDescription,
            String qualifications
    ) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, source_url,
                    job_description, qualifications, deadline_kind, submission_status)
                values (?, ?, ?, ?, ?, ?, ?, ?, 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID(), company, title, sourceUrl, jobDescription, qualifications);
        return id;
    }

    private UUID question(
            UUID owner,
            UUID application,
            int position,
            String prompt,
            Integer limitValue,
            String limitUnit,
            String spacePolicy,
            boolean confirmed
    ) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into question(
                    id, application_id, owner_id, position, prompt, limit_value, limit_unit, space_policy, confirmed)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, application, owner, position, prompt, limitValue, limitUnit, spacePolicy, confirmed);
        return id;
    }

    private SelectedDocument selectedSource(UUID owner, UUID application, String kind, String title, String fileName) {
        UUID fileId = readyFile(owner, fileName, PDF);
        UUID documentId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, creation_fingerprint)
                values (?, ?, ?, ?, ?, ?)
                """, documentId, owner, UUID.randomUUID(), kind, title, SHA256);
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, 1, ?)
                """, versionId, documentId, owner, fileId, UUID.randomUUID());
        jdbc.update("""
                insert into preparation_source(application_id, owner_id, kind, document_id, document_version_id)
                values (?, ?, ?, ?, ?)
                """, application, owner, kind, documentId, versionId);
        return new SelectedDocument(documentId, versionId, fileId);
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

    private void markSubmitted(UUID application) {
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name=company_name, submitted_posting_title=posting_title, revision=revision+1
                where id=?
                """, application);
    }

    private ApplicationStamp applicationStamp(UUID application) {
        return jdbc.queryForObject("""
                select revision, preparation_revision, updated_at, submission_status
                from job_application where id=?
                """, (row, index) -> new ApplicationStamp(
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getString("submission_status")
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

    private record SelectedDocument(UUID documentId, UUID versionId, UUID fileId) {
    }

    private record ApplicationStamp(
            long revision,
            long preparationRevision,
            OffsetDateTime updatedAt,
            String submissionStatus
    ) {
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
