import { test } from "node:test";
import assert from "node:assert/strict";
import { isFileInfo } from "../src/lib/document-response.ts";
import {
  hiddenSelectedSources, isSourceSelectionView, isSourceView, sourceDownloadPath, sourceForKind,
} from "../src/lib/source-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const resumeDocumentId = "32345678-1234-1234-1234-123456789012";
const coverDocumentId = "42345678-1234-1234-1234-123456789012";
const resumeVersionId = "52345678-1234-1234-1234-123456789012";
const coverVersionId = "62345678-1234-1234-1234-123456789012";
const resumeFileId = "72345678-1234-1234-1234-123456789012";
const coverFileId = "82345678-1234-1234-1234-123456789012";

const resumeFile = {
  id: resumeFileId,
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-21T01:00:00Z",
};
const coverFile = {
  id: coverFileId,
  originalName: "cover.docx",
  mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  size: 4096,
  createdAt: "2026-12-21T01:00:00Z",
};
const resume = {
  kind: "RESUME",
  documentId: resumeDocumentId,
  documentVersionId: resumeVersionId,
  versionNo: 2,
  documentTitle: "기본 이력서",
  inLibrary: true,
  file: resumeFile,
};
const hiddenCover = {
  kind: "COVER_LETTER",
  documentId: coverDocumentId,
  documentVersionId: coverVersionId,
  versionNo: 1,
  documentTitle: "기본 자기소개서",
  inLibrary: false,
  file: coverFile,
};
const view = {
  applicationId,
  submissionStatus: "PREPARING",
  revision: 4,
  sources: [hiddenCover, resume],
};

test("accepts PDF/DOCX source selections including a hidden kept version", () => {
  assert.equal(isFileInfo(resumeFile), true);
  assert.equal(isSourceView(resume), true);
  assert.equal(isSourceView(hiddenCover), true);
  assert.equal(isSourceSelectionView(view, applicationId), true);
  assert.equal(isSourceSelectionView({ ...view, sources: [], revision: 0 }, applicationId), true);
  assert.equal(isSourceSelectionView({ ...view, submissionStatus: "SUBMITTED" }, applicationId), true);
  assert.deepEqual(hiddenSelectedSources(view.sources).map(item => item.kind), ["COVER_LETTER"]);
  assert.equal(sourceForKind(view.sources, "RESUME")?.documentVersionId, resumeVersionId);
  assert.equal(sourceDownloadPath(resumeFileId), `/api/files/${resumeFileId}`);
});

test("rejects capture files, foreign parents, and duplicate roles", () => {
  assert.equal(isSourceView({ ...resume, file: { ...resumeFile, mediaType: "image/png", originalName: "q.png" } }), false);
  assert.equal(isSourceView({ ...resume, kind: "PORTFOLIO" }), false);
  assert.equal(isSourceView({ ...resume, versionNo: 0 }), false);
  assert.equal(isSourceSelectionView({ ...view, applicationId: otherApplicationId }, applicationId), false);
  assert.equal(isSourceSelectionView({ ...view, sources: [resume, hiddenCover] }, applicationId), true);
  assert.equal(isSourceSelectionView({ ...view, sources: [resume, { ...resume, documentVersionId: coverVersionId }] }, applicationId), false);
  assert.equal(isSourceSelectionView({ ...view, sources: [hiddenCover, resume, resume] }, applicationId), false);
  assert.equal(sourceDownloadPath("https://evil.example/file"), null);
});
