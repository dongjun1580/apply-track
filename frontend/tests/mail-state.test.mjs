import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MAIL_MESSAGES, MAX_MAIL_SUBJECT, parseMailState } from "../src/lib/mail-state.ts";

const message = { id: "msg_1-A", subject: "서류 결과", result: "PASSED", status: "PENDING" };
const connected = {
  connected: true,
  lastSuccessAt: "2026-12-30T03:43:00.123456789Z",
  failed: false,
  messages: [message],
};
const disconnected = { connected: false, lastSuccessAt: null, failed: false, messages: [] };

test("accepts connected and disconnected mail states", () => {
  assert.deepEqual(parseMailState(connected), connected);
  assert.deepEqual(parseMailState(disconnected), disconnected);
  assert.deepEqual(parseMailState({
    ...connected,
    lastSuccessAt: "2026-12-30T03:43:00Z",
    failed: true,
    messages: [{ ...message, result: "LOOKUP", status: "REVIEWED" }],
  })?.messages[0].result, "LOOKUP");
  assert.equal(parseMailState({ ...connected, lastSuccessAt: null, messages: [] })?.connected, true);
  assert.equal(parseMailState({
    ...connected,
    messages: [{ ...message, id: "a".repeat(64), subject: "x".repeat(MAX_MAIL_SUBJECT), result: "UNKNOWN", status: "IGNORED" }],
  })?.messages[0].id.length, 64);
});

test("rejects extra fields, bad ids, duplicate ids, and unbounded lists", () => {
  assert.equal(parseMailState({ ...connected, extra: true }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, extra: true }] }), null);
  assert.equal(parseMailState({ connected: true, lastSuccessAt: null, failed: false }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, id: "" }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, id: "a".repeat(65) }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, id: "bad.id" }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, id: "한글" }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [message, { ...message, subject: "다른 제목" }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, subject: "x".repeat(MAX_MAIL_SUBJECT + 1) }] }), null);
  assert.equal(parseMailState({
    ...connected,
    messages: Array.from({ length: MAX_MAIL_MESSAGES + 1 }, (_, i) => ({ ...message, id: `id_${i}` })),
  }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, result: "PASS" }] }), null);
  assert.equal(parseMailState({ ...connected, messages: [{ ...message, status: "DONE" }] }), null);
});

test("requires ISO instants with optional nanos and Z", () => {
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-12-30T03:43:00.1Z" })?.lastSuccessAt, "2026-12-30T03:43:00.1Z");
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-12-30T03:43:00+00:00" }), null);
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-12-30T03:43:00" }), null);
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-12-30T03:43:00.1234567890Z" }), null);
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-02-30T03:43:00Z" }), null);
  assert.equal(parseMailState({ ...connected, lastSuccessAt: "2026-12-30t03:43:00Z" }), null);
});

test("rejects disconnected states that keep messages, success, or failure", () => {
  assert.equal(parseMailState({ ...disconnected, messages: [message] }), null);
  assert.equal(parseMailState({ ...disconnected, lastSuccessAt: "2026-12-30T03:43:00Z" }), null);
  assert.equal(parseMailState({ ...disconnected, failed: true }), null);
  assert.equal(parseMailState(null), null);
  assert.equal(parseMailState([]), null);
  assert.equal(parseMailState({ ...connected, connected: "true" }), null);
});
