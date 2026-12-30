import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGmailInbox } from "../src/lib/gmail-inbox-response.ts";

const applicationId = "12345678-1234-1234-1234-1234567890ab";
const message = {
  id: "msg_1-A",
  subject: "서류 결과",
  result: "PASSED",
  applicationId,
  ignored: false,
};
const inbox = {
  lastSuccessAt: "2026-12-30T03:43:00.123456789Z",
  failed: false,
  hasMore: false,
  messages: [message],
};

test("accepts a strict Gmail inbox with linked, unlinked, and ignored messages", () => {
  assert.deepEqual(parseGmailInbox(inbox), inbox);
  assert.deepEqual(parseGmailInbox({
    lastSuccessAt: null,
    failed: true,
    hasMore: true,
    messages: [],
  }), {
    lastSuccessAt: null,
    failed: true,
    hasMore: true,
    messages: [],
  });
  assert.equal(parseGmailInbox({
    ...inbox,
    lastSuccessAt: "2026-12-30T03:43:00Z",
    messages: [
      { ...message, result: "LOOKUP", applicationId: null },
      { ...message, id: "msg_2", result: "UNKNOWN", applicationId: null, ignored: true },
      { ...message, id: "a".repeat(128), subject: "x".repeat(300), result: "FAILED" },
    ],
  })?.messages[2].id.length, 128);
});

test("rejects extra fields, missing fields, and non-objects", () => {
  assert.equal(parseGmailInbox({ ...inbox, extra: true }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, extra: true }] }), null);
  assert.equal(parseGmailInbox({ lastSuccessAt: null, failed: false, hasMore: false }), null);
  assert.equal(parseGmailInbox({ ...inbox, failed: "false" }), null);
  assert.equal(parseGmailInbox({ ...inbox, hasMore: 0 }), null);
  assert.equal(parseGmailInbox(null), null);
  assert.equal(parseGmailInbox([]), null);
  assert.equal(parseGmailInbox("inbox"), null);
});

test("rejects bad ids, duplicate ids, subjects, results, and unbounded lists", () => {
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, id: "" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, id: "a".repeat(129) }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, id: "bad.id" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, id: "한글" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [message, { ...message, subject: "다른 제목" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, subject: "" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, subject: "x".repeat(301) }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, result: "PASS" }] }), null);
  assert.equal(parseGmailInbox({
    ...inbox,
    messages: Array.from({ length: 201 }, (_, i) => ({ ...message, id: `id_${i}` })),
  }), null);
  assert.equal(parseGmailInbox({
    ...inbox,
    messages: Array.from({ length: 200 }, (_, i) => ({ ...message, id: `id_${i}` })),
  })?.messages.length, 200);
});

test("requires UUID or null applicationId and rejects ignored messages with an applicationId", () => {
  assert.equal(parseGmailInbox({
    ...inbox,
    messages: [{ ...message, applicationId: null }],
  })?.messages[0].applicationId, null);
  assert.equal(parseGmailInbox({
    ...inbox,
    messages: [{ ...message, applicationId: applicationId.toUpperCase() }],
  })?.messages[0].applicationId, applicationId.toUpperCase());
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, applicationId: "not-a-uuid" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, applicationId: "" }] }), null);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, ignored: true }] }), null);
  assert.equal(parseGmailInbox({
    ...inbox,
    messages: [{ ...message, ignored: true, applicationId: null }],
  })?.messages[0].ignored, true);
  assert.equal(parseGmailInbox({ ...inbox, messages: [{ ...message, ignored: "false" }] }), null);
});

test("requires UTC ISO instants with optional nanos and Z", () => {
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-12-30T03:43:00.1Z" })?.lastSuccessAt, "2026-12-30T03:43:00.1Z");
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-12-30T03:43:00+00:00" }), null);
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-12-30T03:43:00" }), null);
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-12-30T03:43:00.1234567890Z" }), null);
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-02-30T03:43:00Z" }), null);
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: "2026-12-30t03:43:00Z" }), null);
  assert.equal(parseGmailInbox({ ...inbox, lastSuccessAt: 0 }), null);
});
