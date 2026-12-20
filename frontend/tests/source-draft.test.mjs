import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmDiscardUnsavedSourceDraft, hiddenSelectionMustStay, isSourceDraftDirty, keepHiddenSelection,
  nextSourceSaveBody, selectVisibleVersion, shouldApplySourceFetch, shouldClearSourceEditorOnLoad,
} from "../src/lib/source-draft.ts";
import { emptySourceDraft } from "../src/lib/source-request.ts";

const resumeVersionId = "12345678-1234-1234-1234-123456789012";
const hiddenCoverVersionId = "22345678-1234-1234-1234-123456789012";
const newerResumeVersionId = "32345678-1234-1234-1234-123456789012";
const documentId = "42345678-1234-1234-1234-123456789012";
const hidden = {
  kind: "COVER_LETTER",
  documentId: "52345678-1234-1234-1234-123456789012",
  documentVersionId: hiddenCoverVersionId,
  versionNo: 1,
  documentTitle: "숨긴 자기소개서",
  inLibrary: false,
  file: {
    id: "62345678-1234-1234-1234-123456789012",
    originalName: "cover.pdf",
    mediaType: "application/pdf",
    size: 20,
    createdAt: "2026-12-21T01:00:00Z",
  },
};
const document = {
  id: documentId,
  kind: "RESUME",
  title: "기본 이력서",
  inLibrary: true,
  revision: 2,
  latestVersion: {
    id: newerResumeVersionId,
    documentId,
    versionNo: 2,
    file: hidden.file,
    createdAt: "2026-12-21T02:00:00Z",
  },
  createdAt: "2026-12-21T01:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};
const olderVersion = { ...document.latestVersion, id: resumeVersionId, versionNo: 1 };

test("keeps a hidden selected version unless the user explicitly changes it", () => {
  const saved = [hidden];
  const draft = { RESUME: null, COVER_LETTER: hiddenCoverVersionId };
  assert.equal(isSourceDraftDirty(draft, saved), false);
  assert.equal(hiddenSelectionMustStay(saved, draft, "COVER_LETTER"), true);
  assert.deepEqual(keepHiddenSelection(emptySourceDraft(), saved, "COVER_LETTER"), draft);
  assert.equal(isSourceDraftDirty({ ...draft, COVER_LETTER: null }, saved), true);
});

test("selects a specific visible version and does not auto-choose the latest", () => {
  const selected = selectVisibleVersion(emptySourceDraft(), "RESUME", document, olderVersion);
  assert.equal(selected?.RESUME, resumeVersionId);
  assert.notEqual(selected?.RESUME, document.latestVersion.id);
  assert.equal(selectVisibleVersion(emptySourceDraft(), "COVER_LETTER", document, olderVersion), null);
  assert.equal(selectVisibleVersion(emptySourceDraft(), "RESUME", { ...document, inLibrary: false }, olderVersion), null);
});

test("does not apply a late or dirty source fetch and retries the same save body", () => {
  assert.equal(shouldApplySourceFetch({
    dirty: true, explicitReload: false, generation: 2, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplySourceFetch({
    dirty: false, explicitReload: false, generation: 1, currentGeneration: 2, aborted: false,
  }), false);
  assert.equal(shouldApplySourceFetch({
    dirty: true, explicitReload: true, generation: 2, currentGeneration: 2, aborted: false,
  }), true);
  assert.equal(shouldApplySourceFetch({
    dirty: false, explicitReload: false, generation: 2, currentGeneration: 2, aborted: true,
  }), false);
  assert.equal(nextSourceSaveBody("same", "same"), "same");
  assert.equal(nextSourceSaveBody("same", "changed"), "changed");
  assert.equal(confirmDiscardUnsavedSourceDraft(true, () => false), false);
  assert.equal(shouldClearSourceEditorOnLoad(true, false), false);
  assert.equal(shouldClearSourceEditorOnLoad(true, true), true);
  assert.equal(shouldClearSourceEditorOnLoad(false, false), true);
});
