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

const applicationId = "12345678-1234-1234-1234-123456789012";
const captureId = "22345678-1234-1234-1234-123456789012";
const extractionId = "32345678-1234-1234-1234-123456789012";
const requestId = "42345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies capture extraction list, create, job, and preview with CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "POST") assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    if (String(url).includes("/preview?")) return globalThis.Response.json({ extractionId });
    if (String(url).includes("/extractions?") && options.method === "GET") {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    if (String(url).endsWith("/extractions") && options.method === "POST") {
      return globalThis.Response.json({ id: extractionId }, { status: 202 });
    }
    return globalThis.Response.json({ id: extractionId });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/extractions?captureId=${captureId}&page=0&size=20`),
      `/api/applications/${applicationId}/preparation/extractions?captureId=${captureId}&page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(
        `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
        "POST", "http://localhost:3000", JSON.stringify({ requestId, retryOf: null }),
      ),
      `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
    )).status, 202);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/extractions/${extractionId}`),
      `/api/applications/${applicationId}/preparation/extractions/${extractionId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?page=0&size=20`),
      `/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?page=0&size=20`,
    )).status, 200);
  });
});

test("rejects invalid capture extraction methods, queries, bodies, origins, and oversized payloads", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      [`/api/applications/${applicationId}/preparation/extractions?captureId=${captureId}&page=0&size=20`, "POST"],
      [`/api/applications/${applicationId}/preparation/extractions`, "GET"],
      [`/api/applications/${applicationId}/preparation/extractions/${extractionId}`, "POST"],
      [`/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`, "GET"],
      [`/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?page=0&size=51`, "GET"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(
        jsonRequest(path, method, "http://localhost:3000", method === "POST" ? "{}" : undefined), path,
      )).status, 404, path);
    }
    assert.equal((await proxyBackend(
      jsonRequest(
        `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
        "POST", "http://localhost:3000", JSON.stringify({ requestId, extra: true }),
      ),
      `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(
        `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
        "POST", "https://foreign.example", JSON.stringify({ requestId, retryOf: null }),
      ),
      `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(
        `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
        "POST", "http://localhost:3000", "x".repeat(1048577),
      ),
      `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
    )).status, 413);
  });
});

test("rejects oversized capture extraction responses and leaves document extraction paths intact", async () => {
  await withUpstream(async () => new globalThis.Response(Buffer.alloc(1048577, 97), {
    status: 200, headers: { "content-type": "application/json" },
  }), async () => {
    const response = await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/extractions/${extractionId}`),
      `/api/applications/${applicationId}/preparation/extractions/${extractionId}`,
    );
    assert.equal(response.status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({ id: extractionId }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/extractions/${extractionId}`),
      `/api/extractions/${extractionId}`,
    )).status, 200);
  });
});
