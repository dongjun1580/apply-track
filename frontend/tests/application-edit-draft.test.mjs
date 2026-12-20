import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmDiscardUnsavedApplicationEdit, isApplicationEditDirty, nextApplicationEditBody,
  retryApplicationEditBody, shouldApplyApplicationEditFetch, shouldClearApplicationEditOnLoad,
} from "../src/lib/application-edit-draft.ts";
import { draftFromApplication } from "../src/lib/application-edit-request.ts";

const saved = {
  id: "12345678-1234-1234-1234-123456789012",
  companyName: "Example",
  postingTitle: "Engineer",
  deadline: { kind: "DATE_TIME", closesAt: "2027-01-15T18:00:00.123456+09:00" },
  submissionStatus: "SUBMITTED",
  submittedOn: "2026-12-20",
  revision: 4,
  sourceUrl: null,
  jobDescription: null,
  qualifications: null,
  memo: null,
  submittedPosting: null,
};

test("treats stripped equivalent input as clean and DATE_TIME text edits as dirty", () => {
  const draft = draftFromApplication(saved);
  assert.equal(isApplicationEditDirty(draft, saved), false);
  assert.equal(isApplicationEditDirty({ ...draft, companyName: " Example " }, saved), false);
  assert.equal(isApplicationEditDirty({ ...draft, closesAt: "2027-01-15T18:00:00+09:00" }, saved), true);
  assert.equal(isApplicationEditDirty({ ...draft, memo: "changed" }, saved), true);
  const preserved = { ...saved, companyName: "\u00A0Example\uFEFF", memo: "메모\u00A0" };
  const preservedDraft = draftFromApplication(preserved);
  assert.equal(isApplicationEditDirty(preservedDraft, preserved), false);
  assert.equal(isApplicationEditDirty({ ...preservedDraft, companyName: "\u001C\u00A0Example\uFEFF\u001C" }, preserved), false);
  assert.equal(isApplicationEditDirty({ ...preservedDraft, companyName: "Example" }, preserved), true);
});

test("does not apply a late or dirty edit fetch and retries the same save body", () => {
  assert.equal(shouldApplyApplicationEditFetch({
    dirty: true, explicitReload: false, generation: 2, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplyApplicationEditFetch({
    dirty: false, explicitReload: false, generation: 1, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplyApplicationEditFetch({
    dirty: true, explicitReload: true, generation: 2, currentGeneration: 2, aborted: false,
  }), true);
  assert.equal(shouldApplyApplicationEditFetch({
    dirty: false, explicitReload: false, generation: 2, currentGeneration: 2, aborted: true,
  }), false);
  assert.equal(nextApplicationEditBody("same", "same"), "same");
  assert.equal(nextApplicationEditBody("same", "changed"), "changed");
  const body = retryApplicationEditBody(null, 4, draftFromApplication(saved));
  assert.equal(retryApplicationEditBody(body, 4, draftFromApplication(saved)), body);
  assert.equal(confirmDiscardUnsavedApplicationEdit(true, () => false), false);
  assert.equal(confirmDiscardUnsavedApplicationEdit(false, () => false), true);
  assert.equal(shouldClearApplicationEditOnLoad(true, false), false);
  assert.equal(shouldClearApplicationEditOnLoad(true, true), true);
});
