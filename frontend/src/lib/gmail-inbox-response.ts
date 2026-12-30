export type GmailInbox = {
  lastSuccessAt: string | null;
  failed: boolean;
  hasMore: boolean;
  messages: {
    id: string;
    subject: string;
    result: "PASSED" | "FAILED" | "LOOKUP" | "UNKNOWN";
    applicationId: string | null;
    ignored: boolean;
  }[];
};

const MAX_MESSAGES = 200;
const MAX_SUBJECT = 300;
const ID = /^[A-Za-z0-9_-]{1,128}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;
const RESULTS = ["PASSED", "FAILED", "LOOKUP", "UNKNOWN"] as const;
const INBOX_KEYS = ["lastSuccessAt", "failed", "hasMore", "messages"] as const;
const MESSAGE_KEYS = ["id", "subject", "result", "applicationId", "ignored"] as const;

type GmailInboxMessage = GmailInbox["messages"][number];
type GmailInboxResult = GmailInboxMessage["result"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exact(value: object, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function includes<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function isIsoInstantZ(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = INSTANT.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  const instant = new Date(0);
  instant.setUTCFullYear(year, month - 1, day);
  instant.setUTCHours(hour, minute, second, 0);
  return instant.getUTCFullYear() === year
    && instant.getUTCMonth() === month - 1
    && instant.getUTCDate() === day
    && instant.getUTCHours() === hour
    && instant.getUTCMinutes() === minute
    && instant.getUTCSeconds() === second;
}

export type GmailAuto = { enabled: boolean; running: boolean; nextCheckAt: string | null; failures: number };

export function parseGmailAuto(value: unknown): GmailAuto | null {
  if (!isRecord(value) || !exact(value, ["enabled", "running", "nextCheckAt", "failures"])) return null;
  const { enabled, running, nextCheckAt, failures } = value;
  if (typeof enabled !== "boolean" || typeof running !== "boolean"
    || typeof failures !== "number" || !Number.isSafeInteger(failures) || failures < 0) return null;
  if (nextCheckAt !== null && !isIsoInstantZ(nextCheckAt)) return null;
  if (!enabled && (nextCheckAt !== null || failures !== 0)) return null;
  return { enabled, running, nextCheckAt, failures };
}

function parseMessage(value: unknown): GmailInboxMessage | null {
  if (!isRecord(value) || !exact(value, MESSAGE_KEYS)) return null;
  if (typeof value.id !== "string" || !ID.test(value.id)) return null;
  if (typeof value.subject !== "string" || value.subject.length === 0 || value.subject.length > MAX_SUBJECT) {
    return null;
  }
  if (!includes(RESULTS, value.result)) return null;
  if (value.applicationId !== null && !isUuid(value.applicationId)) return null;
  if (typeof value.ignored !== "boolean") return null;
  if (value.ignored && value.applicationId !== null) return null;
  return {
    id: value.id,
    subject: value.subject,
    result: value.result as GmailInboxResult,
    applicationId: value.applicationId,
    ignored: value.ignored,
  };
}

export function parseGmailInbox(value: unknown): GmailInbox | null {
  if (!isRecord(value) || !exact(value, INBOX_KEYS)) return null;
  if (typeof value.failed !== "boolean" || typeof value.hasMore !== "boolean") return null;
  if (value.lastSuccessAt !== null && !isIsoInstantZ(value.lastSuccessAt)) return null;
  if (!Array.isArray(value.messages) || value.messages.length > MAX_MESSAGES) return null;
  const messages: GmailInboxMessage[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < value.messages.length; i += 1) {
    if (!Object.hasOwn(value.messages, i)) return null;
    const message = parseMessage(value.messages[i]);
    if (!message || ids.has(message.id)) return null;
    ids.add(message.id);
    messages.push(message);
  }
  return {
    lastSuccessAt: value.lastSuccessAt,
    failed: value.failed,
    hasMore: value.hasMore,
    messages,
  };
}

export function parseCompanyView(value: unknown, applicationId: string) {
  if (!isRecord(value) || !exact(value, ["inbox", "ids", "more"]) || !isUuid(applicationId)) return null;
  const inbox = parseGmailInbox(value.inbox);
  if (!inbox || typeof value.more !== "boolean" || !Array.isArray(value.ids) || value.ids.length > 5) return null;
  const ids: string[] = [];
  for (const id of value.ids) {
    const message = inbox.messages.find(item => item.id === id);
    if (!message || message.ignored || ids.includes(id)) return null;
    if (message.applicationId && message.applicationId.toLowerCase() !== applicationId.toLowerCase()) return null;
    ids.push(message.id);
  }
  return { inbox, ids, more: value.more };
}
