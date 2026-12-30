import { test } from "node:test";
import assert from "node:assert/strict";
import { proxyBackend } from "../src/lib/backend-proxy.ts";

test("gmail proxy limits routes, bodies and upstream data", async t => {
  const origin = new globalThis.URL(globalThis.process.env.FRONTEND_URL ?? "http://localhost:3000").origin;
  const request = (action, method = "POST", body, source = origin) => {
    const path = "/api/gmail/" + action;
    return proxyBackend(new globalThis.Request(origin + path, {
      method, body, headers: { origin: source, "X-CSRF-TOKEN": "synthetic" },
    }), path);
  };
  let data = { enabled: true, connected: false };
  let status = 200;
  const upstream = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.headers.get("X-CSRF-TOKEN"), "synthetic");
    return globalThis.Response.json(data, { status });
  });
  for (const route of ["callback", "status", "connect?x=1", "unknown"]) assert.equal((await request(route)).status, 404);
  assert.equal((await request("connect", "GET")).status, 404);
  assert.equal((await request("connect", "POST", "extra")).status, 400);
  assert.equal((await request("disconnect", "POST", undefined, "https://example.invalid")).status, 403);
  assert.equal(upstream.mock.callCount(), 0);
  assert.deepEqual(await (await request("status", "GET")).json(), data);
  assert.equal((await request("disconnect")).status, 200);
  data = { ...data, access_token: "synthetic" };
  assert.equal((await request("status", "GET")).status, 502);
  data = { authorizationUrl: "https://example.invalid/" };
  assert.equal((await request("connect")).status, 502);
  status = 403;
  assert.deepEqual(await (await request("connect")).json(), { code: "GMAIL_UNAVAILABLE" });
});
