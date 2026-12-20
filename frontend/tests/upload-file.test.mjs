import { test } from "node:test";
import assert from "node:assert/strict";
import { File } from "node:buffer";
import { uploadBrowserFile } from "../src/lib/upload-file.ts";
import { nextUploadAttempt } from "../src/lib/file-selection.ts";

const pdf = new File(["%PDF-1.7 synthetic"], "resume.pdf", { type: "application/pdf", lastModified: 1 });
const fileInfo = { id: "12345678-1234-1234-1234-123456789012", originalName: pdf.name,
  mediaType: pdf.type, size: pdf.size, createdAt: "2026-12-20T00:00:00Z" };
const signal = () => new globalThis.AbortController().signal;

test("lost upload responses retry the same command and successful uploads survive metadata retries", async () => {
  const previous = globalThis.fetch;
  const keys = [];
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    if (url === "/api/auth/csrf") return globalThis.Response.json({ token: "synthetic", headerName: "X-CSRF-TOKEN" });
    assert.equal(url, "/api/files");
    assert.equal(options.headers["X-CSRF-TOKEN"], "synthetic");
    keys.push(options.body.get("requestId"));
    calls += 1;
    if (calls === 1) throw new Error("response lost after upload");
    return globalThis.Response.json(fileInfo, { status: 201 });
  };
  try {
    const attempt = nextUploadAttempt(null, pdf, () => "22345678-1234-1234-1234-123456789012");
    const lost = await uploadBrowserFile(pdf, attempt, signal());
    assert.equal(lost.ok, false);
    const recovered = await uploadBrowserFile(pdf, lost.attempt, signal());
    assert.equal(recovered.ok, true);
    assert.deepEqual(keys, [attempt.requestId, attempt.requestId]);
    const reused = await uploadBrowserFile(pdf, recovered.attempt, signal());
    assert.equal(reused.ok, true);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = previous; }
});

test("in-progress uploads keep their key, failed reservations start a new attempt, and malformed success stays a failure", async () => {
  const previous = globalThis.fetch;
  let code = "UPLOAD_IN_PROGRESS";
  globalThis.fetch = async url => url === "/api/auth/csrf"
    ? globalThis.Response.json({ token: "synthetic", headerName: "X-CSRF-TOKEN" })
    : code === "MALFORMED" ? globalThis.Response.json({ id: fileInfo.id }, { status: 201 })
      : globalThis.Response.json({ code }, { status: 409 });
  try {
    const attempt = nextUploadAttempt(null, pdf, () => "22345678-1234-1234-1234-123456789012");
    const busy = await uploadBrowserFile(pdf, attempt, signal());
    assert.equal(busy.ok, false);
    assert.equal(busy.retryLater, true);
    assert.equal(nextUploadAttempt(busy.attempt, pdf, () => assert.fail()).requestId, attempt.requestId);
    code = "UPLOAD_FAILED";
    const failed = await uploadBrowserFile(pdf, attempt, signal());
    const renewed = nextUploadAttempt(failed.attempt, pdf, () => "32345678-1234-1234-1234-123456789012");
    assert.notEqual(renewed.requestId, attempt.requestId);
    code = "MALFORMED";
    assert.equal((await uploadBrowserFile(pdf, renewed, signal())).ok, false);
  } finally { globalThis.fetch = previous; }
});
