import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { stripField } from "../src/lib/application-edit-request.ts";
import {
  isProgressEditRequest, isStageCreateRequest, isStageEditRequest, normalizeStageTitle,
  progressEditPayload, progressEditResponseMatches, sameStageCreateContent, stageCreatePayload,
  stageEditPayload, stageEditResponseMatches,
} from "../src/lib/application-progress-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const applicationId = "22345678-1234-1234-1234-123456789012";
const stageId = "32345678-1234-1234-1234-123456789012";

test("strips Java whitespace from stage titles and keeps NBSP, BOM, and NEL", () => {
  const preserved = "\u00A0서류\u2007전형\u202F\uFEFF\u0085";
  assert.equal(normalizeStageTitle(`\u0009\u001C ${preserved} \u001F\u3000`), preserved);
  assert.equal(normalizeStageTitle("\u00A0\u2007\u202F\uFEFF\u0085"), "\u00A0\u2007\u202F\uFEFF\u0085");
  assert.equal(normalizeStageTitle("\u001C\u001D\u001E\u001F"), null);
  assert.equal(normalizeStageTitle("   "), null);
  assert.equal(normalizeStageTitle("가".repeat(200)), "가".repeat(200));
  assert.equal(normalizeStageTitle("가".repeat(201)), null);
  assert.equal(stripField("  면접  "), "면접");
  assert.deepEqual(stageCreatePayload(requestId, { kind: "INTERVIEW", title: "  1차 면접  ", result: "UNKNOWN" }), {
    requestId, kind: "INTERVIEW", title: "1차 면접", result: "UNKNOWN",
  });
});

test("rejects unknown kind/result strings and unsafe revisions", () => {
  assert.equal(stageCreatePayload(requestId, { kind: "interview", title: "면접", result: "UNKNOWN" }), null);
  assert.equal(stageCreatePayload(requestId, { kind: "INTERVIEW", title: "면접", result: "passed" }), null);
  assert.equal(stageCreatePayload("not-a-uuid", { kind: "INTERVIEW", title: "면접", result: "UNKNOWN" }), null);
  assert.equal(stageEditPayload(-1, { kind: "TEST", title: "코딩", result: "PASSED" }), null);
  assert.equal(stageEditPayload(1.5, { kind: "TEST", title: "코딩", result: "PASSED" }), null);
  assert.equal(progressEditPayload(-1, "IN_PROGRESS"), null);
  assert.equal(progressEditPayload(0, "PASSED"), null);
  assert.equal(progressEditPayload(0, "final_passed"), null);
  assert.deepEqual(progressEditPayload(2, "IN_PROGRESS"), { revision: 2, overallStatus: "IN_PROGRESS" });
});

test("keeps overall and stage write payloads independent", () => {
  const stage = stageEditPayload(4, { kind: "DOCUMENT", title: "서류", result: "PASSED" });
  const overall = progressEditPayload(1, "IN_PROGRESS");
  assert.ok(stage);
  assert.ok(overall);
  assert.equal("overallStatus" in stage, false);
  assert.equal("kind" in overall, false);
  assert.equal("result" in overall, false);
  assert.equal(isStageEditRequest(stage), true);
  assert.equal(isProgressEditRequest(overall), true);
  assert.equal(isStageCreateRequest({
    requestId, kind: "DOCUMENT", title: "서류", result: "PASSED",
  }), true);
  assert.equal(isStageCreateRequest({
    requestId, kind: "DOCUMENT", title: " 서류 ", result: "PASSED",
  }), false);
});

test("matches a stage edit response and does not treat a create replay as the original input", () => {
  const request = stageEditPayload(3, { kind: "DOCUMENT", title: "서류 전형", result: "PASSED" });
  assert.ok(request);
  const view = {
    id: stageId,
    applicationId,
    kind: "DOCUMENT",
    title: "서류 전형",
    result: "PASSED",
    hiddenAt: null,
  };
  assert.equal(stageEditResponseMatches(request, view, applicationId, stageId), true);
  assert.equal(stageEditResponseMatches(request, { ...view, title: "수정된 서류" }, applicationId, stageId), false);
  assert.equal(stageEditResponseMatches(request, { ...view, hiddenAt: "2026-12-21T03:00:00Z" }, applicationId, stageId), false);
  const created = stageCreatePayload(requestId, { kind: "DOCUMENT", title: "서류 전형", result: "UNKNOWN" });
  assert.ok(created);
  assert.equal(sameStageCreateContent(created, { kind: "DOCUMENT", title: " 서류 전형 ", result: "UNKNOWN" }), true);
  assert.equal(sameStageCreateContent(created, { kind: "DOCUMENT", title: "다른 제목", result: "UNKNOWN" }), false);
  assert.equal(progressEditResponseMatches(
    { revision: 1, overallStatus: "FINAL_PASSED" },
    { applicationId, overallStatus: "FINAL_PASSED" },
    applicationId,
  ), true);
});

test("keeps a max-length Korean stage title within the 1MiB JSON budget", () => {
  const payload = stageCreatePayload(requestId, {
    kind: "OTHER",
    title: "가".repeat(200),
    result: "UNKNOWN",
  });
  assert.ok(payload);
  const body = JSON.stringify(payload);
  assert.ok(Buffer.byteLength(body) < 1048576);
});
