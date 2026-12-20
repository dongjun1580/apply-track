import { test } from "node:test";
import assert from "node:assert/strict";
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

test("accepts thirty full Korean prompts within the preparation JSON bound", async () => {
  const path = `/api/applications/${applicationId}/preparation/questions`;
  const body = JSON.stringify({ revision: 0, questions: Array.from({ length: 30 }, (_, index) => ({
    id: `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
    prompt: "가".repeat(5000), limitValue: null, limitUnit: "UNKNOWN", spacePolicy: "UNKNOWN", confirmed: false,
  })) });
  assert.ok(globalThis.Buffer.byteLength(body) > 262144);
  assert.ok(globalThis.Buffer.byteLength(body) < 1048576);
  await withUpstream(async (_url, options) => {
    assert.equal(options.body, body);
    return globalThis.Response.json({ accepted: true });
  }, async () => {
    const response = await proxyBackend(jsonRequest(path, "PUT", "http://localhost:3000", body), path);
    assert.equal(response.status, 200);
  });
});

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies preparation GET, capture POST, capture DELETE, and question PUT with origin and CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "POST" || options.method === "PUT" || options.method === "DELETE") {
      assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    }
    if (options.method === "PUT") {
      assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}/preparation/questions`);
      assert.equal(options.body, JSON.stringify({ revision: 1, questions: [] }));
      return globalThis.Response.json({ applicationId, revision: 2 });
    }
    if (options.method === "POST") return globalThis.Response.json({ captureId }, { status: 201 });
    if (options.method === "DELETE") {
      assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}/preparation/captures/${captureId}?revision=1`);
      return globalThis.Response.json({ applicationId, revision: 2 });
    }
    return globalThis.Response.json({ applicationId, revision: 0, captures: [], questions: [] });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation`),
      `/api/applications/${applicationId}/preparation`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/captures`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/preparation/captures`,
    )).status, 201);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/questions`, "PUT", "http://localhost:3000", JSON.stringify({ revision: 1, questions: [] })),
      `/api/applications/${applicationId}/preparation/questions`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/captures/${captureId}?revision=1`, "DELETE"),
      `/api/applications/${applicationId}/preparation/captures/${captureId}?revision=1`,
    )).status, 200);
  });
});

test("rejects foreign origins, oversized preparation writes, and paths outside the fixed allowlist", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const putPath = `/api/applications/${applicationId}/preparation/questions`;
    assert.equal((await proxyBackend(jsonRequest(putPath, "PUT", "https://foreign.example", "{}"), putPath)).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/captures`, "POST", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/preparation/captures`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/captures/${captureId}?revision=1`, "DELETE", "https://foreign.example"),
      `/api/applications/${applicationId}/preparation/captures/${captureId}?revision=1`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(putPath, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      putPath,
    )).status, 413);
    const invalid = [
      [`/api/applications/${applicationId}/preparation`, "PUT"],
      [`/api/applications/${applicationId}/preparation/captures`, "GET"],
      [`/api/applications/${applicationId}/preparation/questions`, "POST"],
      [`/api/applications/${applicationId}/preparation/captures/${captureId}`, "DELETE"],
      [`/api/applications/${applicationId}/preparation/captures/${captureId}?revision=-1`, "DELETE"],
      [`/api/applications/not-a-uuid/preparation`, "GET"],
      [`/api/applications/${applicationId}/preparation/extra`, "GET"],
      ["/api/documents", "PUT"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(jsonRequest(path, method, "http://localhost:3000", method === "GET" || method === "DELETE" ? undefined : "{}"), path)).status, 404);
    }
  });
});

test("keeps existing POST origin checks and small extraction body limits", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const extraction = new globalThis.Request("http://0.0.0.0:3000/api/job-extractions", {
      method: "POST", body: "{}",
      headers: { origin: "https://foreign.example", cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" },
    });
    assert.equal((await proxyBackend(extraction, "/api/job-extractions")).status, 403);
    const oversized = new globalThis.Request("http://0.0.0.0:3000/api/job-extractions", {
      method: "POST", body: "x".repeat(8193),
      headers: { origin: "http://localhost:3000", cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" },
    });
    assert.equal((await proxyBackend(oversized, "/api/job-extractions")).status, 413);
  });
});
