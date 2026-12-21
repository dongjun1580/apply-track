import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import process from "node:process";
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

const versionId = "32345678-1234-1234-1234-123456789012";
const extractionId = "42345678-1234-1234-1234-123456789012";
const requestId = "12345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies extraction list, create, job, preview, and review with CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "POST") assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    if (String(url).includes("/preview?")) {
      return globalThis.Response.json({ extractionId });
    }
    if (String(url).includes("/extractions?") && options.method === "GET") {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    if (String(url).endsWith("/extractions") && options.method === "POST") {
      return globalThis.Response.json({ id: extractionId }, { status: 202 });
    }
    if (String(url).endsWith("/review") && options.method === "POST") {
      return globalThis.Response.json({ id: extractionId, reviewed: true });
    }
    return globalThis.Response.json({ id: extractionId });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/document-versions/${versionId}/extractions?page=0&size=20`),
      `/api/document-versions/${versionId}/extractions?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/document-versions/${versionId}/extractions`, "POST", "http://localhost:3000", JSON.stringify({ requestId, retryOf: null })),
      `/api/document-versions/${versionId}/extractions`,
    )).status, 202);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/extractions/${extractionId}`),
      `/api/extractions/${extractionId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/extractions/${extractionId}/preview?page=0&size=20`),
      `/api/extractions/${extractionId}/preview?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/extractions/${extractionId}/review`, "POST", "http://localhost:3000", JSON.stringify({ revision: 0, reviewed: true })),
      `/api/extractions/${extractionId}/review`,
    )).status, 200);
  });
});

test("rejects invalid extraction methods, queries, bodies, and oversized payloads", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      [`/api/document-versions/${versionId}/extractions?page=0&size=20`, "POST"],
      [`/api/document-versions/${versionId}/extractions`, "GET"],
      [`/api/extractions/${extractionId}`, "POST"],
      [`/api/extractions/${extractionId}/preview?page=0&size=20`, "POST"],
      [`/api/extractions/${extractionId}/review`, "GET"],
      ["/api/document-versions/not-a-uuid/extractions?page=0&size=20", "GET"],
      [`/api/document-versions/${versionId}`, "GET"],
      [`/api/extractions/${extractionId}/preview?page=0&size=51`, "GET"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(jsonRequest(path, method, "http://localhost:3000", method === "POST" ? "{}" : undefined), path)).status, 404, path);
    }
    assert.equal((await proxyBackend(
      jsonRequest(`/api/document-versions/${versionId}/extractions`, "POST", "http://localhost:3000", JSON.stringify({ requestId, extra: true })),
      `/api/document-versions/${versionId}/extractions`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/document-versions/${versionId}/extractions`, "POST", "https://foreign.example", JSON.stringify({ requestId, retryOf: null })),
      `/api/document-versions/${versionId}/extractions`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/document-versions/${versionId}/extractions`, "POST", "http://localhost:3000", "x".repeat(1048577)),
      `/api/document-versions/${versionId}/extractions`,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest("/api/documents", "POST", "http://localhost:3000", "x".repeat(262145)),
      "/api/documents",
    )).status, 413);
  });
});

test("rejects oversized extraction responses without changing older limits", async () => {
  await withUpstream(async () => new globalThis.Response(Buffer.alloc(1048577, 97), {
    status: 200, headers: { "content-type": "application/json" },
  }), async () => {
    const response = await proxyBackend(
      jsonRequest(`/api/extractions/${extractionId}`),
      `/api/extractions/${extractionId}`,
    );
    assert.equal(response.status, 502);
  });
});
