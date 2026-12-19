import { test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { proxyBackend } from "../src/lib/backend-proxy.ts";

async function withUpstream(fetchResponse, check) {
  const previousFetch = globalThis.fetch;
  const previousOrigin = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = "http://localhost:3000";
  globalThis.fetch = fetchResponse;
  try { await check(); }
  finally {
    globalThis.fetch = previousFetch;
    if (previousOrigin === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousOrigin;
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
