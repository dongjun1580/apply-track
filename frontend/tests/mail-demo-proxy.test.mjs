import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyBackend } from "../src/lib/backend-proxy.ts";

const origin = new globalThis.URL(globalThis.process.env.FRONTEND_URL ?? "http://localhost:3000").origin;
const api = "/api/mail-demo";
function request(path, method, body, source = origin) {
  return proxyBackend(new globalThis.Request(origin + path, {
    method, body, headers: { origin: source, "X-CSRF-TOKEN": "synthetic" },
  }), path);
}

test("mail demo forwards only allowed methods and no mail body", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url.pathname, options.method, options.headers.get("X-CSRF-TOKEN")]);
    return globalThis.Response.json({ connected: false, failed: false, messages: [], lastSuccessAt: null });
  });
  for (const suffix of ["", "/connect", "/sync", "/fail", "/disconnect", "/messages/1/review", "/messages/2/ignore"]) {
    const method = suffix ? "POST" : "GET";
    assert.equal((await request(api + suffix, method)).status, 200);
    assert.deepEqual(calls.at(-1), [api + suffix, method, "synthetic"]);
  }
  assert.equal((await request(api + "/sync", "POST", "private")).status, 400);
  assert.equal((await request(api + "/sync", "POST", undefined, "https://example.invalid")).status, 403);
  for (const [suffix, method] of [["", "POST"], ["/connect", "GET"], ["/messages/../review", "POST"],
    ["/messages/1/review?x=1", "POST"], ["/sync", "DELETE"], ["/messages/1/apply", "POST"]]) {
    assert.equal((await request(api + suffix, method)).status, 404);
  }
  assert.equal(calls.length, 7);
});
