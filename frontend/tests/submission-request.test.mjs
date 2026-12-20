import { test } from "node:test";
import assert from "node:assert/strict";
import { canConfirmSubmission, isSubmissionDate, isSubmissionRequest, seoulToday, submissionPayload } from "../src/lib/submission-request.ts";

const today = "2026-12-20";

test("accepts today or earlier Seoul dates and current revision", () => {
  assert.equal(isSubmissionDate("2026-12-20", today), true);
  assert.equal(isSubmissionDate("2026-12-19", today), true);
  assert.deepEqual(submissionPayload("2026-12-20", 3, today), { submittedOn: "2026-12-20", revision: 3 });
  assert.equal(isSubmissionRequest({ submittedOn: "2026-12-20", revision: 0 }, today), true);
});

test("rejects future dates, invalid calendars, and incomplete confirmation", () => {
  assert.equal(isSubmissionDate("2026-12-21", today), false);
  assert.equal(isSubmissionDate("2026-02-30", today), false);
  assert.equal(isSubmissionRequest({ submittedOn: "2026-12-20", revision: 1.5 }, today), false);
  assert.equal(isSubmissionRequest({ submittedOn: "2026-12-20" }, today), false);
  assert.equal(canConfirmSubmission("2026-12-20", false, today), false);
  assert.equal(canConfirmSubmission("2026-12-21", true, today), false);
  assert.equal(canConfirmSubmission("2026-12-20", true, today), true);
  assert.equal(submissionPayload("2026-12-21", 1, today), null);
});

test("formats today in Asia/Seoul", () => {
  assert.equal(seoulToday(new Date("2026-12-19T15:30:00Z")), "2026-12-20");
});
