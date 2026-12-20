import { test } from "node:test";
import assert from "node:assert/strict";
import { File } from "node:buffer";
import {
  keepCaptureUploadForRetry, markCaptureUploadFailed, nextCaptureUploadAttempt, rememberUploadedCapture,
  uploadBrowserCapture, validateSelectedCapture,
} from "../src/lib/preparation-upload.ts";

const png = new File(["synthetic-png"], "question.png", { type: "image/png", lastModified: 1 });
const jpeg = { name: "question.jpg", size: 2048, type: "image/jpeg", lastModified: 2 };
const uploaded = {
  id: "12345678-1234-1234-1234-123456789012",
  originalName: png.name,
  mediaType: "image/png",
  size: png.size,
  createdAt: "2026-12-20T00:00:00Z",
};
const signal = () => new globalThis.AbortController().signal;

test("accepts PNG and JPEG captures and rejects PDF, WebP, empty, and oversized files", () => {
  assert.equal(validateSelectedCapture(png), null);
  assert.equal(validateSelectedCapture(jpeg), null);
  assert.equal(validateSelectedCapture({ ...jpeg, type: "application/octet-stream" }), null);
  assert.match(validateSelectedCapture({ name: "resume.pdf", size: 10, type: "application/pdf" }) ?? "", /PNG 또는 JPEG/);
  assert.match(validateSelectedCapture({ name: "shot.webp", size: 10, type: "image/webp" }) ?? "", /PNG 또는 JPEG/);
  assert.match(validateSelectedCapture({ ...jpeg, size: 0 }) ?? "", /빈 파일/);
  assert.match(validateSelectedCapture({ ...jpeg, size: 10485761 }) ?? "", /10MB/);
});

test("reuses capture upload keys, issues a new key after file change or UPLOAD_FAILED, and keeps uploaded metadata", () => {
  const first = nextCaptureUploadAttempt(null, png, () => "upload-1");
  assert.equal(nextCaptureUploadAttempt(first, png, () => assert.fail("must retain id")).requestId, "upload-1");
  const retried = keepCaptureUploadForRetry(first);
  assert.equal(nextCaptureUploadAttempt(retried, png, () => assert.fail("in progress keeps key")).requestId, "upload-1");
  const changed = nextCaptureUploadAttempt(first, { ...png, lastModified: 99 }, () => "upload-2");
  assert.equal(changed.requestId, "upload-2");
  const failed = markCaptureUploadFailed(first);
  assert.equal(nextCaptureUploadAttempt(failed, png, () => "upload-3").requestId, "upload-3");
  const stored = rememberUploadedCapture(first, uploaded);
  const retryAttach = nextCaptureUploadAttempt(stored, png, () => assert.fail("uploaded capture keeps key"));
  assert.equal(retryAttach.uploaded?.id, uploaded.id);
  assert.equal(retryAttach.requestId, "upload-1");
});

test("lost capture upload responses retry the same command and successful uploads survive later attach retries", async () => {
  const previous = globalThis.fetch;
  const keys = [];
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    if (url === "/api/auth/csrf") return globalThis.Response.json({ token: "synthetic", headerName: "X-CSRF-TOKEN" });
    assert.equal(url, "/api/files");
    keys.push(options.body.get("requestId"));
    calls += 1;
    if (calls === 1) throw new Error("response lost after upload");
    return globalThis.Response.json(uploaded, { status: 201 });
  };
  try {
    const attempt = nextCaptureUploadAttempt(null, png, () => "22345678-1234-1234-1234-123456789012");
    const lost = await uploadBrowserCapture(png, attempt, signal());
    assert.equal(lost.ok, false);
    const recovered = await uploadBrowserCapture(png, lost.attempt, signal());
    assert.equal(recovered.ok, true);
    assert.deepEqual(keys, [attempt.requestId, attempt.requestId]);
    const reused = await uploadBrowserCapture(png, recovered.attempt, signal());
    assert.equal(reused.ok, true);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = previous; }
});

test("in-progress capture uploads keep their key and PDF success bodies stay a failure", async () => {
  const previous = globalThis.fetch;
  let code = "UPLOAD_IN_PROGRESS";
  globalThis.fetch = async url => url === "/api/auth/csrf"
    ? globalThis.Response.json({ token: "synthetic", headerName: "X-CSRF-TOKEN" })
    : code === "PDF" ? globalThis.Response.json({
      ...uploaded, mediaType: "application/pdf", originalName: "resume.pdf",
    }, { status: 201 })
      : globalThis.Response.json({ code }, { status: 409 });
  try {
    const attempt = nextCaptureUploadAttempt(null, png, () => "22345678-1234-1234-1234-123456789012");
    const busy = await uploadBrowserCapture(png, attempt, signal());
    assert.equal(busy.ok, false);
    assert.equal(busy.retryLater, true);
    assert.equal(nextCaptureUploadAttempt(busy.attempt, png, () => assert.fail()).requestId, attempt.requestId);
    code = "UPLOAD_FAILED";
    const failed = await uploadBrowserCapture(png, attempt, signal());
    const renewed = nextCaptureUploadAttempt(failed.attempt, png, () => "32345678-1234-1234-1234-123456789012");
    assert.notEqual(renewed.requestId, attempt.requestId);
    code = "PDF";
    assert.equal((await uploadBrowserCapture(png, renewed, signal())).ok, false);
  } finally { globalThis.fetch = previous; }
});
