import assert from "node:assert/strict";

const origin = "http://localhost:3000";
const root = origin + "/api/mail-demo";
const checks = [
  ["GET", "", 401],
  ["GET", "/connect", 404],
  ["GET", "?unexpected=1", 404],
  ["POST", "/invalid", 404],
  ["POST", "/sync", 403, "https://example.invalid"],
  ["POST", "/sync", 403, origin],
  ["POST", "/sync", 400, origin, "example"],
];

for (const [method, path, expected, source, body] of checks) {
  const response = await fetch(root + path, {
    method, body, headers: source ? { origin: source } : {},
    redirect: "manual", signal: AbortSignal.timeout(30000),
  });
  await response.body?.cancel();
  assert.equal(response.status, expected, method + " " + path + " returned " + response.status);
}
console.log("Mail demo signed-out checks passed:", checks.length);
