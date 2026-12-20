import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addVersionPayload, createDocumentPayload, submittedDocumentPayload, submittedSourceConflict,
} from "../src/lib/document-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const fileId = "22345678-1234-1234-1234-123456789012";
const versionId = "32345678-1234-1234-1234-123456789012";
const documentId = "42345678-1234-1234-1234-123456789012";

test("creates document and version payloads only with trimmed titles and expected revision", () => {
  assert.deepEqual(createDocumentPayload(requestId, "RESUME", "  기본 이력서  ", fileId), {
    requestId, kind: "RESUME", title: "기본 이력서", fileId,
  });
  assert.equal(createDocumentPayload(requestId, "RESUME", "   ", fileId), null);
  assert.equal(createDocumentPayload(requestId, "PORTFOLIO", "이름", fileId), null);
  assert.deepEqual(addVersionPayload(requestId, fileId, 3), { requestId, fileId, revision: 3 });
  assert.equal(addVersionPayload(requestId, fileId, -1), null);
});

test("requires exactly one submitted source and an explicit actual-file confirmation", () => {
  assert.deepEqual(submittedDocumentPayload(requestId, "COVER_LETTER", { documentVersionId: versionId }, true), {
    requestId, kind: "COVER_LETTER", documentVersionId: versionId,
  });
  assert.deepEqual(submittedDocumentPayload(requestId, "RESUME", { fileId }, true), {
    requestId, kind: "RESUME", fileId,
  });
  assert.equal(submittedDocumentPayload(requestId, "RESUME", { documentVersionId: versionId }, false), null);
  assert.equal(submittedDocumentPayload(requestId, "RESUME", { documentVersionId: versionId, fileId }, true), null);
  assert.equal(submittedDocumentPayload(requestId, "RESUME", {}, true), null);
  assert.equal(submittedSourceConflict(versionId, fileId), true);
  assert.equal(submittedSourceConflict(versionId, null), false);
  assert.deepEqual(submittedDocumentPayload(requestId, "COVER_LETTER", { letterVersionId: versionId }, true), {
    requestId, kind: "COVER_LETTER", letterVersionId: versionId,
  });
  assert.equal(submittedDocumentPayload(requestId, "COVER_LETTER", { letterVersionId: versionId }, false), null);
  assert.equal(submittedDocumentPayload(requestId, "RESUME", { letterVersionId: versionId }, true), null);
  assert.equal(submittedDocumentPayload(requestId, "COVER_LETTER", { documentVersionId: versionId, letterVersionId: fileId }, true), null);
  assert.equal(submittedSourceConflict(null, null, versionId), false);
  assert.equal(submittedSourceConflict(versionId, null, versionId), true);
});

test("does not treat a document id as a submitted version id substitute", () => {
  const payload = submittedDocumentPayload(requestId, "RESUME", { documentVersionId: versionId }, true);
  assert.equal(payload?.documentVersionId, versionId);
  assert.notEqual(payload?.documentVersionId, documentId);
  assert.equal(submittedDocumentPayload(requestId, "RESUME", { documentVersionId: documentId }, true)?.documentVersionId, documentId);
  assert.equal("fileId" in (payload ?? {}), false);
});
