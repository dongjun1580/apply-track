export const MAX_MAIL_MESSAGES = 100;
export const MAX_MAIL_SUBJECT = 200;

export type MailResult = "PASSED" | "FAILED" | "LOOKUP" | "UNKNOWN";
export type MailReviewStatus = "PENDING" | "REVIEWED" | "IGNORED";
export type MailMessage = {
  id: string;
  subject: string;
  result: MailResult;
  status: MailReviewStatus;
};
export type MailState = {
  connected: boolean;
  lastSuccessAt: string | null;
  failed: boolean;
  messages: MailMessage[];
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;
const RESULTS: readonly MailResult[] = ["PASSED", "FAILED", "LOOKUP", "UNKNOWN"];
const STATUSES: readonly MailReviewStatus[] = ["PENDING", "REVIEWED", "IGNORED"];
const STATE_KEYS = ["connected", "lastSuccessAt", "failed", "messages"] as const;
const MESSAGE_KEYS = ["id", "subject", "result", "status"] as const;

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

function isIsoInstantZ(value: unknown): value is string {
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

function parseMessage(value: unknown): MailMessage | null {
  if (!isRecord(value) || !exact(value, MESSAGE_KEYS)) return null;
  if (typeof value.id !== "string" || !ID.test(value.id)) return null;
  if (typeof value.subject !== "string" || value.subject.length > MAX_MAIL_SUBJECT) return null;
  if (!includes(RESULTS, value.result) || !includes(STATUSES, value.status)) return null;
  return { id: value.id, subject: value.subject, result: value.result, status: value.status };
}

export function parseMailState(value: unknown): MailState | null {
  if (!isRecord(value) || !exact(value, STATE_KEYS)) return null;
  if (typeof value.connected !== "boolean" || typeof value.failed !== "boolean") return null;
  if (value.lastSuccessAt !== null && !isIsoInstantZ(value.lastSuccessAt)) return null;
  if (!Array.isArray(value.messages) || value.messages.length > MAX_MAIL_MESSAGES) return null;
  const messages: MailMessage[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < value.messages.length; i += 1) {
    if (!Object.hasOwn(value.messages, i)) return null;
    const message = parseMessage(value.messages[i]);
    if (!message || ids.has(message.id)) return null;
    ids.add(message.id);
    messages.push(message);
  }
  if (!value.connected && (value.lastSuccessAt !== null || value.failed || messages.length > 0)) return null;
  return {
    connected: value.connected,
    lastSuccessAt: value.lastSuccessAt,
    failed: value.failed,
    messages,
  };
}
