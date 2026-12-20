import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fileDownloadPath, isDocumentPage, isDocumentView, isFileInfo, isFileSubmittedDocumentView, isLetterSubmittedDocumentView,
  isLibraryDocument, isSubmittedDocumentList, isSubmittedDocumentView, isVersionCreated, isVersionPage, isVersionView,
} from "../src/lib/document-response.ts";

const fileId = "12345678-1234-1234-1234-123456789012";
const documentId = "22345678-1234-1234-1234-123456789012";
const versionId = "32345678-1234-1234-1234-123456789012";
const olderVersionId = "42345678-1234-1234-1234-123456789012";
const applicationId = "52345678-1234-1234-1234-123456789012";
const submittedId = "62345678-1234-1234-1234-123456789012";

const file = {
  id: fileId,
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-20T01:00:00Z",
};
const version = {
  id: versionId,
  documentId,
  versionNo: 2,
  file,
  createdAt: "2026-12-20T02:00:00Z",
};
const older = { ...version, id: olderVersionId, versionNo: 1, file: { ...file, id: "72345678-1234-1234-1234-123456789012", originalName: "resume-v1.pdf" } };
const document = {
  id: documentId,
  kind: "RESUME",
  title: "기본 이력서",
  inLibrary: true,
  revision: 1,
  latestVersion: version,
  createdAt: "2026-12-20T01:00:00Z",
  updatedAt: "2026-12-20T02:00:00Z",
};
const submitted = {
  id: submittedId,
  applicationId,
  kind: "RESUME",
  documentId,
  documentVersionId: olderVersionId,
  versionNo: 1,
  documentTitle: "기본 이력서",
  file: older.file,
  letterVersionId: null,
  createdAt: "2026-12-20T03:00:00Z",
};

test("accepts file, document, version, and submitted views with immutable ids", () => {
  assert.equal(isFileInfo(file), true);
  assert.equal(isVersionView(version), true);
  assert.equal(isDocumentView(document), true);
  assert.equal(isLibraryDocument(document), true);
  assert.equal(isDocumentPage({ items: [document], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isVersionPage({ items: [version, older], page: 0, size: 20, totalElements: 2, totalPages: 1 }), true);
  assert.equal(isVersionCreated({ documentId, revision: 2, version }, documentId), true);
  assert.equal(isSubmittedDocumentView(submitted), true);
  assert.equal(isSubmittedDocumentList({ items: [submitted] }, applicationId), true);
  assert.equal(fileDownloadPath(fileId), `/api/files/${fileId}`);
});

test("rejects hidden library rows, mismatched versions, oversized files, and unsafe download ids", () => {
  assert.equal(isFileInfo({ ...file, size: 10485761 }), false);
  assert.equal(isFileInfo({ ...file, mediaType: "image/png" }), false);
  assert.equal(isLibraryDocument({ ...document, inLibrary: false }), false);
  assert.equal(isDocumentPage({ items: [{ ...document, inLibrary: false }], page: 0, size: 20, totalElements: 1, totalPages: 1 }), false);
  assert.equal(isDocumentView({ ...document, latestVersion: { ...version, documentId: fileId } }), false);
  assert.equal(isVersionCreated({ documentId, revision: 2, version: older }, documentId), true);
  assert.equal(isVersionCreated({ documentId: fileId, revision: 2, version }, documentId), false);
  assert.equal(isSubmittedDocumentView({ ...submitted, documentVersionId: "latest" }), false);
  assert.equal(isSubmittedDocumentList({ items: [submitted, { ...submitted, id: versionId }] }, applicationId), false);
  assert.equal(isSubmittedDocumentList({ items: [{ ...submitted, applicationId: documentId }] }, applicationId), false);
  assert.equal(fileDownloadPath("https://evil.example/file"), null);
  assert.equal(fileDownloadPath("../secret"), null);
});

test("keeps a submitted reference on a specific older version rather than the latest document file", () => {
  assert.equal(submitted.documentVersionId, olderVersionId);
  assert.notEqual(submitted.documentVersionId, document.latestVersion.id);
  assert.notEqual(submitted.file.id, document.latestVersion.file.id);
  assert.equal(isSubmittedDocumentView(submitted), true);
  assert.equal(isSubmittedDocumentView({ ...submitted, documentVersionId: document.latestVersion.id, versionNo: 2, file: document.latestVersion.file }), true);
});

test("accepts exclusive file or confirmed-letter submitted sources and rejects mixed fields", () => {
  const letterSubmitted = {
    id: submittedId,
    applicationId,
    kind: "COVER_LETTER",
    documentId: null,
    documentVersionId: null,
    versionNo: null,
    documentTitle: null,
    file: null,
    letterVersionId: versionId,
    createdAt: "2026-12-21T04:00:00Z",
  };
  assert.equal(isFileSubmittedDocumentView(submitted), true);
  assert.equal(isLetterSubmittedDocumentView(letterSubmitted), true);
  assert.equal(isSubmittedDocumentView(letterSubmitted), true);
  assert.equal(isSubmittedDocumentList({ items: [submitted, letterSubmitted] }, applicationId), true);
  assert.equal(isSubmittedDocumentView({ ...submitted, letterVersionId: versionId }), false);
  assert.equal(isSubmittedDocumentView({ ...letterSubmitted, file: older.file }), false);
  assert.equal(isSubmittedDocumentView({ ...letterSubmitted, kind: "RESUME" }), false);
  assert.equal(isSubmittedDocumentView({ ...submitted, letterVersionId: undefined }), false);
  assert.equal(isSubmittedDocumentList({ items: [letterSubmitted, { ...letterSubmitted, id: versionId }] }, applicationId), false);
});
