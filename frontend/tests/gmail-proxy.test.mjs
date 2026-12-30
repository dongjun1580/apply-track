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
  let data = { enabled: true, connected: false, expiresAt: null };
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
  data = { enabled: true, connected: true, expiresAt: "2026-12-31T01:54:00.123456789Z" };
  assert.deepEqual(await (await request("status", "GET")).json(), data);
  data = { enabled: true, connected: true, expiresAt: null };
  assert.equal((await request("status", "GET")).status, 502);
  data = { enabled: false, connected: true, expiresAt: "2026-12-31T01:54:00.123456789Z" };
  assert.equal((await request("status", "GET")).status, 502);
  data = { enabled: true, connected: false, expiresAt: "2026-12-31T01:54:00.123456789Z" };
  assert.equal((await request("status", "GET")).status, 502);
  data = { enabled: true, connected: false };
  assert.equal((await request("status", "GET")).status, 502);
  data = { authorizationUrl: "https://example.invalid/" };
  assert.equal((await request("connect")).status, 502);
  data = { failed:false, hasMore:false, lastSuccessAt:null, messages:[] };
  assert.equal((await request("inbox", "GET")).status, 200);
  for (const action of ["sync", "messages/ab_1/ignore", "messages/ab_1/unlink/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "messages/ab_1/link/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]) {
    assert.equal((await request(action)).status, 200);
    assert.equal((await request(action, "GET")).status, 404);
    assert.equal((await request(action, "POST", "unexpected")).status, 400);
  }
  const company = "company/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  assert.equal((await request(company, "GET")).status, 404);
  assert.equal((await request(company, "POST", "test")).status, 400);
  const message = { id:"m", subject:"test", result:"UNKNOWN", applicationId:null, ignored:false };
  const inbox = { ...data, messages:[message] };
  data = { inbox, more:false, ids:["m"] };
  assert.deepEqual(await (await request(company)).json(), data);
  for (const extra of [{ ids:["m","m"] }, { ids:["absent"] }, { raw:"test" }, { more:1 },
    { inbox:{ ...inbox, messages:[{ ...message, ignored:true }] } },
    { inbox:{ ...inbox, messages:[{ ...message, applicationId:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }] } }]) {
    data = { inbox, more:false, ids:["m"], ...extra };
    assert.equal((await request(company)).status, 502);
  }
  data = { ...inbox, messages:[] };
  assert.equal((await request("messages/a/link/invalid")).status, 404);
  data.snippet = "private";
  assert.equal((await request("inbox", "GET")).status, 502);
  data = { enabled:true, running:false, failures:1, nextCheckAt:"2026-12-30T00:01:02.123456Z" };
  assert.deepEqual(await (await request("auto", "GET")).json(), data);
  assert.equal((await request("auto")).status,404);
  for (const action of ["auto/enable","auto/disable"]) {
    assert.equal((await request(action)).status,200);
    assert.equal((await request(action,"GET")).status,404);
    assert.equal((await request(action,"POST","extra")).status,400);
    assert.equal((await request(action,"POST",undefined,"https://example.invalid")).status,403);
  }
  const valid = data;
  for (const bad of [{ enabled:false },{ failures:-1 },{ failures:1.2 },{ token:"hidden" },{ nextCheckAt:"bad" }]) {
    data = { ...valid, ...bad };
    assert.equal((await request("auto", "GET")).status,502);
  }
  status = 403;
  assert.deepEqual(await (await request("connect")).json(), { code: "GMAIL_UNAVAILABLE" });
});
