import assert from "node:assert/strict";

const origin = "http://localhost:3000";
const api = origin + "/api/gmail/";
const checks = [
  ["POST", "company/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", 403],
  ["POST", "company/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa?q=test", 404],
  ["POST", "company/invalid", 404],
  ["GET", "auto", 401],
  ["GET", "auto?extra=1", 404],
  ["POST", "auto/enable", 403],
  ["POST", "auto/disable", 403],
  ["POST", "auto/other", 404],
  ["GET", "status", 401],
  ["GET", "inbox", 401],
  ["GET", "inbox?extra=1", 404],
  ["GET", "sync", 404],
  ["POST", "sync", 403],
  ["POST", "messages/mock/ignore", 403],
  ["POST", "messages/mock/unlink/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", 403],
  ["POST", "messages/mock/unlink/invalid", 404],
  ["POST", "messages/mock/link/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", 403],
  ["POST", "messages/mock/link/invalid", 404],
  ["GET", "status?extra=1", 404],
  ["GET", "callback", 404],
  ["GET", "connect", 404],
  ["POST", "connect", 403],
  ["POST", "disconnect", 403],
];
for (const [method, action, expected] of checks) {
  const response = await fetch(api + action, {
    method, redirect: "manual", headers: { origin }, signal: AbortSignal.timeout(30000),
  });
  await response.body?.cancel();
  assert.equal(response.status, expected, method + " " + action);
}
const callback = await fetch("http://localhost:8080/api/gmail/callback?code=synthetic&state=expired", {
  redirect:"manual", signal:AbortSignal.timeout(10000),
});
assert.equal(callback.status,303);
assert.equal(callback.headers.get("location"),origin + "/gmail?result=failed");
assert.equal(callback.headers.get("referrer-policy"),"no-referrer");
console.log("Gmail signed-out checks passed:", checks.length + 1);
