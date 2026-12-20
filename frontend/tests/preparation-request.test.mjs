import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captureAttachPayload, emptyQuestionDraft, normalizeQuestionInput, questionsSavePayload,
} from "../src/lib/preparation-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const fileId = "22345678-1234-1234-1234-123456789012";
const questionId = "32345678-1234-1234-1234-123456789012";

test("builds capture attach and full question save payloads including an empty list", () => {
  assert.deepEqual(captureAttachPayload(requestId, fileId, 2), { requestId, fileId, revision: 2 });
  assert.equal(captureAttachPayload(requestId, fileId, -1), null);
  const draft = {
    ...emptyQuestionDraft(questionId),
    prompt: "  지원 동기를 작성해 주세요.  ",
    limitText: "800",
    limitUnit: "BYTES",
    spacePolicy: "EXCLUDED",
    confirmed: true,
  };
  assert.deepEqual(normalizeQuestionInput(draft), {
    id: questionId,
    prompt: "지원 동기를 작성해 주세요.",
    limitValue: 800,
    limitUnit: "BYTES",
    spacePolicy: "EXCLUDED",
    confirmed: true,
  });
  assert.deepEqual(questionsSavePayload(4, [draft]), {
    revision: 4,
    questions: [{
      id: questionId,
      prompt: "지원 동기를 작성해 주세요.",
      limitValue: 800,
      limitUnit: "BYTES",
      spacePolicy: "EXCLUDED",
      confirmed: true,
    }],
  });
  assert.deepEqual(questionsSavePayload(0, []), { revision: 0, questions: [] });
});

test("keeps unknown limits unknown and rejects incomplete question drafts", () => {
  const unknown = { ...emptyQuestionDraft(questionId), prompt: "문항", confirmed: false };
  assert.deepEqual(normalizeQuestionInput(unknown), {
    id: questionId, prompt: "문항", limitValue: null, limitUnit: "UNKNOWN", spacePolicy: "UNKNOWN", confirmed: false,
  });
  assert.equal(normalizeQuestionInput({ ...unknown, prompt: "   " }), null);
  assert.equal(normalizeQuestionInput({ ...unknown, prompt: "가".repeat(5001) }), null);
  assert.equal(normalizeQuestionInput({ ...unknown, limitText: "10", limitUnit: "UNKNOWN" }), null);
  assert.equal(normalizeQuestionInput({ ...unknown, limitText: "0", limitUnit: "CHARACTERS" }), null);
  assert.equal(questionsSavePayload(1, [unknown, { ...unknown }]), null);
});
