import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FILE_ACCEPT, keepUploadForRetry, markUploadFailed, nextUploadAttempt, rememberUploadedFile, validateSelectedFile,
} from "../src/lib/file-selection.ts";

const pdf = { name: "resume.pdf", size: 10485760, type: "application/pdf", lastModified: 10 };
const docx = { name: "cover.docx", size: 2048, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", lastModified: 11 };
const uploaded = {
  id: "12345678-1234-1234-1234-123456789012",
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 10485760,
  createdAt: "2026-12-20T01:00:00Z",
};

test("accepts PDF and DOCX within 10MiB and exposes matching accept attributes", () => {
  assert.equal(validateSelectedFile(pdf), null);
  assert.equal(validateSelectedFile(docx), null);
  assert.equal(validateSelectedFile({ ...docx, type: "application/octet-stream" }), null);
  assert.equal(validateSelectedFile({ ...docx, type: "application/zip" }), null);
  assert.match(FILE_ACCEPT, /\.pdf/);
  assert.match(FILE_ACCEPT, /\.docx/);
  assert.match(FILE_ACCEPT, /application\/pdf/);
});

test("rejects empty, oversized, and unsupported files before upload", () => {
  assert.match(validateSelectedFile({ ...pdf, size: 0 }) ?? "", /빈 파일/);
  assert.match(validateSelectedFile({ ...pdf, size: 10485761 }) ?? "", /10MB/);
  assert.match(validateSelectedFile({ name: "notes.txt", size: 10, type: "text/plain" }) ?? "", /PDF 또는 DOCX/);
  assert.match(validateSelectedFile({ ...pdf, type: "image/png" }) ?? "", /PDF/);
});

test("reuses the upload key for the same file retry and issues a new key after selection change or UPLOAD_FAILED", () => {
  const first = nextUploadAttempt(null, pdf, () => "upload-1");
  assert.equal(nextUploadAttempt(first, pdf, () => assert.fail("must retain id")).requestId, "upload-1");
  const retried = keepUploadForRetry(first);
  assert.equal(nextUploadAttempt(retried, pdf, () => assert.fail("in progress keeps key")).requestId, "upload-1");
  const changed = nextUploadAttempt(first, { ...pdf, lastModified: 99 }, () => "upload-2");
  assert.equal(changed.requestId, "upload-2");
  assert.equal(changed.uploaded, null);
  const failed = markUploadFailed(first);
  assert.equal(nextUploadAttempt(failed, pdf, () => "upload-3").requestId, "upload-3");
});

test("keeps a successful FileInfo when later metadata work can fail", () => {
  const first = nextUploadAttempt(null, pdf, () => "upload-1");
  const stored = rememberUploadedFile(first, uploaded);
  const retry = nextUploadAttempt(stored, pdf, () => assert.fail("uploaded file keeps key"));
  assert.equal(retry.uploaded?.id, uploaded.id);
  assert.equal(retry.requestId, "upload-1");
});
