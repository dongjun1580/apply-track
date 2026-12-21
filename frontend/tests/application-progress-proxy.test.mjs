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
const stageId = "22345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies progress GET/PUT and stage list, create, edit, and delete with CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "PUT" || options.method === "POST" || options.method === "DELETE") {
      assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    }
    if (String(url).endsWith("/progress") && options.method === "PUT") {
      return globalThis.Response.json({ applicationId, overallStatus: "FINAL_PASSED", revision: 1 });
    }
    if (String(url).endsWith("/progress")) {
      return globalThis.Response.json({ applicationId, overallStatus: "IN_PROGRESS", revision: 0 });
    }
    if (String(url).includes("/stages?") && options.method === "GET") {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    if (String(url).endsWith("/stages") && options.method === "POST") {
      return globalThis.Response.json({ id: stageId, applicationId }, { status: 201 });
    }
    if (String(url).includes(`/stages/${stageId}?revision=`) && options.method === "DELETE") {
      return new globalThis.Response(null, { status: 204 });
    }
    return globalThis.Response.json({ id: stageId, applicationId, revision: 1 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/progress`),
      `/api/applications/${applicationId}/progress`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/progress`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/progress`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/stages?page=0&size=20`),
      `/api/applications/${applicationId}/stages?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/stages`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/stages`,
    )).status, 201);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/stages/${stageId}`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/stages/${stageId}`,
    )).status, 200);
    const deleted = await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/stages/${stageId}?revision=9223372036854775807`, "DELETE"),
      `/api/applications/${applicationId}/stages/${stageId}?revision=9223372036854775807`,
    );
    assert.equal(deleted.status, 204);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/progress`, "PUT", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/progress`,
    )).status, 403);
  });
});

test("rejects loose progress methods, UUID mistakes, and non-canonical stage queries", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      [`/api/applications/${applicationId}/progress?page=0`, "GET"],
      [`/api/applications/${applicationId}/progress`, "POST"],
      [`/api/applications/${applicationId}/progress`, "DELETE"],
      [`/api/applications/${applicationId}/stages`, "GET"],
      [`/api/applications/${applicationId}/stages?size=20&page=0`, "GET"],
      [`/api/applications/${applicationId}/stages?page=0&size=20&ownerId=1`, "GET"],
      [`/api/applications/${applicationId}/stages?page=0&size=0`, "GET"],
      [`/api/applications/${applicationId}/stages`, "PUT"],
      [`/api/applications/${applicationId}/stages/${stageId}`, "GET"],
      [`/api/applications/${applicationId}/stages/${stageId}`, "DELETE"],
      [`/api/applications/${applicationId}/stages/${stageId}?revision=-1`, "DELETE"],
      [`/api/applications/${applicationId}/stages/${stageId}?revision=1&page=0`, "DELETE"],
      ["/api/applications/not-a-uuid/progress", "GET"],
      [`/api/applications/${applicationId}/stages/not-a-uuid`, "PUT"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(
        jsonRequest(path, method, "http://localhost:3000", method === "GET" || method === "DELETE" ? undefined : "{}"),
        path,
      )).status, 404, `${method} ${path}`);
    }
  });
});

test("allows progress writes up to 1MiB and keeps existing application and letter limits", async () => {
  const progressPut = `/api/applications/${applicationId}/progress`;
  const stagePost = `/api/applications/${applicationId}/stages`;
  await withUpstream(async (_url, options) => {
    assert.equal(Buffer.byteLength(String(options.body)), 1048576);
    return globalThis.Response.json({ applicationId, revision: 1 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(progressPut, "PUT", "http://localhost:3000", "x".repeat(1048576)),
      progressPut,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(stagePost, "POST", "http://localhost:3000", "x".repeat(1048576)),
      stagePost,
    )).status, 200);
  });
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(progressPut, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      progressPut,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(stagePost, "POST", "http://localhost:3000", "x".repeat(1048577)),
      stagePost,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}`, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      `/api/applications/${applicationId}`,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest("/api/applications", "POST", "http://localhost:3000", "x".repeat(262145)),
      "/api/applications",
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${stageId}/answers`, "PUT", "http://localhost:3000", "x".repeat(8388609)),
      `/api/applications/${applicationId}/letters/${stageId}/answers`,
    )).status, 413);
  });
});

test("keeps a progress response within 1MiB and rejects a larger body", async () => {
  const path = `/api/applications/${applicationId}/progress`;
  const detail = { applicationId, note: "가".repeat(1000) };
  assert.ok(Buffer.byteLength(JSON.stringify(detail)) < 1048576);
  await withUpstream(async () => globalThis.Response.json(detail), async () => {
    const response = await proxyBackend(jsonRequest(path), path);
    assert.equal(response.status, 200);
  });
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(400000) }), async () => {
    const response = await proxyBackend(jsonRequest(path), path);
    assert.equal(response.status, 502);
  });
});
