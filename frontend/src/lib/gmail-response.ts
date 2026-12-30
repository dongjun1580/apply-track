import { isIsoInstantZ } from "./gmail-inbox-response.ts";

export type GmailStatus = {
  enabled: boolean;
  connected: boolean;
  expiresAt: string | null;
};

const STATUS_KEYS = ["enabled", "connected", "expiresAt"] as const;
const URL_KEYS = ["authorizationUrl"] as const;
const AUTH_PREFIX = "https://accounts.google.com/o/oauth2/v2/auth?";
const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: object, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function nonempty(value: string | null): value is string {
  return typeof value === "string" && value.length > 0;
}

function hasDuplicateParams(params: URLSearchParams): boolean {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

function isSafeGmailAuthorizationUrl(value: string): boolean {
  if (!value.startsWith(AUTH_PREFIX) || value.includes("#") || value.includes("\\")) return false;
  let url: URL;
  try {
    url = new globalThis.URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.hostname !== "accounts.google.com" || url.port !== "") return false;
  if (url.username !== "" || url.password !== "") return false;
  if (url.pathname !== "/o/oauth2/v2/auth" || url.hash !== "") return false;
  const params = url.searchParams;
  if (hasDuplicateParams(params)) return false;
  return nonempty(params.get("state"))
    && nonempty(params.get("client_id"))
    && nonempty(params.get("redirect_uri"))
    && params.get("response_type") === "code"
    && nonempty(params.get("code_challenge"))
    && params.get("code_challenge_method") === "S256"
    && params.get("scope") === GMAIL_SCOPE;
}

export function parseGmailStatus(value: unknown): GmailStatus | null {
  if (!isRecord(value) || !exact(value, STATUS_KEYS)) return null;
  if (typeof value.enabled !== "boolean" || typeof value.connected !== "boolean") return null;
  if (value.connected && !value.enabled) return null;
  if (value.connected) {
    if (!isIsoInstantZ(value.expiresAt)) return null;
  } else if (value.expiresAt !== null) {
    return null;
  }
  return {
    enabled: value.enabled,
    connected: value.connected,
    expiresAt: value.expiresAt as string | null,
  };
}

export function parseGmailUrl(value: unknown): string | null {
  if (!isRecord(value) || !exact(value, URL_KEYS) || typeof value.authorizationUrl !== "string") return null;
  return isSafeGmailAuthorizationUrl(value.authorizationUrl) ? value.authorizationUrl : null;
}
