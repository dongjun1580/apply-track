import { test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { TextDecoder } from "node:util";
import { proxyFileDownload, proxyFileUpload } from "../src/lib/file-proxy.ts";
import { isFileInfo } from "../src/lib/document-response.ts";

const fileId = "12345678-1234-1234-1234-123456789012";

test("streams a private capture attachment while keeping images out of document JSON validation", async () => {
  assert.equal(isFileInfo({ id: fileId, originalName: "capture.png", mediaType: "image/png", size: 4,
    createdAt: "2026-12-21T00:00:00Z" }), false);
  const bytes = new Uint8Array([137, 80, 78, 71]);
  await withUpstream(async () => new globalThis.Response(bytes, { headers: {
    "content-type": "image/png", "content-length": "4", "content-disposition": "attachment; filename=capture.png",
  } }), async () => {
    const response = await proxyFileDownload(new globalThis.Request(`http://localhost:3000/api/files/${fileId}`), fileId);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  });
});

async function withUpstream(fetchResponse, check) {
  const previousFetch = globalThis.fetch;
  const previousOrigin = process.env.FRONTEND_URL;
  const previousBackend = process.env.BACKEND_URL;
  process.env.FRONTEND_URL = "http://localhost:3000";
  process.env.BACKEND_URL = "http://localhost:8080";
  globalThis.fetch = fetchResponse;
  try { await check(); }
  finally {
    globalThis.fetch = previousFetch;
    if (previousOrigin === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousOrigin;
    if (previousBackend === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = previousBackend;
  }
}

async function consume(body) {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

function uploadRequest({ origin = "http://localhost:3000", body = "multipart-bytes", contentType = "multipart/form-data; boundary=abc", contentLength } = {}) {
  const headers = {
    origin,
    cookie: "JSESSIONID=synthetic",
    "x-csrf-token": "synthetic-token",
    "content-type": contentType,
  };
  if (contentLength) headers["content-length"] = contentLength;
  return new globalThis.Request("http://0.0.0.0:3000/api/files", { method: "POST", body, headers });
}

test("streams multipart uploads to the fixed backend files route and preserves cookies and CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(String(url), "http://localhost:8080/api/files");
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "manual");
    assert.equal(options.duplex, "half");
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    assert.match(options.headers.get("content-type"), /multipart\/form-data/);
    assert.equal(new TextDecoder().decode(await consume(options.body)), "multipart-bytes");
    return globalThis.Response.json({
      id: fileId, originalName: "resume.pdf", mediaType: "application/pdf", size: 12, createdAt: "2026-12-20T01:00:00Z",
    }, { status: 201 });
  }, async () => {
    const response = await proxyFileUpload(uploadRequest());
    assert.equal(response.status, 201);
    assert.equal((await response.json()).id, fileId);
  });
});

test("rejects foreign origins, non-multipart bodies, and oversized uploads before trusting the backend", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyFileUpload(uploadRequest({ origin: "https://foreign.example" }))).status, 403);
    assert.equal((await proxyFileUpload(uploadRequest({ contentType: "application/json" }))).status, 400);
    assert.equal((await proxyFileUpload(uploadRequest({ contentLength: String(11 * 1024 * 1024 + 1) }))).status, 413);
  });
});

test("caps streamed upload bodies at 11MiB and passes bounded backend error codes", async () => {
  await withUpstream(async (_url, options) => {
    await consume(options.body);
    return globalThis.Response.json({ code: "UPLOAD_IN_PROGRESS", detail: "busy" }, { status: 409 });
  }, async () => {
    const oversized = await proxyFileUpload(uploadRequest({ body: "x".repeat(11 * 1024 * 1024 + 1) }));
    assert.equal(oversized.status, 413);
    const conflict = await proxyFileUpload(uploadRequest());
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json()).code, "UPLOAD_IN_PROGRESS");
  });
});

test("downloads only UUID files after checking MIME, length, and attachment headers", async () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  await withUpstream(async (url, options) => {
    assert.equal(String(url), `http://localhost:8080/api/files/${fileId}`);
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    return new globalThis.Response(pdf, {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-length": String(pdf.byteLength),
        "content-disposition": "attachment; filename=\"resume.pdf\"",
        "set-cookie": "JSESSIONID=synthetic; Path=/",
        "x-internal-path": "/secret/storage",
      },
    });
  }, async () => {
    const request = new globalThis.Request(`http://0.0.0.0:3000/api/files/${fileId}`, {
      headers: { cookie: "JSESSIONID=synthetic" },
    });
    const response = await proxyFileDownload(request, fileId);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.match(response.headers.get("content-disposition") ?? "", /attachment/);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-internal-path"), null);
    assert.match(response.headers.get("set-cookie") ?? "", /JSESSIONID=synthetic/);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), pdf);
    assert.equal((await proxyFileDownload(request, "not-a-uuid")).status, 404);
  });
});

test("rejects unsafe download responses and does not follow redirects", async () => {
  await withUpstream(async () => new globalThis.Response("nope", {
    status: 200,
    headers: { "content-type": "text/html", "content-disposition": "attachment; filename=\"x.html\"" },
  }), async () => {
    const request = new globalThis.Request(`http://0.0.0.0:3000/api/files/${fileId}`);
    assert.equal((await proxyFileDownload(request, fileId)).status, 502);
  });
  await withUpstream(async () => new globalThis.Response("pdf", {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-length": "10485761",
      "content-disposition": "attachment; filename=\"resume.pdf\"",
    },
  }), async () => {
    const request = new globalThis.Request(`http://0.0.0.0:3000/api/files/${fileId}`);
    assert.equal((await proxyFileDownload(request, fileId)).status, 502);
  });
  await withUpstream(async () => new globalThis.Response(null, { status: 302, headers: { location: "http://evil.example/file" } }), async () => {
    const request = new globalThis.Request(`http://0.0.0.0:3000/api/files/${fileId}`);
    assert.equal((await proxyFileDownload(request, fileId)).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({ code: "FILE_NOT_FOUND", detail: "missing" }, { status: 404 }), async () => {
    const request = new globalThis.Request(`http://0.0.0.0:3000/api/files/${fileId}`);
    const response = await proxyFileDownload(request, fileId);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).code, "FILE_NOT_FOUND");
  });
});

test("requires an attachment and explicit bounded length, and rejects truncated or oversized streams", async () => {
  const request = new globalThis.Request(`http://localhost:3000/api/files/${fileId}`);
  for (const headers of [
    { "content-disposition": "inline; filename=attachment.pdf", "content-length": "3" },
    { "content-disposition": "attachment; filename=x.pdf" },
  ]) {
    await withUpstream(async () => new globalThis.Response("pdf", { headers: { "content-type": "application/pdf", ...headers } }), async () => {
      assert.equal((await proxyFileDownload(request, fileId)).status, 502);
    });
  }
  for (const length of ["2", "4"]) {
    await withUpstream(async () => new globalThis.Response("pdf", { headers: {
      "content-type": "application/pdf", "content-disposition": "attachment; filename=x.pdf", "content-length": length,
    } }), async () => {
      const response = await proxyFileDownload(request, fileId);
      assert.equal(response.status, 200);
      await assert.rejects(response.arrayBuffer());
    });
  }
});
