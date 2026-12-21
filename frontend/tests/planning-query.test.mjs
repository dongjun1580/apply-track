import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import { isAsciiLongRevision } from "../src/lib/application-trash-query.ts";
import {
  PLANNING_LIST_DEFAULTS, PLANNING_UI_DEFAULTS, UPCOMING_DEFAULTS,
  apiScheduleDeletePath, apiScheduleListPath, apiTaskDeletePath, apiTaskListPath, apiUpcomingPath,
  isCanonicalScheduleListPath, isCanonicalTaskListPath, isCanonicalUpcomingPath,
  parsePlanningListQuery, parsePlanningRevisionQuery, parseUiPlanningSearchParams, parseUpcomingQuery,
  planningHref, withSchedulePage, withTaskPage,
} from "../src/lib/planning-query.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const scheduleId = "22345678-1234-1234-1234-123456789012";
const taskId = "32345678-1234-1234-1234-123456789012";

function parseList(search) {
  return parsePlanningListQuery(new URLSearchParams(search), PLANNING_LIST_DEFAULTS);
}

test("defaults omitted planning queries and keeps independent UI pages", () => {
  assert.deepEqual(parseList(""), { ok: true, query: PLANNING_LIST_DEFAULTS });
  assert.deepEqual(parseUiPlanningSearchParams({}), { ok: true, query: PLANNING_UI_DEFAULTS });
  assert.deepEqual(parseUpcomingQuery(new URLSearchParams(""), UPCOMING_DEFAULTS), {
    ok: true, query: UPCOMING_DEFAULTS,
  });
  assert.equal(apiScheduleListPath(applicationId, PLANNING_LIST_DEFAULTS), `/api/applications/${applicationId}/schedules?page=0&size=20`);
  assert.equal(apiTaskListPath(applicationId, PLANNING_LIST_DEFAULTS), `/api/applications/${applicationId}/tasks?page=0&size=20`);
  assert.equal(apiUpcomingPath(UPCOMING_DEFAULTS), "/api/schedules/upcoming?size=5");
  assert.equal(planningHref(applicationId, PLANNING_UI_DEFAULTS), `/applications/${applicationId}/planning`);
  assert.equal(
    planningHref(applicationId, withSchedulePage(PLANNING_UI_DEFAULTS, 2)),
    `/applications/${applicationId}/planning?schedulePage=2`,
  );
  assert.equal(
    planningHref(applicationId, withTaskPage(withSchedulePage(PLANNING_UI_DEFAULTS, 2), 3)),
    `/applications/${applicationId}/planning?schedulePage=2&taskPage=3`,
  );
});

test("rejects duplicate, empty, unknown, and non-ascii planning query values", () => {
  for (const search of [
    "page=",
    "size=",
    "page=0&page=1",
    "size=20&size=10",
    "page=0&ownerId=1",
    "page=-1",
    "page=1.5",
    "size=0",
    "size=101",
    "page=01a",
    "page= 1",
    "page=2147483648",
  ]) {
    assert.equal(parseList(search).ok, false, search);
  }
  assert.equal(parseUiPlanningSearchParams({ schedulePage: ["0", "1"] }).ok, false);
  assert.equal(parseUiPlanningSearchParams({ schedulePage: "0", page: "1" }).ok, false);
  assert.equal(parseUiPlanningSearchParams({ taskPage: "2147483647" }).ok, true);
  assert.equal(parseUpcomingQuery(new URLSearchParams("size=1")).ok, true);
  assert.equal(parseUpcomingQuery(new URLSearchParams("size=20")).ok, true);
  assert.equal(parseUpcomingQuery(new URLSearchParams("size=0")).ok, false);
  assert.equal(parseUpcomingQuery(new URLSearchParams("size=21")).ok, false);
  assert.equal(parseUpcomingQuery(new URLSearchParams("size=5&size=5")).ok, false);
  assert.equal(parseUpcomingQuery(new URLSearchParams("page=0")).ok, false);
  assert.equal(isCanonicalScheduleListPath(`/api/applications/${applicationId}/schedules?page=0&size=20`), true);
  assert.equal(isCanonicalScheduleListPath(`/api/applications/${applicationId}/schedules?size=20&page=0`), false);
  assert.equal(isCanonicalTaskListPath(`/api/applications/${applicationId}/tasks?page=0&size=20`), true);
  assert.equal(isCanonicalUpcomingPath("/api/schedules/upcoming?size=5"), true);
  assert.equal(isCanonicalUpcomingPath("/api/schedules/upcoming"), false);
  assert.equal(isCanonicalUpcomingPath("/api/schedules/upcoming?size=5&size=5"), false);
});

test("accepts DELETE revision as an ASCII Long via the existing helper", () => {
  assert.equal(isAsciiLongRevision("0"), true);
  assert.equal(isAsciiLongRevision("9223372036854775807"), true);
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=3")), "3");
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=9223372036854775807")), "9223372036854775807");
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=9223372036854775808")), null);
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=3&revision=3")), null);
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=3&page=0")), null);
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("revision=-1")), null);
  assert.equal(parsePlanningRevisionQuery(new URLSearchParams("")), null);
  assert.equal(
    apiScheduleDeletePath(applicationId, scheduleId, "4"),
    `/api/applications/${applicationId}/schedules/${scheduleId}?revision=4`,
  );
  assert.equal(
    apiTaskDeletePath(applicationId, taskId, "4"),
    `/api/applications/${applicationId}/tasks/${taskId}?revision=4`,
  );
});
