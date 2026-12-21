import { test } from "node:test";
import assert from "node:assert/strict";
import { stripField } from "../src/lib/application-edit-request.ts";
import {
  isSafePlanningUrl, kstMinuteFromStartsAt, normalizePlanningTitle, normalizePlanningUrl,
  resolveScheduleStartsAt, scheduleCreatePayload, scheduleEditPayload, scheduleEditResponseMatches,
  startsAtFromKstMinute, taskCreatePayload, taskEditPayload,
} from "../src/lib/planning-request.ts";
import { draftFromSchedule } from "../src/lib/planning-draft.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const applicationId = "22345678-1234-1234-1234-123456789012";
const scheduleId = "32345678-1234-1234-1234-123456789012";
const stageId = "42345678-1234-1234-1234-123456789012";

const createDraft = {
  stageId: "",
  title: "  1차 면접  ",
  startsAtKst: "2026-12-21T18:00",
  location: "  본사  ",
  joinUrl: " https://meet.example.com/room ",
  materials: "  신분증  ",
  notes: "  메모  ",
  status: "PLANNED",
};

const saved = {
  id: scheduleId,
  applicationId,
  stageId,
  stageTitle: "면접",
  stageHidden: false,
  title: "1차 면접",
  startsAt: "2026-12-21T09:00:30.123456Z",
  timeZone: "Asia/Seoul",
  location: "본사",
  joinUrl: "https://meet.example.com/room",
  materials: "신분증",
  notes: "메모",
  status: "PLANNED",
  completedAt: null,
  revision: 2,
  hiddenAt: null,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("strips Java whitespace and keeps KST minute payload for new schedules", () => {
  const preserved = "\u00A0면접\u2007일정\u202F\uFEFF\u0085";
  assert.equal(normalizePlanningTitle(`\u0009\u001C ${preserved} \u001F\u3000`), preserved);
  assert.equal(normalizePlanningTitle("\u00A0\u2007\u202F\uFEFF\u0085"), "\u00A0\u2007\u202F\uFEFF\u0085");
  assert.equal(stripField("  면접  "), "면접");
  assert.deepEqual(scheduleCreatePayload(requestId, createDraft), {
    requestId,
    stageId: null,
    title: "1차 면접",
    startsAt: "2026-12-21T18:00:00+09:00",
    timeZone: "Asia/Seoul",
    location: "본사",
    joinUrl: "https://meet.example.com/room",
    materials: "신분증",
    notes: "메모",
    status: "PLANNED",
  });
  assert.equal(startsAtFromKstMinute("0001-01-01T09:00"), "0001-01-01T09:00:00+09:00");
  assert.equal(startsAtFromKstMinute("9999-12-31T23:59"), "9999-12-31T23:59:00+09:00");
  assert.equal(startsAtFromKstMinute("2026-12-21T18:00:30"), null);
});

test("keeps the original offset, seconds, and micros when only other schedule fields change", () => {
  const draft = draftFromSchedule(saved);
  assert.equal(draft.startsAtKst, "2026-12-21T18:00");
  assert.equal(draft.originalStartsAt, "2026-12-21T09:00:30.123456Z");
  assert.equal(kstMinuteFromStartsAt(saved.startsAt), "2026-12-21T18:00");
  assert.equal(resolveScheduleStartsAt(draft, saved.startsAt), saved.startsAt);
  const payload = scheduleEditPayload(2, { ...draft, title: "제목만 수정" });
  assert.equal(payload?.startsAt, "2026-12-21T09:00:30.123456Z");
  assert.equal(payload?.title, "제목만 수정");
  const moved = scheduleEditPayload(2, { ...draft, startsAtKst: "2026-12-21T19:00" });
  assert.equal(moved?.startsAt, "2026-12-21T19:00:00+09:00");
  assert.equal(scheduleEditResponseMatches(payload, { ...saved, title: "제목만 수정" }, applicationId, scheduleId), true);
});

test("projects stored instants with fixed UTC+09 even before 1908 and rejects a 5-digit local year", () => {
  assert.equal(kstMinuteFromStartsAt("0001-01-01T00:00:00Z"), "0001-01-01T09:00");
  assert.equal(kstMinuteFromStartsAt("0001-01-01T00:00:00.123456Z"), "0001-01-01T09:00");
  assert.equal(kstMinuteFromStartsAt("1900-01-01T00:00:00Z"), "1900-01-01T09:00");
  assert.equal(kstMinuteFromStartsAt("1907-12-31T15:30:45.123456Z"), "1908-01-01T00:30");
  assert.equal(kstMinuteFromStartsAt("9999-12-31T14:59:00Z"), "9999-12-31T23:59");
  assert.equal(kstMinuteFromStartsAt("9999-12-31T15:00:00Z"), null);
  assert.equal(kstMinuteFromStartsAt("9999-12-31T23:59:59.123456Z"), null);
  const early = {
    ...saved,
    startsAt: "0001-01-01T00:00:30.123456Z",
  };
  const draft = draftFromSchedule(early);
  assert.equal(draft.startsAtKst, "0001-01-01T09:00");
  assert.equal(resolveScheduleStartsAt(draft, early.startsAt), early.startsAt);
  const payload = scheduleEditPayload(2, { ...draft, title: "연도 경계 유지" });
  assert.equal(payload?.startsAt, "0001-01-01T00:00:30.123456Z");
});

test("accepts optional http(s) links with a host and rejects userinfo or other schemes", () => {
  assert.equal(normalizePlanningUrl(""), "");
  assert.equal(normalizePlanningUrl("  "), "");
  assert.equal(isSafePlanningUrl("https://example.com/path"), true);
  assert.equal(isSafePlanningUrl("http://example.com"), true);
  assert.equal(isSafePlanningUrl("HTTPS://example.com/path"), true);
  assert.equal(isSafePlanningUrl("https://user:pass@example.com/path"), false);
  assert.equal(isSafePlanningUrl("https://user@example.com"), false);
  assert.equal(isSafePlanningUrl("javascript:alert(1)"), false);
  assert.equal(isSafePlanningUrl("https://"), false);
  assert.equal(isSafePlanningUrl("https:example.com"), false);
  assert.equal(isSafePlanningUrl("http:example.com/path"), false);
  assert.equal(isSafePlanningUrl("https://example.com/foo bar"), false);
  assert.equal(isSafePlanningUrl("https://example.com/\nroom"), false);
  assert.equal(isSafePlanningUrl("https://example.com/\troom"), false);
  assert.equal(isSafePlanningUrl("https://example.com\\room"), false);
  assert.equal(isSafePlanningUrl("https://example.com/\u0000"), false);
  assert.equal(normalizePlanningUrl("ftp://example.com"), null);
  assert.equal(normalizePlanningUrl("https:example.com"), null);
  assert.equal(taskCreatePayload(requestId, {
    title: "결과 확인", linkUrl: "https://example.com/result", notes: "", status: "OPEN",
  })?.linkUrl, "https://example.com/result");
  assert.equal(taskEditPayload(1, {
    title: "결과 확인", linkUrl: "https://user@example.com", notes: "", status: "COMPLETED",
  }), null);
  assert.equal(taskEditPayload(1, {
    title: "결과 확인", linkUrl: "https:example.com", notes: "", status: "COMPLETED",
  }), null);
  assert.equal(scheduleCreatePayload(requestId, { ...createDraft, startsAtKst: "2026-13-01T18:00" }), null);
  assert.equal(scheduleCreatePayload("not-a-uuid", createDraft), null);
});
