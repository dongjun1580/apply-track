import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmDiscardUnsavedProgress, createReplayNotice, isConfirmedStageCreateFailure,
  isExplicitOverallReopen, isOverallDraftDirty, isStageDraftDirty, mergeLoadedStagesPreservingDrafts,
  nextStageCreateAttempt, progressWritesAllowed,
  shouldApplyProgressFetch, shouldClearProgressOnLoad, stageCreateStateAfterProgressLoad,
} from "../src/lib/application-progress-draft.ts";
import { stageCreatePayload } from "../src/lib/application-progress-request.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const stageId = "22345678-1234-1234-1234-123456789012";
const requestId = "32345678-1234-1234-1234-123456789012";
const nextRequestId = "42345678-1234-1234-1234-123456789012";

const progress = {
  applicationId,
  submissionStatus: "SUBMITTED",
  overallStatus: "IN_PROGRESS",
  revision: 1,
  updatedAt: null,
};

const stage = {
  id: stageId,
  applicationId,
  kind: "DOCUMENT",
  title: "서류 전형",
  result: "UNKNOWN",
  position: 1,
  revision: 2,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("keeps the same create key until content changes or the command settles", () => {
  const draft = { kind: "INTERVIEW", title: " 1차 면접 ", result: "UNKNOWN" };
  const first = nextStageCreateAttempt(null, draft, () => requestId);
  assert.ok(first);
  assert.equal(first.requestId, requestId);
  assert.equal(first.title, "1차 면접");
  const retry = nextStageCreateAttempt(first, { ...draft, title: "1차 면접" }, () => nextRequestId);
  assert.equal(retry?.requestId, requestId);
  const changed = nextStageCreateAttempt(first, { ...draft, title: "2차 면접" }, () => nextRequestId);
  assert.equal(changed?.requestId, nextRequestId);
  assert.equal(isConfirmedStageCreateFailure(400, "INVALID_STAGE"), true);
  assert.equal(isConfirmedStageCreateFailure(409, "REQUEST_CONFLICT"), true);
  assert.equal(isConfirmedStageCreateFailure(409, "APPLICATION_NOT_SUBMITTED"), true);
  assert.equal(isConfirmedStageCreateFailure(502, "BACKEND_UNAVAILABLE"), false);
  assert.equal(isConfirmedStageCreateFailure(201, undefined), false);
});

test("accepts an edited or hidden create replay without treating it as resurrection", () => {
  const edited = { ...stage, title: "수정된 서류", result: "PASSED", revision: 4 };
  assert.equal(createReplayNotice(edited), "전형을 등록했습니다.");
  const hidden = { ...stage, hiddenAt: "2026-12-21T05:00:00Z", revision: 5 };
  assert.match(createReplayNotice(hidden), /이미 제거된 전형/);
  assert.equal(stageCreatePayload(requestId, { kind: "DOCUMENT", title: "서류 전형", result: "UNKNOWN" })?.title, "서류 전형");
});

test("keeps stage results and overall status independent and reopens only by explicit IN_PROGRESS", () => {
  assert.equal(progressWritesAllowed("PREPARING"), false);
  assert.equal(progressWritesAllowed("SUBMITTED"), true);
  assert.equal(isExplicitOverallReopen("FINAL_PASSED", "IN_PROGRESS"), true);
  assert.equal(isExplicitOverallReopen("IN_PROGRESS", "IN_PROGRESS"), false);
  assert.equal(isOverallDraftDirty("FINAL_PASSED", progress), true);
  assert.equal(isStageDraftDirty({ kind: "DOCUMENT", title: "서류 전형", result: "PASSED" }, stage), true);
  assert.equal(isStageDraftDirty({ kind: "DOCUMENT", title: " 서류 전형 ", result: "UNKNOWN" }, stage), false);
});

test("keeps an unresolved create command with its draft across same-app reloads", () => {
  const draft = { kind: "INTERVIEW", title: "1차 면접", result: "UNKNOWN" };
  const attempt = nextStageCreateAttempt(null, draft, () => requestId);
  assert.ok(attempt);
  const kept = stageCreateStateAfterProgressLoad({
    applicationChanged: false,
    preserveOtherDrafts: false,
    attempt,
    draft,
    retry: true,
  });
  assert.equal(kept.attempt?.requestId, requestId);
  assert.equal(kept.draft.title, "1차 면접");
  assert.equal(kept.retry, true);
  const reset = stageCreateStateAfterProgressLoad({
    applicationChanged: true,
    preserveOtherDrafts: false,
    attempt,
    draft,
    retry: true,
  });
  assert.equal(reset.attempt, null);
  assert.equal(reset.draft.title, "");
  assert.equal(reset.retry, false);
  const discarded = stageCreateStateAfterProgressLoad({
    applicationChanged: false,
    preserveOtherDrafts: false,
    attempt: null,
    draft,
    retry: false,
  });
  assert.equal(discarded.attempt, null);
  assert.equal(discarded.draft.title, "");
  const preservedUnsent = stageCreateStateAfterProgressLoad({
    applicationChanged: false,
    preserveOtherDrafts: true,
    attempt: null,
    draft,
    retry: false,
  });
  assert.equal(preservedUnsent.draft.title, "1차 면접");
  const changed = nextStageCreateAttempt(attempt, { ...draft, title: "2차 면접" }, () => nextRequestId);
  assert.equal(changed?.requestId, nextRequestId);
});

test("does not apply a late or dirty fetch and asks before discarding unsaved input", () => {
  assert.equal(shouldApplyProgressFetch({
    dirty: true, explicitReload: false, generation: 2, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplyProgressFetch({
    dirty: true, explicitReload: false, mutationRefresh: true, generation: 2, currentGeneration: 2, aborted: false,
  }), true);
  assert.equal(shouldApplyProgressFetch({
    dirty: false, explicitReload: false, generation: 1, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplyProgressFetch({
    dirty: true, explicitReload: true, generation: 2, currentGeneration: 2, aborted: false,
  }), true);
  assert.equal(confirmDiscardUnsavedProgress(true, () => false), false);
  assert.equal(confirmDiscardUnsavedProgress(false, () => false), true);
  assert.equal(shouldClearProgressOnLoad(true, false), false);
  assert.equal(shouldClearProgressOnLoad(true, true), true);
  const otherId = "52345678-1234-1234-1234-123456789012";
  const other = { ...stage, id: otherId, title: "면접 전형", position: 2, revision: 1 };
  const merged = mergeLoadedStagesPreservingDrafts(
    [{ ...stage, title: "서버 제목", revision: 3 }, other],
    {
      [stageId]: { kind: "DOCUMENT", title: "작성 중", result: "UNKNOWN" },
      [otherId]: { kind: "DOCUMENT", title: "면접 전형", result: "UNKNOWN" },
    },
    { [stageId]: 2, [otherId]: 1 },
    [stage, other],
  );
  assert.equal(merged.drafts[stageId].title, "작성 중");
  assert.equal(merged.revisions[stageId], 2);
  assert.equal(merged.drafts[otherId].title, "면접 전형");
  assert.equal(merged.revisions[otherId], 1);
});
