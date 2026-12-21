import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmDiscardUnsavedPlanning, createScheduleReplayNotice, createTaskReplayNotice,
  invalidateInflightItemGenerations, isConfirmedScheduleCreateFailure, isConfirmedTaskCreateFailure,
  isScheduleDraftDirty, mergeLoadedSchedulesPreservingDrafts, mergeLoadedTasksPreservingDrafts,
  nextScheduleCreateAttempt, nextTaskCreateAttempt, parentPlanningStateMatches,
  scheduleCreateStateAfterLoad, scheduleListStateAfterLoad, scheduleWritesAllowed,
  shouldApplyPlanningFetch, shouldLoadNextStagePage, stageOptionsForSchedule,
  taskCreateStateAfterLoad, taskListStateAfterLoad, taskWritesAllowed,
} from "../src/lib/planning-draft.ts";
import { draftFromSchedule, draftFromTask } from "../src/lib/planning-draft.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const scheduleId = "22345678-1234-1234-1234-123456789012";
const otherScheduleId = "32345678-1234-1234-1234-123456789012";
const taskId = "42345678-1234-1234-1234-123456789012";
const requestId = "52345678-1234-1234-1234-123456789012";
const nextRequestId = "62345678-1234-1234-1234-123456789012";
const stageId = "72345678-1234-1234-1234-123456789012";
const hiddenStageId = "82345678-1234-1234-1234-123456789012";

