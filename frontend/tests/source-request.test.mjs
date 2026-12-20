import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptySourceDraft, selectionMatchesKind, sourceDraftFromView, sourcesSavePayload,
} from "../src/lib/source-request.ts";

const resumeVersionId = "12345678-1234-1234-1234-123456789012";
const coverVersionId = "22345678-1234-1234-1234-123456789012";

test("builds an empty or two-role source save without choosing a latest version", () => {
  assert.deepEqual(sourcesSavePayload(3, emptySourceDraft()), { revision: 3, sources: [] });
  assert.deepEqual(sourcesSavePayload(3, { RESUME: resumeVersionId, COVER_LETTER: coverVersionId }), {
    revision: 3,
    sources: [
      { kind: "COVER_LETTER", documentVersionId: coverVersionId },
      { kind: "RESUME", documentVersionId: resumeVersionId },
    ],
  });
  assert.equal(sourcesSavePayload(-1, emptySourceDraft()), null);
  assert.equal(sourcesSavePayload(1, { RESUME: "not-a-uuid", COVER_LETTER: null }), null);
  assert.equal(selectionMatchesKind("RESUME", "COVER_LETTER"), false);
  assert.equal(selectionMatchesKind("RESUME", "RESUME"), true);
});

test("restores the exact saved version ids rather than a newer library version", () => {
  const draft = sourceDraftFromView({
    applicationId: "32345678-1234-1234-1234-123456789012",
    submissionStatus: "PREPARING",
    revision: 2,
    sources: [{
      kind: "RESUME",
      documentId: "42345678-1234-1234-1234-123456789012",
      documentVersionId: resumeVersionId,
      versionNo: 1,
      documentTitle: "기본 이력서",
      inLibrary: true,
      file: {
        id: "52345678-1234-1234-1234-123456789012",
        originalName: "resume-v1.pdf",
        mediaType: "application/pdf",
        size: 12,
        createdAt: "2026-12-21T01:00:00Z",
      },
    }],
  });
  assert.equal(draft.RESUME, resumeVersionId);
  assert.equal(draft.COVER_LETTER, null);
});
