import { test } from "node:test";
import assert from "node:assert/strict";
import {
  composeReviewedTransmissionDraft, extractionPreviewApiPath, isReviewedTransmissionTextReady,
  joinExtractionPreviewPages, retryReviewedTransmissionSeed, reviewedTransmissionContainsFileMetadata,
  reviewedTransmissionPrivacyHints, suggestReviewedTransmissionMasks, reviewedTransmissionSeedKey,
} from "../src/lib/letter-generation-transmission.ts";

const extractionId = "12345678-1234-1234-1234-123456789012";
const documentVersionId = "22345678-1234-1234-1234-123456789012";

function seedContext() {
  return {
    applicationId: "application",
    resume: { id: "resume", documentVersionId: "resume-version", revision: 1 },
    coverLetter: { id: "cover", documentVersionId: "cover-version", revision: 2 },
    posting: { companyName: "company", postingTitle: "developer", jobDescription: null, qualifications: "Java" },
    questions: [
      { id: "second", position: 2, prompt: "experience", limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED" },
      { id: "first", position: 1, prompt: "motivation", limitValue: null, limitUnit: "UNKNOWN", spacePolicy: "UNKNOWN" },
    ],
  };
}

test("same reloaded source context preserves the transmission seed independent of object and question order", () => {
  const original = seedContext();
  const reloaded = globalThis.structuredClone(original);
  reloaded.questions.reverse();
  reloaded.resume = { revision: 1, documentVersionId: "resume-version", id: "resume" };
  assert.equal(reviewedTransmissionSeedKey(original), reviewedTransmissionSeedKey(reloaded));
  assert.deepEqual(original.questions.map(question => question.position), [2, 1]);
});

test("changed source identity revision posting or question invalidates the transmission seed", () => {
  const original = seedContext();
  const changes = [
    value => { value.applicationId = "other"; },
    ...["resume", "coverLetter"].flatMap(role => [
      value => { value[role].id += "-new"; },
      value => { value[role].documentVersionId += "-new"; },
      value => { value[role].revision += 1; },
    ]),
    ...["companyName", "postingTitle", "jobDescription", "qualifications"].map(field =>
      value => { value.posting[field] = "changed"; }),
    ...["id", "position", "prompt", "limitValue", "limitUnit", "spacePolicy"].map(field =>
      value => { value.questions[0][field] = { position: 3, limitValue: 600, limitUnit: "BYTES", spacePolicy: "EXCLUDED" }[field] ?? "changed"; }),
  ];
  for (const change of changes) {
    const changed = globalThis.structuredClone(original);
    change(changed);
    assert.notEqual(reviewedTransmissionSeedKey(original), reviewedTransmissionSeedKey(changed));
  }
});

function previewPage(page, items, totalPages, totalElements, size = 50) {
  return {
    extractionId,
    documentVersionId,
    completeness: "UNVERIFIED",
    warnings: ["LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED"],
    items,
    page,
    size,
    totalElements,
    totalPages,
  };
}

test("composes editable transmission text without file metadata", () => {
  const text = composeReviewedTransmissionDraft({
    resumeText: "이력서 본문 user@example.com",
    coverLetterText: "자기소개서 본문",
    companyName: "테스트회사",
    postingTitle: "백엔드",
    jobDescription: "서버 개발",
    qualifications: "Java",
    questions: [{
      position: 1, prompt: "지원 동기", limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED",
    }],
  });
  assert.equal(text.includes("[이력서]"), true);
  assert.equal(text.includes("[자기소개서]"), true);
  assert.equal(text.includes("[회사]"), true);
  assert.equal(text.includes("[공고 본문]"), true);
  assert.equal(text.includes("[자격 요건]"), true);
  assert.equal(text.includes("1. 지원 동기"), true);
  assert.equal(reviewedTransmissionContainsFileMetadata(text, ["resume.pdf", "cover.pdf", extractionId]), false);
  assert.equal(text.includes("resume.pdf"), false);
});

test("suggests email phone and rrn masks without claiming automatic de-identification", () => {
  const suggestion = suggestReviewedTransmissionMasks(
    "연락 user@example.com / 010-1234-5678 / 900101-1234567 그리고 이름 홍길동",
  );
  assert.equal(suggestion.emailCount, 1);
  assert.equal(suggestion.phoneCount, 1);
  assert.equal(suggestion.rrnCount, 1);
  assert.equal(suggestion.text.includes("user@example.com"), false);
  assert.equal(suggestion.text.includes("010-1234-5678"), false);
  assert.equal(suggestion.text.includes("900101-1234567"), false);
  assert.equal(suggestion.text.includes("홍길동"), true);
  const hints = reviewedTransmissionPrivacyHints("키 AIzaSyA-abcdefghijklmnopqrstuvwxyz123456");
  assert.equal(hints.secret, true);
  assert.equal(reviewedTransmissionPrivacyHints(suggestion.text).email, false);
});

test("joins every preview page and rejects incomplete or mismatched extracts", () => {
  const first = previewPage(0, [{ position: 1, text: "앞부분" }, { position: 2, text: "가운데" }], 2, 3);
  const second = previewPage(1, [{ position: 3, text: "끝부분" }], 2, 3);
  assert.equal(joinExtractionPreviewPages([first, second], {
    extractionId, documentVersionId, charCount: 9,
  }), "앞부분가운데끝부분");
  assert.equal(joinExtractionPreviewPages([first], {
    extractionId, documentVersionId, charCount: 9,
  }), null);
  assert.equal(joinExtractionPreviewPages([first, second], {
    extractionId, documentVersionId, charCount: 8,
  }), null);
  assert.equal(extractionPreviewApiPath(extractionId, 1), `/api/extractions/${extractionId}/preview?page=1&size=50`);
});

test("retry seed uses stored text only and never invents original extracts", () => {
  assert.equal(retryReviewedTransmissionSeed("저장된 검토 글"), "저장된 검토 글");
  assert.equal(retryReviewedTransmissionSeed(null), "");
  assert.equal(retryReviewedTransmissionSeed(undefined), "");
  assert.equal(isReviewedTransmissionTextReady("직접 작성한 글", 60000), true);
  assert.equal(isReviewedTransmissionTextReady("   ", 60000), false);
  assert.equal(isReviewedTransmissionTextReady("a".repeat(60001), 60000), false);
});
