import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import {
  confirmationAnswersIssue, letterAnswersSavePayload, letterConfirmationPayload, letterCreatePayload,
  letterForkPayload, normalizeAnswerText,
} from "../src/lib/letter-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const questionId = "22345678-1234-1234-1234-123456789012";
const otherQuestionId = "32345678-1234-1234-1234-123456789012";

test("normalizes CRLF answers, keeps spaces, and allows a blank middle save", () => {
  assert.equal(normalizeAnswerText("첫줄\r\n둘째\r셋째\n\t유지  "), "첫줄\n둘째\n셋째\n\t유지  ");
  assert.equal(normalizeAnswerText(""), "");
  assert.equal(normalizeAnswerText("숨은\u0000문자"), null);
  assert.equal(normalizeAnswerText("숨은\u007f문자"), null);
  assert.equal(normalizeAnswerText("숨은\u0085문자"), null);
  assert.equal(normalizeAnswerText("숨은\u009f문자"), null);
  assert.equal(normalizeAnswerText("가".repeat(20001)), null);
  assert.deepEqual(letterCreatePayload(requestId, 4), { requestId, preparationRevision: 4 });
  assert.equal(letterCreatePayload(requestId, -1), null);
  assert.deepEqual(letterAnswersSavePayload(2, [{ questionId, text: "답\r\n변" }], [questionId]), {
    revision: 2,
    answers: [{ questionId, text: "답\n변" }],
  });
});

test("requires the exact snapshot question ids and rejects extras or missing answers", () => {
  assert.equal(letterAnswersSavePayload(1, [{ questionId, text: "답" }], [questionId, otherQuestionId]), null);
  assert.equal(letterAnswersSavePayload(1, [
    { questionId, text: "답" },
    { questionId: otherQuestionId, text: "다른 답" },
  ], [questionId]), null);
  assert.equal(letterAnswersSavePayload(1, [
    { questionId, text: "답" },
    { questionId, text: "중복" },
  ], [questionId, otherQuestionId]), null);
});

test("builds a save payload for thirty full Korean answers", () => {
  const drafts = Array.from({ length: 30 }, (_, index) => ({
    questionId: `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
    text: "가".repeat(20000),
  }));
  const payload = letterAnswersSavePayload(7, drafts, drafts.map(item => item.questionId));
  assert.equal(payload?.answers.length, 30);
  assert.equal(payload?.answers[0].text.length, 20000);
  const body = JSON.stringify(payload);
  assert.ok(Buffer.byteLength(body) > 1048576);
  assert.ok(Buffer.byteLength(body) < 8388608);
});

const snapshot = [{
  questionId,
  position: 1,
  prompt: "지원 동기",
  limitValue: 3,
  limitUnit: "CHARACTERS",
  spacePolicy: "INCLUDED",
  text: "",
}];

test("builds confirmation only with both reviews, non-blank answers, and known character limits", () => {
  assert.deepEqual(letterForkPayload(requestId), { requestId });
  assert.equal(letterForkPayload("not-a-uuid"), null);
  assert.equal(letterConfirmationPayload(1, [{ questionId, text: "답변" }], snapshot, false, true), null);
  assert.equal(letterConfirmationPayload(1, [{ questionId, text: "답변" }], snapshot, true, false), null);
  assert.equal(letterConfirmationPayload(1, [{ questionId, text: " \n\t" }], snapshot, true, true), null);
  assert.equal(letterConfirmationPayload(1, [{ questionId, text: "가나다라" }], snapshot, true, true), null);
  assert.deepEqual(letterConfirmationPayload(1, [{ questionId, text: "답\r\n변" }], snapshot, true, true), {
    revision: 1,
    answers: [{ questionId, text: "답\n변" }],
    reviewed: true,
    siteLimitsReviewed: true,
  });
  assert.match(confirmationAnswersIssue([{ questionId, text: "가나다라" }], snapshot) ?? "", /제한/);
  assert.equal(confirmationAnswersIssue([{ questionId, text: "가나" }], [{
    ...snapshot[0], limitUnit: "BYTES", spacePolicy: "UNKNOWN", limitValue: 1,
  }]), null);
});