const schedule = {
  id: scheduleId,
  applicationId,
  stageId,
  stageTitle: "면접",
  stageHidden: false,
  title: "1차 면접",
  startsAt: "2026-12-21T09:00:30.123456Z",
  timeZone: "Asia/Seoul",
  location: "",
  joinUrl: "",
  materials: "",
  notes: "",
  status: "PLANNED",
  completedAt: null,
  revision: 2,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

const task = {
  id: taskId,
  applicationId,
  title: "결과 확인",
  linkUrl: "",
  notes: "",
  status: "OPEN",
  completedAt: null,
  revision: 1,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

const createDraft = {
  stageId: "",
  title: "1차 면접",
  startsAtKst: "2026-12-21T18:00",
  location: "",
  joinUrl: "",
  materials: "",
  notes: "",
  status: "PLANNED",
};

test("keeps the same create key until content changes or the command settles", () => {
  const first = nextScheduleCreateAttempt(null, createDraft, () => requestId);
  assert.ok(first);
  assert.equal(first.requestId, requestId);
  const retry = nextScheduleCreateAttempt(first, { ...createDraft, title: " 1차 면접 " }, () => nextRequestId);
  assert.equal(retry?.requestId, requestId);
  const changed = nextScheduleCreateAttempt(first, { ...createDraft, title: "2차 면접" }, () => nextRequestId);
  assert.equal(changed?.requestId, nextRequestId);
  const taskFirst = nextTaskCreateAttempt(null, { title: "결과 확인", linkUrl: "", notes: "", status: "OPEN" }, () => requestId);
  assert.equal(taskFirst?.requestId, requestId);
  const taskRetry = nextTaskCreateAttempt(taskFirst, { title: "결과 확인", linkUrl: "", notes: "", status: "OPEN" }, () => nextRequestId);
  assert.equal(taskRetry?.requestId, requestId);
  assert.equal(isConfirmedScheduleCreateFailure(400, "INVALID_SCHEDULE"), true);
  assert.equal(isConfirmedScheduleCreateFailure(409, "REQUEST_CONFLICT"), true);
  assert.equal(isConfirmedScheduleCreateFailure(409, "APPLICATION_NOT_SUBMITTED"), true);
  assert.equal(isConfirmedScheduleCreateFailure(409, "REVISION_CONFLICT"), false);
  assert.equal(isConfirmedScheduleCreateFailure(502, "BACKEND_UNAVAILABLE"), false);
  assert.equal(isConfirmedTaskCreateFailure(409, "APPLICATION_NOT_SUBMITTED"), false);
  assert.equal(isConfirmedTaskCreateFailure(404, "TASK_NOT_FOUND"), true);
});

test("accepts an edited or hidden create replay without comparing it to the original payload", () => {
  const edited = { ...schedule, title: "수정된 면접", status: "COMPLETED", completedAt: "2026-12-21T10:00:00Z", revision: 4 };
  assert.equal(createScheduleReplayNotice(edited), "일정을 등록했습니다.");
  const hidden = { ...schedule, hiddenAt: "2026-12-21T05:00:00Z", revision: 5 };
  assert.equal(createScheduleReplayNotice(hidden), "이미 목록에서 제거된 일정입니다.");
  assert.equal(createTaskReplayNotice({ ...task, hiddenAt: "2026-12-21T05:00:00Z" }), "이미 목록에서 제거된 할 일입니다.");
});

test("keeps schedule writes submitted-only and task writes independent of overall results", () => {
  assert.equal(scheduleWritesAllowed("PREPARING"), false);
  assert.equal(scheduleWritesAllowed("SUBMITTED"), true);
  assert.equal(taskWritesAllowed("PREPARING"), true);
  assert.equal(taskWritesAllowed("SUBMITTED"), true);
  assert.equal(parentPlanningStateMatches(
    { id: applicationId, submissionStatus: "PREPARING" },
    { applicationId, submissionStatus: "PREPARING" },
    applicationId,
  ), true);
  assert.equal(parentPlanningStateMatches(
    { id: applicationId, submissionStatus: "PREPARING" },
    { applicationId, submissionStatus: "SUBMITTED" },
    applicationId,
  ), false);
  const draft = draftFromSchedule(schedule);
  assert.equal(isScheduleDraftDirty({ ...draft, title: "제목만 수정" }, schedule), true);
  assert.equal(isScheduleDraftDirty(draft, schedule), false);
  assert.equal(draftFromTask(task).status, "OPEN");
});

test("keeps an unresolved create command across same-app reloads and page changes", () => {
  const attempt = nextScheduleCreateAttempt(null, createDraft, () => requestId);
  assert.ok(attempt);
  const kept = scheduleCreateStateAfterLoad({
    applicationChanged: false,
    discardDrafts: false,
    attempt,
    draft: createDraft,
    retry: true,
  });
  assert.equal(kept.attempt?.requestId, requestId);
  assert.equal(kept.draft.title, "1차 면접");
  assert.equal(kept.retry, true);
  const afterAbortReload = scheduleCreateStateAfterLoad({
    applicationChanged: false,
    discardDrafts: true,
    attempt,
    draft: createDraft,
    retry: true,
  });
  assert.equal(afterAbortReload.attempt?.requestId, requestId);
  assert.equal(afterAbortReload.draft.startsAtKst, "2026-12-21T18:00");
  const paged = scheduleCreateStateAfterLoad({
    applicationChanged: false,
    discardDrafts: false,
    attempt: null,
    draft: createDraft,
    retry: false,
  });
  assert.equal(paged.draft.title, "1차 면접");
  const discarded = scheduleCreateStateAfterLoad({
    applicationChanged: false,
    discardDrafts: true,
    attempt: null,
    draft: createDraft,
    retry: false,
  });
  assert.equal(discarded.draft.title, "");
  const reset = scheduleCreateStateAfterLoad({
    applicationChanged: true,
    discardDrafts: false,
    attempt,
    draft: createDraft,
    retry: true,
  });
  assert.equal(reset.attempt, null);
  const taskKept = taskCreateStateAfterLoad({
    applicationChanged: false,
    discardDrafts: true,
    attempt: nextTaskCreateAttempt(null, { title: "결과 확인", linkUrl: "", notes: "", status: "OPEN" }, () => requestId),
    draft: { title: "결과 확인", linkUrl: "", notes: "", status: "OPEN" },
    retry: true,
  });
  assert.equal(taskKept.retry, true);
  assert.equal(taskKept.attempt?.requestId, requestId);
});

test("does not apply a late fetch, preserves other drafts, and asks before discard", () => {
  assert.equal(shouldApplyPlanningFetch({
    generation: 2, currentGeneration: 2, aborted: false,
  }), true);
  assert.equal(shouldApplyPlanningFetch({
    generation: 2, currentGeneration: 2, aborted: true,
  }), false);
  assert.equal(shouldApplyPlanningFetch({
    generation: 1, currentGeneration: 2, aborted: false,
  }), false);
  assert.deepEqual(invalidateInflightItemGenerations({ [scheduleId]: 3, [otherScheduleId]: 1 }, [scheduleId]), {
    [scheduleId]: 4,
    [otherScheduleId]: 1,
  });
  assert.equal(confirmDiscardUnsavedPlanning(true, () => false), false);
  assert.equal(confirmDiscardUnsavedPlanning(false, () => false), true);
  const other = { ...schedule, id: otherScheduleId, title: "2차 면접", revision: 1 };
  const merged = mergeLoadedSchedulesPreservingDrafts(
    [{ ...schedule, title: "서버 제목", revision: 3 }, other],
    {
      [scheduleId]: { ...draftFromSchedule(schedule), title: "작성 중" },
      [otherScheduleId]: draftFromSchedule(other),
    },
    { [scheduleId]: 2, [otherScheduleId]: 1 },
    [schedule, other],
  );
  assert.equal(merged.drafts[scheduleId].title, "작성 중");
  assert.equal(merged.revisions[scheduleId], 2);
  assert.equal(merged.drafts[otherScheduleId].title, "2차 면접");
  const mergedTasks = mergeLoadedTasksPreservingDrafts(
    [{ ...task, title: "서버 할 일", revision: 4 }],
    { [taskId]: { ...draftFromTask(task), title: "작성 중 할 일" } },
    { [taskId]: 1 },
    [task],
  );
  assert.equal(mergedTasks.drafts[taskId].title, "작성 중 할 일");
  assert.equal(mergedTasks.revisions[taskId], 1);
  const failedReload = scheduleListStateAfterLoad({
    failed: true,
    explicitReload: true,
    previousItems: [schedule],
    previousDrafts: { [scheduleId]: { ...draftFromSchedule(schedule), title: "작성 중" } },
    previousRevisions: { [scheduleId]: 2 },
    loadedItems: [],
  });
  assert.equal(failedReload.drafts[scheduleId].title, "작성 중");
  assert.equal(failedReload.revisions[scheduleId], 2);
  const mutationRefresh = scheduleListStateAfterLoad({
    failed: false,
    explicitReload: false,
    previousItems: [schedule, other],
    previousDrafts: {
      [scheduleId]: { ...draftFromSchedule(schedule), title: "작성 중" },
      [otherScheduleId]: draftFromSchedule(other),
    },
    previousRevisions: { [scheduleId]: 2, [otherScheduleId]: 1 },
    loadedItems: [{ ...schedule, title: "서버 제목", revision: 3 }, other],
  });
  assert.equal(mutationRefresh.drafts[scheduleId].title, "작성 중");
  assert.equal(mutationRefresh.revisions[scheduleId], 2);
  const discardedReload = scheduleListStateAfterLoad({
    failed: false,
    explicitReload: true,
    previousItems: [schedule],
    previousDrafts: { [scheduleId]: { ...draftFromSchedule(schedule), title: "작성 중" } },
    previousRevisions: { [scheduleId]: 2 },
    loadedItems: [{ ...schedule, title: "서버 제목", revision: 3 }],
  });
  assert.equal(discardedReload.drafts[scheduleId].title, "서버 제목");
  assert.equal(discardedReload.revisions[scheduleId], 3);
  const failedTasks = taskListStateAfterLoad({
    failed: true,
    explicitReload: true,
    previousItems: [task],
    previousDrafts: { [taskId]: { ...draftFromTask(task), title: "작성 중 할 일" } },
    previousRevisions: { [taskId]: 1 },
    loadedItems: [],
  });
  assert.equal(failedTasks.drafts[taskId].title, "작성 중 할 일");
  assert.equal(failedTasks.revisions[taskId], 1);
});

test("loads every stage page and keeps a hidden linked stage as a maintainable option", () => {
  assert.equal(shouldLoadNextStagePage(0, 1), false);
  assert.equal(shouldLoadNextStagePage(0, 2), true);
  assert.equal(shouldLoadNextStagePage(1, 3), true);
  const stages = [{
    id: stageId,
    applicationId,
    kind: "INTERVIEW",
    title: "면접",
    result: "UNKNOWN",
    position: 1,
    revision: 0,
    hiddenAt: null,
    createdAt: "2026-12-21T02:00:00Z",
    updatedAt: "2026-12-21T02:00:00Z",
  }];
  const options = stageOptionsForSchedule(stages, {
    stageId: hiddenStageId, stageTitle: "숨긴 서류", stageHidden: true,
  });
  assert.equal(options[0].id, hiddenStageId);
  assert.equal(options[0].hidden, true);
  assert.equal(options[1].id, stageId);
});
