import { test } from "node:test";
import assert from "node:assert/strict";
import { gmailEmpty, visibleGmailMessages } from "../src/lib/gmail-empty.ts";

const currentId = "12345678-1234-1234-1234-1234567890ab";
const otherId = "abcdef01-2345-6789-abcd-ef0123456789";
const stamp = "2026-12-30T03:43:00.123456789Z";

function message(overrides = {}) {
  return {
    id: "msg_1-A",
    subject: "서류 결과",
    result: "PASSED",
    applicationId: null,
    ignored: false,
    ...overrides,
  };
}

function inbox(overrides = {}) {
  return {
    lastSuccessAt: stamp,
    failed: false,
    hasMore: false,
    messages: [],
    ...overrides,
  };
}

test("visibleGmailMessages keeps nonignored unlinked or current links, and any nonignored in settings", () => {
  const unlinked = message({ id: "unlinked" });
  const current = message({ id: "current", applicationId: currentId });
  const elsewhere = message({ id: "elsewhere", applicationId: otherId });
  const ignored = message({ id: "ignored", ignored: true });
  const state = inbox({ messages: [unlinked, current, elsewhere, ignored] });

  assert.deepEqual(visibleGmailMessages(state), [unlinked, current, elsewhere]);
  assert.deepEqual(visibleGmailMessages(state, currentId), [unlinked, current]);
});

test("gmailEmpty returns visible for unlinked, current-application, and settings nonignored messages", () => {
  assert.equal(gmailEmpty(inbox({ messages: [message()] })), "visible");
  assert.equal(gmailEmpty(inbox({ messages: [message()] }), currentId), "visible");
  assert.equal(
    gmailEmpty(inbox({ messages: [message({ applicationId: currentId })] }), currentId),
    "visible",
  );
  assert.equal(
    gmailEmpty(inbox({ messages: [message({ applicationId: otherId })] })),
    "visible",
  );
});

test("gmailEmpty prefers visible over running, failed, more, other, ignored, and ready", () => {
  const visible = inbox({
    lastSuccessAt: null,
    failed: true,
    hasMore: true,
    messages: [
      message(),
      message({ id: "elsewhere", applicationId: otherId }),
      message({ id: "ignored", ignored: true }),
    ],
  });
  assert.equal(gmailEmpty(visible, currentId, true), "visible");
  assert.equal(gmailEmpty(visible, undefined, true), "visible");
});

test("gmailEmpty returns running before failed, more, other, ignored, ready, and empty", () => {
  assert.equal(gmailEmpty(inbox({ lastSuccessAt: null }), undefined, true), "running");
  assert.equal(gmailEmpty(inbox({ failed: true, hasMore: true }), currentId, true), "running");
  assert.equal(
    gmailEmpty(inbox({
      messages: [
        message({ applicationId: otherId }),
        message({ id: "ignored", ignored: true }),
      ],
    }), currentId, true),
    "running",
  );
});

test("gmailEmpty returns failed before more, other, ignored, ready, and empty", () => {
  assert.equal(gmailEmpty(inbox({ failed: true, lastSuccessAt: null })), "failed");
  assert.equal(gmailEmpty(inbox({ failed: true, hasMore: true })), "failed");
  assert.equal(
    gmailEmpty(inbox({
      failed: true,
      messages: [
        message({ applicationId: otherId }),
        message({ id: "ignored", ignored: true }),
      ],
    }), currentId),
    "failed",
  );
});

test("gmailEmpty returns more before other, ignored, ready, and empty", () => {
  assert.equal(gmailEmpty(inbox({ hasMore: true, lastSuccessAt: null })), "more");
  assert.equal(
    gmailEmpty(inbox({
      hasMore: true,
      messages: [
        message({ applicationId: otherId }),
        message({ id: "ignored", ignored: true }),
      ],
    }), currentId),
    "more",
  );
});

test("gmailEmpty returns other when an application view only has nonignored messages linked elsewhere", () => {
  assert.equal(
    gmailEmpty(inbox({
      lastSuccessAt: null,
      messages: [
        message({ applicationId: otherId }),
        message({ id: "ignored", ignored: true }),
      ],
    }), currentId),
    "other",
  );
});

test("gmailEmpty returns ignored when remaining messages were ignored", () => {
  assert.equal(
    gmailEmpty(inbox({
      lastSuccessAt: null,
      messages: [message({ ignored: true })],
    })),
    "ignored",
  );
  assert.equal(
    gmailEmpty(inbox({
      lastSuccessAt: null,
      messages: [message({ ignored: true })],
    }), currentId),
    "ignored",
  );
});

test("gmailEmpty returns ready when there is no lastSuccessAt and empty otherwise", () => {
  assert.equal(gmailEmpty(inbox({ lastSuccessAt: null })), "ready");
  assert.equal(gmailEmpty(inbox({ lastSuccessAt: null }), currentId), "ready");
  assert.equal(gmailEmpty(inbox()), "empty");
  assert.equal(gmailEmpty(inbox(), currentId), "empty");
});
