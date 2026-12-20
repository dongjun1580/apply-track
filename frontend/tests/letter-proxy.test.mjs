import { test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { Buffer } from "node:buffer";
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
const letterId = "22345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

test("proxies source GET/PUT and letter list, create, detail, and answer paths with origin and CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "POST" || options.method === "PUT") {
      assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    }
    if (String(url).endsWith("/preparation/sources") && options.method === "PUT") {
      return globalThis.Response.json({ applicationId, revision: 2, sources: [] });
    }
    if (String(url).endsWith("/letters") && options.method === "POST") {
      return globalThis.Response.json({ id: letterId, applicationId }, { status: 201 });
    }
    if (String(url).endsWith("/answers") && options.method === "PUT") {
      return globalThis.Response.json({ id: letterId, applicationId, revision: 2 });
    }
    if (String(url).endsWith("/confirmation") && options.method === "POST") {
      return globalThis.Response.json({ id: letterId, applicationId, status: "CONFIRMED" });
    }
    if (String(url).endsWith("/fork") && options.method === "POST") {
      return globalThis.Response.json({ id: letterId, applicationId, status: "DRAFT" }, { status: 201 });
    }
    if (String(url).includes("/letters?")) {
      return globalThis.Response.json({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    }
    return globalThis.Response.json({ applicationId, revision: 1, sources: [] });
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/sources`),
      `/api/applications/${applicationId}/preparation/sources`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/sources`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/preparation/sources`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters?page=0&size=20`),
      `/api/applications/${applicationId}/letters?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/letters`,
    )).status, 201);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}`),
      `/api/applications/${applicationId}/letters/${letterId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/answers`, "PUT", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/letters/${letterId}/answers`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/confirmation`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/letters/${letterId}/confirmation`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/fork`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/letters/${letterId}/fork`,
    )).status, 201);
  });
});

test("rejects foreign origins, invalid letter pages, and paths outside the fixed allowlist", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const sourcePut = `/api/applications/${applicationId}/preparation/sources`;
    const answersPut = `/api/applications/${applicationId}/letters/${letterId}/answers`;
    assert.equal((await proxyBackend(jsonRequest(sourcePut, "PUT", "https://foreign.example", "{}"), sourcePut)).status, 403);
    assert.equal((await proxyBackend(jsonRequest(answersPut, "PUT", "https://foreign.example", "{}"), answersPut)).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters`, "POST", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/letters`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/confirmation`, "POST", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/letters/${letterId}/confirmation`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/fork`, "POST", "https://foreign.example", "{}"),
      `/api/applications/${applicationId}/letters/${letterId}/fork`,
    )).status, 403);
    const invalid = [
      [`/api/applications/${applicationId}/preparation/sources`, "POST"],
      [`/api/applications/${applicationId}/preparation/sources?revision=1`, "GET"],
      [`/api/applications/${applicationId}/letters?page=0&size=0`, "GET"],
      [`/api/applications/${applicationId}/letters?page=0&size=101`, "GET"],
      [`/api/applications/${applicationId}/letters/${letterId}`, "PUT"],
      [`/api/applications/${applicationId}/letters/${letterId}/answers`, "GET"],
      [`/api/applications/not-a-uuid/letters`, "GET"],
      [`/api/applications/${applicationId}/letters/${letterId}/confirm`, "POST"],
      [`/api/applications/${applicationId}/letters/${letterId}/confirmation`, "GET"],
      [`/api/applications/${applicationId}/letters/${letterId}/confirmation`, "PUT"],
      [`/api/applications/${applicationId}/letters/${letterId}/fork`, "GET"],
      [`/api/applications/${applicationId}/letters/${letterId}/fork`, "PUT"],
      [`/api/applications/${applicationId}/letters/${letterId}/../${letterId}`, "GET"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(
        jsonRequest(path, method, "http://localhost:3000", method === "GET" ? undefined : "{}"),
        path,
      )).status, 404);
    }
  });
});

test("keeps source writes at 1MiB and accepts large Korean letter answers under 8MiB", async () => {
  const sourcePut = `/api/applications/${applicationId}/preparation/sources`;
  const answersPut = `/api/applications/${applicationId}/letters/${letterId}/answers`;
  const answers = Array.from({ length: 30 }, (_, index) => ({
    questionId: `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
    text: "가".repeat(20000),
  }));
  const body = JSON.stringify({ revision: 1, answers });
  assert.ok(Buffer.byteLength(body) > 1048576);
  assert.ok(Buffer.byteLength(body) < 8388608);
  await withUpstream(async (_url, options) => {
    assert.equal(options.body, body);
    return globalThis.Response.json({ accepted: true, answers });
  }, async () => {
    const response = await proxyBackend(jsonRequest(answersPut, "PUT", "http://localhost:3000", body), answersPut);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).answers[0].text.length, 20000);
  });
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(sourcePut, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      sourcePut,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(answersPut, "PUT", "http://localhost:3000", "x".repeat(8388609)),
      answersPut,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/confirmation`, "POST", "http://localhost:3000", "x".repeat(8388609)),
      `/api/applications/${applicationId}/letters/${letterId}/confirmation`,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letters/${letterId}/fork`, "POST", "http://localhost:3000", "x".repeat(8388609)),
      `/api/applications/${applicationId}/letters/${letterId}/fork`,
    )).status, 413);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/preparation/questions`, "PUT", "http://localhost:3000", "x".repeat(1048577)),
      `/api/applications/${applicationId}/preparation/questions`,
    )).status, 413);
  });
});

test("rejects an oversized letter response and keeps existing extraction limits", async () => {
  const detailPath = `/api/applications/${applicationId}/letters/${letterId}`;
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(3000000) }), async () => {
    const response = await proxyBackend(jsonRequest(detailPath), detailPath);
    assert.equal(response.status, 502);
  });
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const oversized = new globalThis.Request("http://0.0.0.0:3000/api/job-extractions", {
      method: "POST", body: "x".repeat(8193),
      headers: { origin: "http://localhost:3000", cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" },
    });
    assert.equal((await proxyBackend(oversized, "/api/job-extractions")).status, 413);
  });
});
