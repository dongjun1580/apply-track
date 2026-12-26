import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultPastedPostingSelection, hasSelectedApplicablePastedPostingField, hasUnappliedPastedPostingRaw,
  isPastedPostingFieldApplicable, isPastedPostingPreviewCurrent, mergePastedPostingSelection,
  pastedPostingApplyWouldOverwrite, shouldApplyPastedPostingPreview,
} from "../src/lib/pasted-posting-draft.ts";

const emptyCurrent = {
  companyName: "",
  postingTitle: "",
  jobDescription: "",
  qualifications: "",
  deadlineKind: "UNKNOWN",
  deadlineDate: "",
};

const filledCurrent = {
  companyName: "기존회사",
  postingTitle: "기존제목",
  jobDescription: "기존 업무",
  qualifications: "기존 자격",
  deadlineKind: "DATE_TIME",
  deadlineDate: "2027-01-15T18:00:00+09:00",
};

const fullCandidate = {
  text: "회사명: 새회사\n공고 제목: 새제목\n전체 본문",
  companyName: "새회사",
  postingTitle: "새제목",
  jobDescription: "회사명: 새회사\n공고 제목: 새제목\n전체 본문",
  qualifications: "학사 이상",
  deadline: { kind: "DATE", date: "2027-02-01" },
  warnings: [],
};

const missingCandidate = {
  text: "라벨 없는 본문",
  companyName: null,
  postingTitle: null,
  jobDescription: "라벨 없는 본문",
  qualifications: null,
  deadline: { kind: "UNKNOWN" },
  warnings: ["마감 정보를 직접 확인해 주세요."],
};

test("defaults opt-in only for empty existing fields with applicable candidates", () => {
  assert.deepEqual(defaultPastedPostingSelection(emptyCurrent, fullCandidate), {
    companyName: true,
    postingTitle: true,
    jobDescription: true,
    qualifications: true,
    deadline: true,
  });
  assert.deepEqual(defaultPastedPostingSelection(filledCurrent, fullCandidate), {
    companyName: false,
    postingTitle: false,
    jobDescription: false,
    qualifications: false,
    deadline: false,
  });
  assert.deepEqual(defaultPastedPostingSelection(emptyCurrent, missingCandidate), {
    companyName: false,
    postingTitle: false,
    jobDescription: true,
    qualifications: false,
    deadline: false,
  });
  assert.equal(isPastedPostingFieldApplicable(missingCandidate, "deadline"), false);
  assert.equal(isPastedPostingFieldApplicable({ ...fullCandidate, deadline: { kind: "OPEN" } }, "deadline"), true);
});

test("merges only selected applicable fields and keeps missing or UNKNOWN values", () => {
  const selectedAll = {
    companyName: true, postingTitle: true, jobDescription: true, qualifications: true, deadline: true,
  };
  assert.deepEqual(mergePastedPostingSelection(filledCurrent, fullCandidate, selectedAll), {
    companyName: "새회사",
    postingTitle: "새제목",
    jobDescription: fullCandidate.jobDescription,
    qualifications: "학사 이상",
    deadlineKind: "DATE",
    deadlineDate: "2027-02-01",
  });
  assert.deepEqual(mergePastedPostingSelection(filledCurrent, missingCandidate, selectedAll), {
    ...filledCurrent,
    jobDescription: "라벨 없는 본문",
  });
  assert.deepEqual(mergePastedPostingSelection(filledCurrent, fullCandidate, {
    companyName: false, postingTitle: true, jobDescription: false, qualifications: false, deadline: false,
  }), {
    ...filledCurrent,
    postingTitle: "새제목",
  });
  assert.deepEqual(mergePastedPostingSelection(emptyCurrent, { ...fullCandidate, deadline: { kind: "OPEN" } }, selectedAll), {
    companyName: "새회사",
    postingTitle: "새제목",
    jobDescription: fullCandidate.jobDescription,
    qualifications: "학사 이상",
    deadlineKind: "OPEN",
    deadlineDate: "",
  });
  assert.equal(hasSelectedApplicablePastedPostingField(missingCandidate, {
    companyName: true, postingTitle: true, jobDescription: false, qualifications: true, deadline: true,
  }), false);
});

test("asks before overwriting filled values and ignores unchanged or missing candidates", () => {
  const selectedAll = {
    companyName: true, postingTitle: true, jobDescription: true, qualifications: true, deadline: true,
  };
  assert.equal(pastedPostingApplyWouldOverwrite(filledCurrent, fullCandidate, selectedAll), true);
  assert.equal(pastedPostingApplyWouldOverwrite(emptyCurrent, fullCandidate, selectedAll), false);
  assert.equal(pastedPostingApplyWouldOverwrite(filledCurrent, missingCandidate, {
    companyName: true, postingTitle: true, jobDescription: false, qualifications: true, deadline: true,
  }), false);
  assert.equal(pastedPostingApplyWouldOverwrite({
    ...filledCurrent, companyName: "새회사",
  }, fullCandidate, {
    companyName: true, postingTitle: false, jobDescription: false, qualifications: false, deadline: false,
  }), false);
});

test("rejects stale preview after raw or generation change and requires original review", () => {
  assert.equal(isPastedPostingPreviewCurrent({
    previewRaw: "원문", currentRaw: "원문", previewGeneration: 2, currentGeneration: 2,
  }), true);
  assert.equal(isPastedPostingPreviewCurrent({
    previewRaw: "원문", currentRaw: "바뀐 원문", previewGeneration: 2, currentGeneration: 2,
  }), false);
  assert.equal(isPastedPostingPreviewCurrent({
    previewRaw: "원문", currentRaw: "원문", previewGeneration: 1, currentGeneration: 2,
  }), false);
  assert.equal(shouldApplyPastedPostingPreview({
    previewRaw: "원문", currentRaw: "원문", previewGeneration: 2, currentGeneration: 2,
    reviewedOriginal: true, hasPreview: true,
  }), true);
  assert.equal(shouldApplyPastedPostingPreview({
    previewRaw: "원문", currentRaw: "원문", previewGeneration: 2, currentGeneration: 2,
    reviewedOriginal: false, hasPreview: true,
  }), false);
  assert.equal(shouldApplyPastedPostingPreview({
    previewRaw: "원문", currentRaw: "다른 원문", previewGeneration: 2, currentGeneration: 2,
    reviewedOriginal: true, hasPreview: true,
  }), false);
  assert.equal(hasUnappliedPastedPostingRaw(""), false);
  assert.equal(hasUnappliedPastedPostingRaw("붙여넣은 본문"), true);
});
