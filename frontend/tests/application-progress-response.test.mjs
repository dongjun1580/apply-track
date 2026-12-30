import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isActiveStageView, isCreatedStageReplay, isHiddenStageReplay, isNormalizedStageTitle,
  isProgressView, isStagePage, isStageView,
} from "../src/lib/application-progress-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const stageId = "32345678-1234-1234-1234-123456789012";
const otherStageId = "42345678-1234-1234-1234-123456789012";

const progress = {
  applicationId,
  companyName: "예시기업", postingTitle: "플랫폼 개발",
  submissionStatus: "SUBMITTED",
  overallStatus: "IN_PROGRESS",
  revision: 0,
  updatedAt: null,
};

const stage = {
  id: stageId,
  applicationId,
  kind: "DOCUMENT",
  title: "서류 전형",
  result: "PASSED",
  position: 1,
  revision: 0,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("requires readable company and posting labels for the current application", () => {
  for (const key of ["companyName", "postingTitle"]) {
    for (const invalid of [undefined, null, "  ", 7]) {
      assert.equal(isProgressView({ ...progress, [key]: invalid }, applicationId), false);
    }
  }
  assert.equal(isProgressView(progress, otherApplicationId), false);
});

test("accepts a strict ProgressView and rejects extra overall guesses", () => {
  assert.equal(isProgressView(progress, applicationId), true);
  assert.equal(isProgressView({ ...progress, updatedAt: "2026-12-21T03:00:00+09:00" }, applicationId), true);
  assert.equal(isProgressView({ ...progress, submissionStatus: "PREPARING" }, applicationId), true);
  assert.equal(isProgressView({ ...progress, overallStatus: "PASSED" }, applicationId), false);
  assert.equal(isProgressView({ ...progress, overallStatus: "final_passed" }, applicationId), false);
  assert.equal(isProgressView({ ...progress, revision: -1 }, applicationId), false);
  assert.equal(isProgressView({ ...progress, revision: 1.5 }, applicationId), false);
  assert.equal(isProgressView({ ...progress, applicationId: otherApplicationId }, applicationId), false);
  assert.equal(isProgressView({ ...progress, updatedAt: "yesterday" }, applicationId), false);
  assert.equal(isProgressView({ applicationId, overallStatus: "IN_PROGRESS" }, applicationId), false);
});

test("accepts a strict StageView and a hidden create replay without requiring the original input", () => {
  assert.equal(isNormalizedStageTitle("서류 전형"), true);
  assert.equal(isNormalizedStageTitle(" 서류 전형 "), false);
  assert.equal(isStageView(stage, applicationId, stageId), true);
  assert.equal(isActiveStageView(stage, applicationId, stageId), true);
  assert.equal(isStageView({ ...stage, kind: "interview" }, applicationId), false);
  assert.equal(isStageView({ ...stage, result: "PASS" }, applicationId), false);
  assert.equal(isStageView({ ...stage, position: 0 }, applicationId), false);
  assert.equal(isStageView({ ...stage, title: "" }, applicationId), false);
  assert.equal(isStageView({ ...stage, applicationId: otherApplicationId }, applicationId), false);
  const editedReplay = { ...stage, title: "수정된 서류", result: "FAILED", revision: 2 };
  assert.equal(isCreatedStageReplay(editedReplay, applicationId), true);
  const hiddenReplay = { ...stage, hiddenAt: "2026-12-21T04:00:00Z", revision: 3 };
  assert.equal(isCreatedStageReplay(hiddenReplay, applicationId), true);
  assert.equal(isHiddenStageReplay(hiddenReplay), true);
  assert.equal(isActiveStageView(hiddenReplay, applicationId), false);
});

test("accepts an active stage page and rejects hidden items or duplicate ids", () => {
  const page = {
    items: [stage, { ...stage, id: otherStageId, position: 2, title: "면접" }],
    page: 0,
    size: 20,
    totalElements: 2,
    totalPages: 1,
  };
  assert.equal(isStagePage(page, applicationId), true);
  assert.equal(isStagePage({ ...page, items: [{ ...stage, hiddenAt: "2026-12-21T04:00:00Z" }] }, applicationId), false);
  assert.equal(isStagePage({ ...page, items: [stage, { ...stage, position: 2 }] }, applicationId), false);
  assert.equal(isStagePage({ ...page, size: 0 }, applicationId), false);
  assert.equal(isStagePage({ ...page, items: [{ ...stage, applicationId: otherApplicationId }] }, applicationId), false);
});
