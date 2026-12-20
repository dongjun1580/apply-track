import { test } from "node:test";
import assert from "node:assert/strict";
import { presentDeadline } from "../src/lib/deadline-presentation.ts";

const date = { kind: "DATE", date: "2026-12-21" };
const timed = { kind: "DATE_TIME", closesAt: "2026-12-21T18:00:00+09:00" };

test("shows Korean dates and D-n without inventing a time for DATE deadlines", () => {
  const now = Date.parse("2026-12-21T03:00:00Z");
  assert.deepEqual(presentDeadline(date, now), {
    text: "2026년 12월 21일 · D-0 · 오늘 마감",
    tone: "today",
  });
  assert.equal(presentDeadline(date, now).text.includes(":"), false);
  assert.deepEqual(presentDeadline({ kind: "DATE", date: "2026-12-22" }, now), {
    text: "2026년 12월 22일 · 마감 임박 · D-1",
    tone: "soon",
  });
  assert.deepEqual(presentDeadline({ kind: "DATE", date: "2026-12-24" }, now), {
    text: "2026년 12월 24일 · 마감 임박 · D-3",
    tone: "soon",
  });
  assert.deepEqual(presentDeadline({ kind: "DATE", date: "2026-12-25" }, now), {
    text: "2026년 12월 25일 · D-4",
    tone: "later",
  });
});

test("treats DATE as valid through the Korean day and closed from the next KST midnight", () => {
  const beforeMidnight = Date.parse("2026-12-21T14:59:59Z");
  const midnight = Date.parse("2026-12-21T15:00:00Z");
  assert.equal(presentDeadline(date, beforeMidnight).tone, "today");
  assert.deepEqual(presentDeadline(date, midnight), {
    text: "2026년 12월 21일 · 마감됨",
    tone: "closed",
  });
});

test("closes DATE_TIME at the exact instant and does not keep a past same-day time as today", () => {
  const before = Date.parse("2026-12-21T08:59:59Z");
  const equal = Date.parse("2026-12-21T09:00:00Z");
  const after = Date.parse("2026-12-21T09:00:01Z");
  assert.deepEqual(presentDeadline(timed, before), {
    text: "2026년 12월 21일 18:00 · D-0 · 오늘 마감",
    tone: "today",
  });
  assert.deepEqual(presentDeadline(timed, equal), {
    text: "2026년 12월 21일 18:00 · 마감됨",
    tone: "closed",
  });
  assert.equal(presentDeadline(timed, after).tone, "closed");
  assert.equal(presentDeadline(timed, after).text.includes("오늘 마감"), false);
});

test("treats equivalent offsets as the same instant and Seoul clock time", () => {
  const now = Date.parse("2026-12-21T08:00:00Z");
  const utc = presentDeadline({ kind: "DATE_TIME", closesAt: "2026-12-21T09:00:00Z" }, now);
  const seoul = presentDeadline({ kind: "DATE_TIME", closesAt: "2026-12-21T18:00:00+09:00" }, now);
  const west = presentDeadline({ kind: "DATE_TIME", closesAt: "2026-12-21T04:00:00-05:00" }, now);
  assert.deepEqual(utc, seoul);
  assert.deepEqual(seoul, west);
  assert.equal(utc.text, "2026년 12월 21일 18:00 · D-0 · 오늘 마감");
});

test("labels OPEN and UNKNOWN and keeps SSR text free of relative now-based status", () => {
  assert.deepEqual(presentDeadline({ kind: "OPEN" }, Date.now()), { text: "상시 채용", tone: "open" });
  assert.deepEqual(presentDeadline({ kind: "UNKNOWN" }, Date.now()), { text: "마감일 확인 필요", tone: "unknown" });
  assert.deepEqual(presentDeadline(date, null), { text: "2026년 12월 21일", tone: "pending" });
  assert.deepEqual(presentDeadline(timed, null), { text: "2026년 12월 21일 18:00", tone: "pending" });
});
