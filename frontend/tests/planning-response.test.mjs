import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isActiveScheduleView, isActiveTaskView, isCreatedScheduleReplay, isCreatedTaskReplay,
  isPlanningDateTime, isSchedulePage, isScheduleView, isTaskPage, isTaskView, isUpcomingResult,
} from "../src/lib/planning-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const scheduleId = "32345678-1234-1234-1234-123456789012";
const otherScheduleId = "42345678-1234-1234-1234-123456789012";
const taskId = "52345678-1234-1234-1234-123456789012";
const stageId = "62345678-1234-1234-1234-123456789012";

const schedule = {
  id: scheduleId,
  applicationId,
  stageId: null,
  stageTitle: null,
  stageHidden: false,
  title: "1차 면접",
  startsAt: "2026-12-21T18:00:30.123456+09:00",
  timeZone: "Asia/Seoul",
  location: "",
  joinUrl: "",
  materials: "",
  notes: "",
  status: "PLANNED",
  completedAt: null,
  revision: 0,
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
  revision: 0,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("accepts boundary planning timestamps and rejects missing offset or out-of-range UTC years", () => {
  assert.equal(isPlanningDateTime("0001-01-01T00:00:00Z"), true);
  assert.equal(isPlanningDateTime("9999-12-31T23:59:59.123456Z"), true);
  assert.equal(isPlanningDateTime("0001-01-01T00:00:00+09:00"), false);
  assert.equal(isPlanningDateTime("2026-12-21T18:00:00"), false);
  assert.equal(isPlanningDateTime("2026-02-30T18:00:00+09:00"), false);
});

test("requires nullable schedule keys, safe integers, and status/completedAt consistency", () => {
  assert.equal(isScheduleView(schedule, applicationId, scheduleId), true);
  assert.equal(isScheduleView({ ...schedule, stageId, stageTitle: "면접", stageHidden: true }, applicationId), true);
  assert.equal(isScheduleView({ ...schedule, stageTitle: "면접" }, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, stageId, stageTitle: null, stageHidden: false }, applicationId), false);
  const missingStageId = { ...schedule };
  delete missingStageId.stageId;
  assert.equal(isScheduleView(missingStageId, applicationId), false);
  const missingCompletedAt = { ...schedule };
  delete missingCompletedAt.completedAt;
  assert.equal(isScheduleView(missingCompletedAt, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, status: "COMPLETED", completedAt: null }, applicationId), false);
  assert.equal(isScheduleView({
    ...schedule, status: "COMPLETED", completedAt: "2026-12-21T19:00:00+09:00",
  }, applicationId), true);
  assert.equal(isScheduleView({ ...schedule, status: "CANCELLED", completedAt: "2026-12-21T19:00:00+09:00" }, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, revision: 1.5 }, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, timeZone: "UTC" }, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, title: " 1차 면접 " }, applicationId), false);
  assert.equal(isScheduleView({ ...schedule, applicationId: otherApplicationId }, applicationId), false);
  const editedReplay = { ...schedule, title: "수정된 면접", status: "COMPLETED", completedAt: "2026-12-21T19:00:00+09:00", revision: 2 };
  assert.equal(isCreatedScheduleReplay(editedReplay, applicationId), true);
  const hiddenReplay = { ...schedule, hiddenAt: "2026-12-21T05:00:00Z", revision: 3 };
  assert.equal(isCreatedScheduleReplay(hiddenReplay, applicationId), true);
  assert.equal(isActiveScheduleView(hiddenReplay, applicationId), false);
});

test("requires nullable task keys and OPEN/COMPLETED consistency", () => {
  assert.equal(isTaskView(task, applicationId, taskId), true);
  const missingLink = { ...task };
  delete missingLink.linkUrl;
  assert.equal(isTaskView({ ...task, linkUrl: "" }, applicationId), true);
  assert.equal(isTaskView(missingLink, applicationId), false);
  assert.equal(isTaskView({ ...task, status: "COMPLETED", completedAt: null }, applicationId), false);
  assert.equal(isTaskView({ ...task, status: "COMPLETED", completedAt: "2026-12-21T04:00:00Z" }, applicationId), true);
  assert.equal(isTaskView({ ...task, status: "OPEN", completedAt: "2026-12-21T04:00:00Z" }, applicationId), false);
  assert.equal(isTaskView({ ...task, status: "DONE" }, applicationId), false);
  const hiddenReplay = { ...task, hiddenAt: "2026-12-21T05:00:00Z", revision: 2 };
  assert.equal(isCreatedTaskReplay(hiddenReplay, applicationId), true);
  assert.equal(isActiveTaskView(hiddenReplay, applicationId), false);
});

test("accepts active pages and upcoming results without treating failures as empty lists", () => {
  const page = {
    items: [schedule, { ...schedule, id: otherScheduleId, title: "2차 면접" }],
    page: 0,
    size: 20,
    totalElements: 2,
    totalPages: 1,
  };
  assert.equal(isSchedulePage(page, applicationId), true);
  assert.equal(isSchedulePage({ ...page, items: [{ ...schedule, hiddenAt: "2026-12-21T04:00:00Z" }] }, applicationId), false);
  assert.equal(isSchedulePage({ ...page, items: [schedule, { ...schedule }] }, applicationId), false);
  assert.equal(isTaskPage({ items: [task], page: 0, size: 20, totalElements: 1, totalPages: 1 }, applicationId), true);
  const upcoming = {
    asOf: "2026-12-21T09:00:00Z",
    items: [{ ...schedule, companyName: "예시회사", jobTitle: "백엔드" }],
  };
  assert.equal(isUpcomingResult(upcoming, 5), true);
  assert.equal(isUpcomingResult({ ...upcoming, items: [{ ...schedule, startsAt: "2026-12-21T08:00:00Z", companyName: "예시회사", jobTitle: "백엔드" }] }, 5), false);
  assert.equal(isUpcomingResult({ ...upcoming, items: [{ ...schedule, status: "COMPLETED", completedAt: "2026-12-21T10:00:00Z", companyName: "예시회사", jobTitle: "백엔드" }] }, 5), false);
  assert.equal(isUpcomingResult({ asOf: upcoming.asOf }, 5), false);
  assert.equal(isUpcomingResult({ ...upcoming, items: [upcoming.items[0], upcoming.items[0], upcoming.items[0], upcoming.items[0], upcoming.items[0], upcoming.items[0]] }, 5), false);
});
