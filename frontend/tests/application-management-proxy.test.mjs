import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import process from "node:process";
import { isApplicationEditRequest } from "../src/lib/application-edit-request.ts";
import { proxyBackend } from "../src/lib/backend-proxy.ts";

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

const applicationId = "12345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies application PUT, trash DELETE, restore POST, and canonical trash list with security headers", async () => {
  const trashPath = "/api/applications/trash?page=0&size=20";
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "PUT" || options.method === "POST" || options.method === "DELETE") {
      assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    }
    if (options.method === "PUT") {
      assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}`);
      return globalThis.Response.json({ id: applicationId, revision: 1 });
    }
    if (options.method === "DELETE") {
      assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}?revision=9223372036854775807`);
      return new globalThis.Response(null, { status: 204 });
    }
    if (options.method === "POST") {
      assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}/restore`);
      return globalThis.Response.json({ id: applicationId, revision: 2 });
    }
    assert.equal(String(url), `http://localhost:8080${trashPath}`);
    return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}`,
    )).status, 200);
    const deleted = await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}?revision=9223372036854775807`, "DELETE"),
      `/api/applications/${applicationId}?revision=9223372036854775807`,
    );
    assert.equal(deleted.status, 204);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/restore`, "POST", "http://localhost:3000", JSON.stringify({ revision: 1 })),
      `/api/applications/${applicationId}/restore`,
    )).status, 200);
    assert.equal((await proxyBackend(jsonRequest(trashPath), trashPath)).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}`, "PUT", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}`,
    )).status, 403);
  });
});

test("rejects trash as a generic UUID, loose methods, and non-canonical management queries", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      ["/api/applications/trash", "GET"],
      ["/api/applications/trash?page=0&size=20&ownerId=1", "GET"],
      ["/api/applications/trash?size=20&page=0", "GET"],
      ["/api/applications/trash", "POST"],
      [`/api/applications/${applicationId}?revision=1`, "GET"],
      [`/api/applications/${applicationId}?revision=1`, "PUT"],
      [`/api/applications/${applicationId}`, "DELETE"],
      [`/api/applications/${applicationId}?revision=-1`, "DELETE"],
      [`/api/applications/${applicationId}?revision=1&page=0`, "DELETE"],
      [`/api/applications/${applicationId}/restore?revision=1`, "POST"],
      [`/api/applications/${applicationId}/restore`, "GET"],
      ["/api/applications/not-a-uuid", "PUT"],
      ["/api/applications/trash/restore", "POST"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(jsonRequest(path, method, "http://localhost:3000", method === "GET" || method === "DELETE" ? undefined : "{}"), path)).status, 404, `${method} ${path}`);
    }
  });
});

function jsonWithEscapedUnicode(value) {
  return JSON.stringify(value).replace(/[\u0080-\uffff]/g, char =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

test("keeps a large edited application within the existing application response limit", async () => {
  const longField = "가".repeat(19990);
  const detail = { id: applicationId, jobDescription: longField, qualifications: longField, memo: "나".repeat(9990) };
  const encodedLength = new globalThis.TextEncoder().encode(JSON.stringify(detail)).length;
  assert.equal(encodedLength, Buffer.byteLength(JSON.stringify(detail)));
  assert.ok(encodedLength < 262144);
  assert.ok(encodedLength <= 1048576);
  await withUpstream(async () => globalThis.Response.json(detail), async () => {
    const path = `/api/applications/${applicationId}`;
    const response = await proxyBackend(jsonRequest(path, "PUT", "http://localhost:3000", "{}"), path);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).jobDescription, longField);
  });
});

test("allows a valid escaped-unicode application PUT up to 1MiB and keeps other write limits", async () => {
  const payload = {
    revision: 1,
    companyName: "가".repeat(200),
    postingTitle: "나".repeat(300),
    sourceUrl: "https://example.com/jobs/1",
    jobDescription: "다".repeat(20000),
    qualifications: "라".repeat(20000),
    memo: "마".repeat(10000),
    deadline: { kind: "UNKNOWN" },
  };
  const escaped = jsonWithEscapedUnicode(payload);
  const escapedBytes = Buffer.byteLength(escaped);
  const decoded = JSON.parse(escaped);
  assert.ok(escapedBytes > 262144);
  assert.ok(escapedBytes <= 1048576);
  assert.equal(isApplicationEditRequest(decoded), true);
  assert.equal(decoded.jobDescription, payload.jobDescription);
  const putPath = `/api/applications/${applicationId}`;
  await withUpstream(async (_url, options) => {
    assert.equal(options.method, "PUT");
    assert.equal(Buffer.byteLength(String(options.body)), escapedBytes);
    assert.equal(JSON.parse(String(options.body)).memo, payload.memo);
    return globalThis.Response.json({ id: applicationId, revision: 2 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(putPath, "PUT", "http://localhost:3000", escaped),
      putPath,
    )).status, 200);
  });
  await withUpstream(async (_url, options) => {
    assert.equal(Buffer.byteLength(String(options.body)), 1048576);
    return globalThis.Response.json({ id: applicationId, revision: 2 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(putPath, "PUT", "http://localhost:3000", "x".repeat(1048576)),
      putPath,
    )).status, 200);
  });
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(putPath, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      putPath,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest("/api/applications", "POST", "http://localhost:3000", "x".repeat(262145)),
      "/api/applications",
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/restore`, "POST", "http://localhost:3000", "x".repeat(262145)),
      `/api/applications/${applicationId}/restore`,
    )).status, 413);
  });
});
