import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answersMatchNormalized, confirmedLetterDetailPath, isCreatedManualLetterView, isForkedLetterView,
  isLetterAnswerView, isLetterSummary, isLetterSummaryPage, isLetterView, letterAnswersAreBlank, letterDownloadPath,
} from "../src/lib/letter-response.ts";
import { nextLetterForkAttempt } from "../src/lib/letter-draft.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const letterId = "32345678-1234-1234-1234-123456789012";
const questionId = "42345678-1234-1234-1234-123456789012";
const documentId = "52345678-1234-1234-1234-123456789012";
const versionId = "62345678-1234-1234-1234-123456789012";
const fileId = "72345678-1234-1234-1234-123456789012";

const file = {
  id: fileId,
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-21T01:00:00Z",
};
const input = {
  kind: "RESUME",
  documentId,
  documentVersionId: versionId,
  versionNo: 1,
  documentTitle: "기본 이력서",
  file,
};
const answer = {
  questionId,
  position: 1,
  prompt: "지원 동기를 작성해 주세요.",
  limitValue: 500,
  limitUnit: "CHARACTERS",
  spacePolicy: "INCLUDED",
  text: "",
};
const view = {
  id: letterId,
  applicationId,
  origin: "MANUAL",
  status: "DRAFT",
  revision: 0,
  preparationRevision: 3,
  confirmedAt: null,
  parentLetterId: null,
  posting: {
    companyName: "테스트회사",
    postingTitle: "백엔드",
    sourceUrl: null,
    jobDescription: "서버 개발",
    qualifications: null,
  },
  inputs: [input],
  answers: [answer],
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};
const summary = {
  id: letterId,
  applicationId,
  origin: "MANUAL",
  status: "DRAFT",
  revision: 0,
  preparationRevision: 3,
  confirmedAt: null,
  parentLetterId: null,
  questionCount: 1,
  inputCount: 1,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("accepts a blank manual draft, frozen inputs, and summaries without bodies", () => {
  assert.equal(isLetterView(view, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, inputs: [] }, applicationId, letterId), true);
  assert.equal(isLetterView({
    ...view,
    answers: [{ ...answer, position: 1 }],
  }, applicationId, letterId), true);
  assert.equal(letterAnswersAreBlank(view), true);
  assert.equal(isLetterSummary(summary, applicationId), true);
  assert.equal(isLetterSummaryPage({
    items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, applicationId), true);
  assert.equal(letterDownloadPath(fileId), `/api/files/${fileId}`);
});

test("accepts AI origin letters and still rejects unknown origins, body-bearing summaries, capture files, and mismatched answers", () => {
  assert.equal(isLetterView({ ...view, origin: "AI" }, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, origin: "AI", generationJobId: "a2345678-1234-1234-1234-123456789012" }, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, origin: "AI", generationJobId: null }, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, origin: "AI", generationJobId: "not-a-uuid" }, applicationId, letterId), false);
  assert.equal(isLetterSummary({ ...summary, origin: "AI" }, applicationId), true);
  assert.equal(isLetterSummary({ ...summary, origin: "AI", generationJobId: "a2345678-1234-1234-1234-123456789012" }, applicationId), true);
  assert.equal(isLetterSummary({ ...summary, origin: "AI", generationJobId: 1 }, applicationId), false);
  assert.equal(isLetterView({ ...view, origin: "GENERATED" }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, status: "FINAL" }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, applicationId: otherApplicationId }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, id: otherApplicationId }, applicationId, letterId), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "첫줄\r\n둘째줄" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u0000문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u007f문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u0085문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u009f문자" }), false);
  assert.equal(isLetterView({
    ...view,
    inputs: [{ ...input, file: { ...file, mediaType: "image/png", originalName: "q.png" } }],
  }, applicationId, letterId), false);
  assert.equal(isLetterSummary({ ...summary, answers: [answer] }, applicationId), false);
  assert.equal(isLetterSummary({ ...summary, posting: view.posting }, applicationId), false);
  assert.equal(answersMatchNormalized(view, [{ questionId, text: "다른 답" }]), false);
  assert.equal(letterDownloadPath("https://evil.example/file"), null);
});

