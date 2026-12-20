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

function post(origin = "http://localhost:3000", body = "{}") {
  return new globalThis.Request("http://0.0.0.0:3000/api/job-extractions", {
    method: "POST", body,
    headers: { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" },
  });
}

test("uses the trusted browser origin when Next has an internal request URL", async () => {
  await withUpstream(async (_url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    return globalThis.Response.json({ code: "PROVIDER_NOT_CONFIGURED" }, { status: 503 });
  }, async () => {
    const response = await proxyBackend(post(), "/api/job-extractions");
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "PROVIDER_NOT_CONFIGURED");
  });
});

test("rejects foreign origins and oversized requests before calling the backend", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    assert.equal((await proxyBackend(post("https://foreign.example"), "/api/job-extractions")).status, 403);
    assert.equal((await proxyBackend(post("http://localhost:3000", "x".repeat(8193)), "/api/job-extractions")).status, 413);
  });
});

test("preserves empty logout and cookie responses", async () => {
  await withUpstream(async () => new globalThis.Response(null, {
    status: 204, headers: { "set-cookie": "JSESSIONID=; Path=/; Max-Age=0" },
  }), async () => {
    const response = await proxyBackend(post(), "/api/auth/logout");
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
    assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
  });
});

const applicationId = "12345678-1234-1234-1234-123456789012";

function submissionPost(path, origin = "http://localhost:3000") {
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, {
    method: "POST", body: JSON.stringify({ submittedOn: "2026-12-20", revision: 0 }),
    headers: { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token", "content-type": "application/json" },
  });
}

test("proxies only a valid UUID submission POST and keeps cookies, CSRF, and origin checks", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(String(url), `http://localhost:8080/api/applications/${applicationId}/submission`);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    return globalThis.Response.json({ submissionStatus: "SUBMITTED" });
  }, async () => {
    const allowed = await proxyBackend(submissionPost(`/api/applications/${applicationId}/submission`), `/api/applications/${applicationId}/submission`);
    assert.equal(allowed.status, 200);
    assert.equal((await proxyBackend(submissionPost(`/api/applications/${applicationId}/submission`, "https://foreign.example"), `/api/applications/${applicationId}/submission`)).status, 403);
  });
});

test("rejects invalid submission paths before calling the backend", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      `/api/applications/not-a-uuid/submission`,
      `/api/applications/${applicationId}/submission/extra`,
      `/api/applications/${applicationId}/submit`,
      `/api/applications/${applicationId}/submission?retry=1`,
      `/api/applications/${applicationId}/../${applicationId}/submission`,
    ];
    for (const path of invalid) {
      assert.equal((await proxyBackend(submissionPost(path), path)).status, 404);
    }
    const getRequest = new globalThis.Request(`http://0.0.0.0:3000/api/applications/${applicationId}/submission`, { method: "GET" });
    assert.equal((await proxyBackend(getRequest, `/api/applications/${applicationId}/submission`)).status, 404);
  });
});

test("keeps a large confirmed detail and retained posting within the application response limit", async () => {
  const longField = "가".repeat(19990);
  const detail = { id: applicationId, jobDescription: longField, qualifications: longField,
    memo: "나".repeat(9990), submittedPosting: { jobDescription: longField, qualifications: longField } };
  assert.ok(new globalThis.TextEncoder().encode(JSON.stringify(detail)).length > 262144);
  await withUpstream(async () => globalThis.Response.json(detail), async () => {
    const path = `/api/applications/${applicationId}/submission`;
    const response = await proxyBackend(submissionPost(path), path);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).submittedPosting.jobDescription, longField);
  });
});
