import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canConfirmLetter, canCreateManualLetter, canStartOrRetryLetterFork, canStartOrRetryManualLetterCreate,
  confirmDiscardUnsavedLetterDraft, confirmedAllCopyText, confirmedAnswerCopyText, createBlockedReason,
  isLetterDraftDirty, letterEditorReadonly, letterReadonlyFromParent, nextAnswersSaveBody,
  nextLetterCreateAttempt, nextLetterForkAttempt, shouldApplyLetterFetch, shouldClearLetterEditorOnLoad,
} from "../src/lib/letter-draft.ts";
import { draftsFromLetter } from "../src/lib/letter-request.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const letterId = "22345678-1234-1234-1234-123456789012";
const questionId = "32345678-1234-1234-1234-123456789012";
const preparation = {
  applicationId,
  submissionStatus: "PREPARING",
  revision: 5,
  automaticExtractionAvailable: false,
  captures: [],
  questions: [{
    id: questionId,
    position: 1,
    prompt: "지원 동기",
    limitValue: null,
    limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN",
    confirmed: true,
  }],
};
const view = {
  id: letterId,
  applicationId,
  origin: "MANUAL",
  status: "DRAFT",
  revision: 1,
  preparationRevision: 5,
  confirmedAt: null,
  parentLetterId: null,
  posting: {
    companyName: "테스트회사",
    postingTitle: "백엔드",
    sourceUrl: null,
    jobDescription: null,
    qualifications: null,
  },
  inputs: [],
  answers: [{
    questionId,
    position: 1,
    prompt: "지원 동기",
    limitValue: null,
    limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN",
    text: "",
  }],
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("enables manual create only for a preparing application with confirmed questions", () => {
  assert.equal(canCreateManualLetter(preparation), true);
  assert.equal(canCreateManualLetter({ ...preparation, questions: [] }), false);
  assert.equal(canCreateManualLetter({
    ...preparation,
    questions: [{ ...preparation.questions[0], confirmed: false }],
  }), false);
  assert.equal(canCreateManualLetter({ ...preparation, submissionStatus: "SUBMITTED" }), false);
  assert.match(createBlockedReason({ ...preparation, questions: [] }) ?? "", /1개 이상/);
});

test("does not treat DRAFT letter status as readonly and keeps dirty answers on late fetches", () => {
  assert.equal(letterReadonlyFromParent("PREPARING"), false);
  assert.equal(letterReadonlyFromParent("SUBMITTED"), true);
  assert.equal(letterReadonlyFromParent(view.status), false);
  const drafts = draftsFromLetter(view);
  assert.equal(isLetterDraftDirty(drafts, view), false);
  assert.equal(isLetterDraftDirty([{ questionId, text: "작성 중" }], view), true);
  assert.equal(shouldApplyLetterFetch({
    dirty: true, explicitReload: false, generation: 3, currentGeneration: 3, aborted: false,
  }), false);
  assert.equal(shouldApplyLetterFetch({
    dirty: false, explicitReload: false, generation: 2, currentGeneration: 3, aborted: false,
  }), false);
  assert.equal(shouldApplyLetterFetch({
    dirty: false, explicitReload: false, generation: 3, currentGeneration: 3, aborted: true,
  }), false);
  assert.equal(confirmDiscardUnsavedLetterDraft(true, () => false), false);
  assert.equal(shouldClearLetterEditorOnLoad(true, false), false);
  assert.equal(shouldClearLetterEditorOnLoad(true, true), true);
  assert.equal(shouldClearLetterEditorOnLoad(false, false), true);
  assert.equal(shouldApplyLetterFetch({
    dirty: true, explicitReload: true, generation: 3, currentGeneration: 3, aborted: false,
  }), true);
});

test("keeps an unresolved create command across preparation changes and resets only after resolution", () => {
  const first = nextLetterCreateAttempt(null, 5, () => "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  const retry = nextLetterCreateAttempt(first, 5, () => "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
  const changed = nextLetterCreateAttempt(first, 6, () => "cccccccc-cccc-cccc-cccc-cccccccccccc");
  assert.equal(retry.requestId, first.requestId);
  assert.equal(changed.requestId, first.requestId);
  assert.equal(changed.preparationRevision, 5);
  assert.equal(nextLetterCreateAttempt(null, 6, () => "cccccccc-cccc-cccc-cccc-cccccccccccc").preparationRevision, 6);
  assert.equal(nextAnswersSaveBody("payload-a", "payload-a"), "payload-a");
  assert.equal(nextAnswersSaveBody("payload-a", "payload-b"), "payload-b");
  assert.equal(canStartOrRetryManualLetterCreate(preparation, false), true);
  assert.equal(canStartOrRetryManualLetterCreate({
    ...preparation,
    questions: [{ ...preparation.questions[0], confirmed: false }],
  }, false), false);
  assert.equal(canStartOrRetryManualLetterCreate({
    ...preparation,
    questions: [{ ...preparation.questions[0], confirmed: false }],
  }, true), true);
  assert.equal(canStartOrRetryManualLetterCreate({ ...preparation, submissionStatus: "SUBMITTED" }, true), true);
  assert.equal(canStartOrRetryManualLetterCreate(null, true), false);
});

test("keeps confirmed answers readonly, copies only persisted confirmed text, and retries fork with the same request id", () => {
  const confirmed = {
    ...view,
    status: "CONFIRMED",
    revision: 2,
    confirmedAt: "2026-12-21T03:00:00Z",
    answers: [
      { ...view.answers[0], text: "첫 답변" },
      {
        questionId: "42345678-1234-1234-1234-123456789012",
        position: 2,
        prompt: "성장 과정",
        limitValue: null,
        limitUnit: "UNKNOWN",
        spacePolicy: "UNKNOWN",
        text: "둘째 답변",
      },
    ],
  };
  assert.equal(letterEditorReadonly("PREPARING", "DRAFT"), false);
  assert.equal(letterEditorReadonly("PREPARING", "CONFIRMED"), true);
  assert.equal(letterEditorReadonly("SUBMITTED", "CONFIRMED"), true);
  assert.equal(canConfirmLetter("PREPARING", "DRAFT", false), true);
  assert.equal(canConfirmLetter("SUBMITTED", "DRAFT", false), false);
  assert.equal(canConfirmLetter("SUBMITTED", "DRAFT", true), true);
  assert.equal(canStartOrRetryLetterFork("PREPARING", "CONFIRMED", false), true);
  assert.equal(canStartOrRetryLetterFork("SUBMITTED", "CONFIRMED", false), false);
  assert.equal(canStartOrRetryLetterFork("SUBMITTED", "CONFIRMED", true), true);
  assert.equal(canStartOrRetryLetterFork("PREPARING", "DRAFT", true), false);
  assert.equal(confirmedAnswerCopyText(view, questionId), null);
  assert.equal(confirmedAllCopyText(view), null);
  assert.equal(confirmedAnswerCopyText(confirmed, questionId), "첫 답변");
  assert.equal(confirmedAllCopyText(confirmed), "지원 동기\n첫 답변\n\n성장 과정\n둘째 답변");
  const first = nextLetterForkAttempt(null, () => "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  const retry = nextLetterForkAttempt(first, () => "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
  assert.equal(retry.requestId, first.requestId);
});