test("accepts a large Korean answer within the 20000 character bound", () => {
  const text = "가".repeat(20000);
  const filled = { ...view, answers: [{ ...answer, text }] };
  assert.equal(isLetterView(filled, applicationId, letterId), true);
  assert.equal(isLetterAnswerView({ ...answer, text: "가".repeat(20001) }), false);
});

test("accepts confirmed letters and derived drafts, and rejects mixed lifecycle fields", () => {
  const confirmed = {
    ...view,
    status: "CONFIRMED",
    revision: 1,
    confirmedAt: "2026-12-21T03:00:00Z",
    answers: [{ ...answer, text: "확정 답변" }],
  };
  const derived = { ...view, parentLetterId: letterId.replace("3234", "8234") };
  assert.equal(isLetterView(confirmed, applicationId, letterId), true);
  assert.equal(isLetterSummary({
    ...summary, status: "CONFIRMED", revision: 1, confirmedAt: "2026-12-21T03:00:00Z",
  }, applicationId), true);
  assert.equal(isLetterView(derived, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, confirmedAt: "2026-12-21T03:00:00Z" }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...confirmed, confirmedAt: null }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...confirmed, revision: 0 }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...confirmed, answers: [{ ...answer, text: " \n\t" }] }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, parentLetterId: letterId }, applicationId, letterId), false);
  assert.equal(isLetterSummary({ ...summary, confirmedAt: undefined }, applicationId), false);
  assert.equal(letterAnswersAreBlank({ ...view, answers: [{ ...answer, text: "\u3000" }] }), true);
  assert.equal(confirmedLetterDetailPath(applicationId, letterId), `/applications/${applicationId}/letters/${letterId}`);
  assert.equal(confirmedLetterDetailPath(applicationId, "latest"), null);
});

test("accepts DRAFT and CONFIRMED fork or create replay views for the same application", () => {
  const parentLetterId = "82345678-1234-1234-1234-123456789012";
  const derivedId = "92345678-1234-1234-1234-123456789012";
  const derivedDraft = {
    ...view,
    id: derivedId,
    parentLetterId,
    answers: [{ ...answer, text: "복사된 답변" }],
  };
  const derivedConfirmed = {
    ...derivedDraft,
    status: "CONFIRMED",
    revision: 1,
    confirmedAt: "2026-12-21T03:00:00Z",
  };
  const createdConfirmed = {
    ...view,
    status: "CONFIRMED",
    revision: 1,
    confirmedAt: "2026-12-21T03:00:00Z",
    answers: [{ ...answer, text: "확정 답변" }],
  };
  assert.equal(isForkedLetterView(derivedDraft, applicationId, parentLetterId), true);
  assert.equal(isForkedLetterView(derivedConfirmed, applicationId, parentLetterId), true);
  assert.equal(isForkedLetterView({ ...derivedDraft, parentLetterId: letterId }, applicationId, parentLetterId), false);
  assert.equal(isForkedLetterView({ ...derivedDraft, applicationId: otherApplicationId }, applicationId, parentLetterId), false);
  assert.equal(isForkedLetterView({ ...derivedDraft, id: parentLetterId }, applicationId, parentLetterId), false);
  assert.equal(isForkedLetterView({ ...derivedConfirmed, id: parentLetterId, parentLetterId }, applicationId, parentLetterId), false);
  assert.equal(isCreatedManualLetterView(view, applicationId), true);
  assert.equal(isCreatedManualLetterView(createdConfirmed, applicationId), true);
  assert.equal(isCreatedManualLetterView({ ...view, origin: "AI" }, applicationId), false);
  assert.equal(isCreatedManualLetterView(derivedDraft, applicationId), false);
  assert.equal(isCreatedManualLetterView({ ...createdConfirmed, applicationId: otherApplicationId }, applicationId), false);
  const first = nextLetterForkAttempt(null, () => "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  const retry = nextLetterForkAttempt(first, () => "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
  assert.equal(retry.requestId, first.requestId);
});
