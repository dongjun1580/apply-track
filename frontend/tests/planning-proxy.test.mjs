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
const scheduleId = "22345678-1234-1234-1234-123456789012";
const taskId = "32345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies schedule, task, and upcoming paths with CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "PUT" || options.method === "POST" || options.method === "DELETE") {
      assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    }
    if (String(url).includes("/schedules?") && options.method === "GET") {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    if (String(url).includes("/tasks?") && options.method === "GET") {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    if (String(url).includes("/api/schedules/upcoming") && options.method === "GET") {
      return globalThis.Response.json({ items: [], asOf: "2026-12-21T09:00:00Z" });
    }
    if (String(url).endsWith("/schedules") && options.method === "POST") {
      return globalThis.Response.json({ id: scheduleId, applicationId }, { status: 201 });
    }
    if (String(url).endsWith("/tasks") && options.method === "POST") {
      return globalThis.Response.json({ id: taskId, applicationId }, { status: 201 });
    }
    if (String(url).includes("?revision=") && options.method === "DELETE") {
      return new globalThis.Response(null, { status: 204 });
    }
    return globalThis.Response.json({ id: scheduleId, applicationId, revision: 1 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/schedules?page=0&size=20`),
      `/api/applications/${applicationId}/schedules?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/tasks?page=0&size=20`),
      `/api/applications/${applicationId}/tasks?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest("/api/schedules/upcoming?size=5"),
      "/api/schedules/upcoming?size=5",
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/schedules`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/schedules`,
    )).status, 201);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/tasks`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/tasks`,
    )).status, 201);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/schedules/${scheduleId}`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/schedules/${scheduleId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/tasks/${taskId}`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/tasks/${taskId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/schedules/${scheduleId}?revision=9223372036854775807`, "DELETE"),
      `/api/applications/${applicationId}/schedules/${scheduleId}?revision=9223372036854775807`,
    )).status, 204);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/tasks/${taskId}?revision=0`, "DELETE"),
      `/api/applications/${applicationId}/tasks/${taskId}?revision=0`,
    )).status, 204);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/schedules`, "POST", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/schedules`,
    )).status, 403);
  });
});

test("rejects loose planning methods, UUID mistakes, and non-canonical queries", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      [`/api/applications/${applicationId}/schedules`, "GET"],
      [`/api/applications/${applicationId}/schedules?size=20&page=0`, "GET"],
      [`/api/applications/${applicationId}/schedules?page=0&size=20&ownerId=1`, "GET"],
      [`/api/applications/${applicationId}/schedules?page=0&size=0`, "GET"],
      [`/api/applications/${applicationId}/schedules`, "PUT"],
      [`/api/applications/${applicationId}/tasks`, "GET"],
      [`/api/applications/${applicationId}/tasks/${taskId}`, "GET"],
      [`/api/applications/${applicationId}/schedules/${scheduleId}`, "DELETE"],
      [`/api/applications/${applicationId}/schedules/${scheduleId}?revision=-1`, "DELETE"],
      [`/api/applications/${applicationId}/tasks/${taskId}?revision=1&page=0`, "DELETE"],
      ["/api/schedules/upcoming", "GET"],
      ["/api/schedules/upcoming?size=21", "GET"],
      ["/api/schedules/upcoming?size=5&page=0", "GET"],
      ["/api/applications/not-a-uuid/schedules?page=0&size=20", "GET"],
      [`/api/applications/${applicationId}/schedules/not-a-uuid`, "PUT"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(
        jsonRequest(path, method, "http://localhost:3000", method === "GET" || method === "DELETE" ? undefined : "{}"),
        path,
      )).status, 404, `${method} ${path}`);
    }
  });
});

test("allows planning writes up to 1MiB and keeps existing application limits", async () => {
  const schedulePost = `/api/applications/${applicationId}/schedules`;
  const taskPut = `/api/applications/${applicationId}/tasks/${taskId}`;
  await withUpstream(async (_url, options) => {
    assert.equal(Buffer.byteLength(String(options.body)), 1048576);
    return globalThis.Response.json({ applicationId, revision: 1 });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(schedulePost, "POST", "http://localhost:3000", "x".repeat(1048576)),
      schedulePost,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(taskPut, "PUT", "http://localhost:3000", "x".repeat(1048576)),
      taskPut,
    )).status, 200);
  });
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(schedulePost, "POST", "http://localhost:3000", "x".repeat(1048577)),
      schedulePost,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(taskPut, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      taskPut,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest("/api/applications", "POST", "http://localhost:3000", "x".repeat(262145)),
      "/api/applications",
    )).status, 413);
  });
});

test("keeps a planning response within 1MiB and rejects a larger body", async () => {
  const path = `/api/applications/${applicationId}/schedules?page=0&size=20`;
  const detail = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, note: "가".repeat(1000) };
  assert.ok(Buffer.byteLength(JSON.stringify(detail)) < 1048576);
  await withUpstream(async () => globalThis.Response.json(detail), async () => {
    const response = await proxyBackend(jsonRequest(path), path);
    assert.equal(response.status, 200);
  });
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(400000) }), async () => {
    const response = await proxyBackend(jsonRequest(path), path);
    assert.equal(response.status, 502);
  });
  const upcoming = "/api/schedules/upcoming?size=5";
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(400000) }), async () => {
    const response = await proxyBackend(jsonRequest(upcoming), upcoming);
    assert.equal(response.status, 502);
  });
});
