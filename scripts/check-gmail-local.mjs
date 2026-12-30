import assert from "node:assert/strict";

const origin = "http://localhost:3000";
const api = origin + "/api/gmail/";
const checks = [
  ["GET", "status", 401],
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
