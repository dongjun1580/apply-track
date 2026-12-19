import { test } from "node:test";
import assert from "node:assert/strict";
import { saveAttempt } from "../src/lib/save-attempt.ts";

test("retains request identity after a lost response and replaces it after an edit", () => {
  const original = saveAttempt(null, "first payload", () => "first-id");
  assert.equal(saveAttempt(original, "first payload", () => assert.fail("must retain id")), original);
  assert.deepEqual(saveAttempt(original, "edited payload", () => "second-id"), {body:"edited payload", id:"second-id"});
});
