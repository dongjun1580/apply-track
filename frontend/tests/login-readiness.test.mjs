import { test } from "node:test";
import assert from "node:assert/strict";
import { loginReadiness } from "../src/lib/login-readiness.ts";

test("a normal 401 is signed out while a verified session is signed in", () => {
  assert.deepEqual(loginReadiness({ googleConfigured: true }, 401, null), {
    kind: "signed-out", googleConfigured: true, displayName: null,
  });
  assert.equal(loginReadiness({ googleConfigured: true }, 200, {
    authenticated: true, displayName: "Test User",
  }).kind, "signed-in");
});

test("failed or malformed checks cannot masquerade as a signed-out user", () => {
  assert.throws(() => loginReadiness(null, 401, null));
  assert.throws(() => loginReadiness({ googleConfigured: false }, 503, null));
  assert.throws(() => loginReadiness({ googleConfigured: true }, 200, {}));
});
