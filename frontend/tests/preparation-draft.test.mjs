import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCaptureViewKeepingDraft, confirmDiscardUnsavedDraft, isQuestionDraftDirty, moveQuestionDraft,
  resetConfirmedOnContentEdit,
} from "../src/lib/preparation-draft.ts";
import { draftsFromView, emptyQuestionDraft } from "../src/lib/preparation-request.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const questionId = "22345678-1234-1234-1234-123456789012";
const secondId = "32345678-1234-1234-1234-123456789012";
const saved = [{
  id: questionId,
  position: 1,
  prompt: "지원 동기",
  limitValue: null,
  limitUnit: "UNKNOWN",
  spacePolicy: "UNKNOWN",
  confirmed: true,
}];
const view = {
  applicationId,
  submissionStatus: "PREPARING",
  revision: 2,
  automaticExtractionAvailable: false,
  captures: [],
  questions: saved,
};

test("treats incomplete or edited questions as dirty and resets confirmation after content edits", () => {
  const drafts = draftsFromView(saved);
  assert.equal(isQuestionDraftDirty(drafts, saved), false);
  assert.equal(isQuestionDraftDirty([...drafts, emptyQuestionDraft(secondId)], saved), true);
  const edited = resetConfirmedOnContentEdit(drafts[0], { ...drafts[0], prompt: "지원 동기와 입사 후 포부" });
  assert.equal(edited.confirmed, false);
  assert.equal(isQuestionDraftDirty([edited], saved), true);
  const confirmedOnly = resetConfirmedOnContentEdit(drafts[0], { ...drafts[0], confirmed: false });
  assert.equal(confirmedOnly.confirmed, false);
  assert.equal(resetConfirmedOnContentEdit(edited, { ...edited, confirmed: true }).confirmed, true);
});

test("keeps an unsaved question draft when a capture mutation returns the same saved questions", () => {
  const drafts = [{ ...draftsFromView(saved)[0], prompt: "작성 중인 문항", confirmed: false }];
  const next = {
    ...view,
    revision: 3,
    captures: [{
      id: "42345678-1234-1234-1234-123456789012",
      position: 1,
      file: {
        id: "52345678-1234-1234-1234-123456789012",
        originalName: "q.png",
        mediaType: "image/png",
        size: 12,
        createdAt: "2026-12-20T01:00:00Z",
      },
      createdAt: "2026-12-20T01:00:00Z",
    }],
  };
  const kept = applyCaptureViewKeepingDraft(next, drafts, saved);
  assert.equal(kept.conflict, false);
  assert.equal(kept.drafts[0].prompt, "작성 중인 문항");
  assert.equal(kept.view.revision, 3);
  assert.equal(kept.view.questions[0].prompt, "지원 동기");
  const conflicted = applyCaptureViewKeepingDraft({
    ...next,
    questions: [{ ...saved[0], prompt: "다른 화면에서 바꾼 문항" }],
  }, drafts, saved);
  assert.equal(conflicted.conflict, true);
  assert.equal(conflicted.drafts[0].prompt, "작성 중인 문항");
});

test("asks before discarding a dirty draft and reorders questions without inventing ids", () => {
  assert.equal(confirmDiscardUnsavedDraft(false, () => assert.fail("clean draft needs no confirm")), true);
  assert.equal(confirmDiscardUnsavedDraft(true, () => false), false);
  assert.equal(confirmDiscardUnsavedDraft(true, message => {
    assert.match(message, /저장하지 않은 문항/);
    return true;
  }), true);
  const first = emptyQuestionDraft(questionId);
  const second = emptyQuestionDraft(secondId);
  assert.deepEqual(moveQuestionDraft([first, second], 1, -1).map(item => item.id), [secondId, questionId]);
});
