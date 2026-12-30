import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGmailStatus, parseGmailUrl } from "../src/lib/gmail-response.ts";

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

function authorizationUrl(overrides = {}, extras = {}) {
  const url = new globalThis.URL("https://accounts.google.com/o/oauth2/v2/auth");
  const params = {
    state: "state-1",
    client_id: "client-1",
    redirect_uri: "http://localhost:8080/login/oauth2/code/gmail",
    response_type: "code",
    code_challenge: "challenge-1",
    code_challenge_method: "S256",
    scope: GMAIL_SCOPE,
    ...overrides,
  };
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  for (const [key, value] of Object.entries(extras)) {
    url.searchParams.append(key, String(value));
  }
  return url.toString();
}

const CONNECTED_EXPIRES_AT = "2026-12-31T01:54:00.123456789Z";

test("accepts Gmail status when connected includes a UTC ISO instant and disconnected expiresAt is null", () => {
  assert.deepEqual(
    parseGmailStatus({ enabled: true, connected: true, expiresAt: CONNECTED_EXPIRES_AT }),
    { enabled: true, connected: true, expiresAt: CONNECTED_EXPIRES_AT },
  );
  assert.deepEqual(
    parseGmailStatus({ enabled: true, connected: true, expiresAt: "2026-12-31T01:54:00Z" }),
    { enabled: true, connected: true, expiresAt: "2026-12-31T01:54:00Z" },
  );
  assert.deepEqual(
    parseGmailStatus({ enabled: true, connected: false, expiresAt: null }),
    { enabled: true, connected: false, expiresAt: null },
  );
  assert.deepEqual(
    parseGmailStatus({ enabled: false, connected: false, expiresAt: null }),
    { enabled: false, connected: false, expiresAt: null },
  );
});

test("rejects Gmail status values that are invalid or contradictory", () => {
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: CONNECTED_EXPIRES_AT, extra: false }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true }), null);
  assert.equal(parseGmailStatus({ enabled: true, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ connected: false, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ enabled: "true", connected: false, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: 1, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: null, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ enabled: false, connected: true, expiresAt: CONNECTED_EXPIRES_AT }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: null }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: false, expiresAt: CONNECTED_EXPIRES_AT }), null);
  assert.equal(parseGmailStatus({ enabled: false, connected: false, expiresAt: CONNECTED_EXPIRES_AT }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: "2026-12-31T01:54:00.1234567890Z" }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: "2026-12-31T01:54:00+00:00" }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: "2026-02-30T01:54:00Z" }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: "2026-12-31 01:54:00Z" }), null);
  assert.equal(parseGmailStatus({ enabled: true, connected: true, expiresAt: 1 }), null);
  assert.equal(parseGmailStatus(null), null);
  assert.equal(parseGmailStatus([]), null);
  assert.equal(parseGmailStatus("enabled"), null);
});

test("accepts a Google authorization URL with the required Gmail PKCE fields", () => {
  const url = authorizationUrl();
  assert.equal(parseGmailUrl({ authorizationUrl: url }), url);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({}, { access_type: "offline" }) })?.startsWith(
    "https://accounts.google.com/o/oauth2/v2/auth?",
  ), true);
});

test("rejects authorization objects and URLs that are not exact and safe", () => {
  const url = authorizationUrl();
  assert.equal(parseGmailUrl({ authorizationUrl: url, extra: true }), null);
  assert.equal(parseGmailUrl({}), null);
  assert.equal(parseGmailUrl({ authorizationUrl: 1 }), null);
  assert.equal(parseGmailUrl(url), null);
  assert.equal(parseGmailUrl(null), null);
  assert.equal(parseGmailUrl({ authorizationUrl: url.replace("https://", "http://") }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: url.replace("accounts.google.com", "accounts.google.com.evil.test"),
  }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: url.replace("accounts.google.com", "accounts.google.com."),
  }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: url.replace("https://accounts.google.com", "https://accounts.google.com:443"),
  }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ state: undefined }) }), null);
  const withExtra = authorizationUrl({}, { prompt: "consent" });
  assert.equal(parseGmailUrl({ authorizationUrl: withExtra }), withExtra);
  assert.equal(parseGmailUrl({ authorizationUrl: `${authorizationUrl({}, { prompt: "consent" })}&prompt=none` }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: url.replace("https://accounts.google.com", "https://user:pass@accounts.google.com"),
  }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: `${url}#done` }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: `${url}#` }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: `${url}&state=other` }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ state: "" }) }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ client_id: "" }) }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ redirect_uri: "" }) }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ response_type: "token" }) }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ code_challenge: "" }) }), null);
  assert.equal(parseGmailUrl({ authorizationUrl: authorizationUrl({ code_challenge_method: "plain" }) }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: authorizationUrl({ scope: "https://www.googleapis.com/auth/gmail.modify" }),
  }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: authorizationUrl({
      scope: `${GMAIL_SCOPE} https://www.googleapis.com/auth/userinfo.email`,
    }),
  }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  }), null);
  assert.equal(parseGmailUrl({
    authorizationUrl: url.replace("/o/oauth2/v2/auth", "/o/oauth2/auth"),
  }), null);
});
