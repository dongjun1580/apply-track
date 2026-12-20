import { isIsoDate, validDeadline } from "./application-response.ts";

export const MAX_COMPANY_NAME = 200;
export const MAX_POSTING_TITLE = 300;
export const MAX_SOURCE_URL = 4096;
export const MAX_LONG_TEXT = 20000;
export const MAX_MEMO = 10000;

export type DeadlineInput =
  | { kind: "DATE"; date: string }
  | { kind: "DATE_TIME"; closesAt: string }
  | { kind: "OPEN" }
  | { kind: "UNKNOWN" };

export type ApplicationEditDraft = {
  companyName: string;
  postingTitle: string;
  sourceUrl: string;
  jobDescription: string;
  qualifications: string;
  memo: string;
  kind: string;
  date: string;
  closesAt: string;
};

export type ApplicationEditRequest = {
  revision: number;
  companyName: string;
  postingTitle: string;
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
  memo: string | null;
  deadline: DeadlineInput;
};

export type NormalizedApplicationFields = {
  companyName: string;
  postingTitle: string;
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
  memo: string | null;
  deadline: DeadlineInput;
};

const ISO_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})$/;

export function isSafeRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isJavaWhitespace(code: number): boolean {
  return (code >= 0x0009 && code <= 0x000D)
    || (code >= 0x001C && code <= 0x001F)
    || code === 0x0020
    || code === 0x1680
    || (code >= 0x2000 && code <= 0x2006)
    || (code >= 0x2008 && code <= 0x200A)
    || code === 0x2028
    || code === 0x2029
    || code === 0x205F
    || code === 0x3000;
}

export function stripField(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && isJavaWhitespace(value.charCodeAt(start))) start += 1;
  while (end > start && isJavaWhitespace(value.charCodeAt(end - 1))) end -= 1;
  return start === 0 && end === value.length ? value : value.slice(start, end);
}

export function optionalText(value: string, max: number): string | null | undefined {
  const stripped = stripField(value);
  if (stripped.length > max) return undefined;
  return stripped.length === 0 ? null : stripped;
}

export function requiredText(value: string, max: number): string | null {
  const stripped = stripField(value);
  if (stripped.length < 1 || stripped.length > max) return null;
  return stripped;
}

export function isHttpSourceUrl(value: string): boolean {
  if (value.length < 1 || value.length > MAX_SOURCE_URL) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:")
      && url.hostname !== ""
      && url.username === ""
      && url.password === "";
  } catch {
    return false;
  }
}

type ParsedDateTime = {
  utcMicros: bigint;
};

function padFractionToNanos(fraction: string | undefined): number | null {
  if (fraction === undefined) return 0;
  if (fraction.length < 1 || fraction.length > 9 || !/^\d+$/.test(fraction)) return null;
  return Number(fraction.padEnd(9, "0"));
}

function parseOffsetMinutes(offset: string): number | null {
  if (offset === "Z") return 0;
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 18 || minutes > 59 || (hours === 18 && minutes !== 0)) return null;
  const total = hours * 60 + minutes;
  return match[1] === "-" ? -total : total;
}

function utcMillisFromUtcParts(
  year: number, month: number, day: number, hour: number, minute: number, second: number,
): number | null {
  const instant = new Date(0);
  instant.setUTCFullYear(year, month - 1, day);
  instant.setUTCHours(hour, minute, second, 0);
  if (
    instant.getUTCFullYear() !== year
    || instant.getUTCMonth() !== month - 1
    || instant.getUTCDate() !== day
    || instant.getUTCHours() !== hour
    || instant.getUTCMinutes() !== minute
    || instant.getUTCSeconds() !== second
  ) {
    return null;
  }
  const ms = instant.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function parseIsoDateTime(value: string): ParsedDateTime | null {
  const match = ISO_DATE_TIME.exec(value);
  if (!match) return null;
  const date = match[1];
  if (!isIsoDate(date)) return null;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) return null;
  const nanos = padFractionToNanos(match[5]);
  const offsetMinutes = parseOffsetMinutes(match[6]);
  if (nanos === null || offsetMinutes === null) return null;
  const [year, month, day] = date.split("-").map(Number);
  const localMs = utcMillisFromUtcParts(year, month, day, hour, minute, second);
  if (localMs === null) return null;
  const utcMs = localMs - offsetMinutes * 60_000;
  const utcMicros = BigInt(utcMs) * BigInt(1000) + BigInt(Math.trunc(nanos / 1000));
  return { utcMicros };
}

export function isPreciseDateTime(value: unknown): value is string {
  return typeof value === "string" && parseIsoDateTime(value) !== null;
}

export function sameDateTimeInstant(left: string, right: string): boolean {
  const parsedLeft = parseIsoDateTime(left);
  const parsedRight = parseIsoDateTime(right);
  return parsedLeft !== null && parsedRight !== null && parsedLeft.utcMicros === parsedRight.utcMicros;
}

export function deadlineFromDraft(draft: ApplicationEditDraft): DeadlineInput | null {
  if (draft.kind === "OPEN" || draft.kind === "UNKNOWN") return { kind: draft.kind };
  if (draft.kind === "DATE" && isIsoDate(draft.date)) return { kind: "DATE", date: draft.date };
  if (draft.kind === "DATE_TIME" && isPreciseDateTime(draft.closesAt) && validDeadline({ kind: "DATE_TIME", closesAt: draft.closesAt })) {
    return { kind: "DATE_TIME", closesAt: draft.closesAt };
  }
  return null;
}

export function draftFromApplication(detail: {
  companyName: string;
  postingTitle: string;
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
  memo: string | null;
  deadline: { kind: string; date?: string | null; closesAt?: string | null };
}): ApplicationEditDraft {
  return {
    companyName: detail.companyName,
    postingTitle: detail.postingTitle,
    sourceUrl: detail.sourceUrl ?? "",
    jobDescription: detail.jobDescription ?? "",
    qualifications: detail.qualifications ?? "",
    memo: detail.memo ?? "",
    kind: detail.deadline.kind,
    date: detail.deadline.kind === "DATE" ? detail.deadline.date ?? "" : "",
    closesAt: detail.deadline.kind === "DATE_TIME" ? detail.deadline.closesAt ?? "" : "",
  };
}

export function normalizeEditFields(draft: ApplicationEditDraft): NormalizedApplicationFields | null {
  const companyName = requiredText(draft.companyName, MAX_COMPANY_NAME);
  const postingTitle = requiredText(draft.postingTitle, MAX_POSTING_TITLE);
  const sourceUrl = optionalText(draft.sourceUrl, MAX_SOURCE_URL);
  const jobDescription = optionalText(draft.jobDescription, MAX_LONG_TEXT);
  const qualifications = optionalText(draft.qualifications, MAX_LONG_TEXT);
  const memo = optionalText(draft.memo, MAX_MEMO);
  const deadline = deadlineFromDraft(draft);
  if (!companyName || !postingTitle || sourceUrl === undefined || jobDescription === undefined
    || qualifications === undefined || memo === undefined || !deadline) {
    return null;
  }
  if (sourceUrl !== null && !isHttpSourceUrl(sourceUrl)) return null;
  return { companyName, postingTitle, sourceUrl, jobDescription, qualifications, memo, deadline };
}

export function applicationEditPayload(revision: number, draft: ApplicationEditDraft): ApplicationEditRequest | null {
  if (!isSafeRevision(revision)) return null;
  const fields = normalizeEditFields(draft);
  if (!fields) return null;
  return { revision, ...fields };
}

function sameDeadline(left: DeadlineInput, right: { kind: string; date?: string | null; closesAt?: string | null }): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "DATE") return right.date === left.date && right.closesAt == null;
  if (left.kind === "DATE_TIME") {
    return typeof right.closesAt === "string" && right.date == null && sameDateTimeInstant(left.closesAt, right.closesAt);
  }
  return right.date == null && right.closesAt == null;
}

export function editResponseMatches(
  request: ApplicationEditRequest,
  view: {
    id: string;
    companyName: string;
    postingTitle: string;
    sourceUrl: string | null;
    jobDescription: string | null;
    qualifications: string | null;
    memo: string | null;
    deadline: { kind: string; date?: string | null; closesAt?: string | null };
  },
  applicationId: string,
): boolean {
  return view.id === applicationId
    && view.companyName === request.companyName
    && view.postingTitle === request.postingTitle
    && view.sourceUrl === request.sourceUrl
    && view.jobDescription === request.jobDescription
    && view.qualifications === request.qualifications
    && view.memo === request.memo
    && sameDeadline(request.deadline, view.deadline);
}

export function isApplicationEditRequest(value: unknown): value is ApplicationEditRequest {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!isSafeRevision(item.revision)) return false;
  if (typeof item.companyName !== "string" || typeof item.postingTitle !== "string") return false;
  if (!["sourceUrl", "jobDescription", "qualifications", "memo"].every(key => item[key] === null || typeof item[key] === "string")) {
    return false;
  }
  const draft: ApplicationEditDraft = {
    companyName: item.companyName,
    postingTitle: item.postingTitle,
    sourceUrl: typeof item.sourceUrl === "string" ? item.sourceUrl : "",
    jobDescription: typeof item.jobDescription === "string" ? item.jobDescription : "",
    qualifications: typeof item.qualifications === "string" ? item.qualifications : "",
    memo: typeof item.memo === "string" ? item.memo : "",
    kind: item.deadline && typeof item.deadline === "object" ? String((item.deadline as { kind?: unknown }).kind ?? "") : "",
    date: item.deadline && typeof item.deadline === "object" ? String((item.deadline as { date?: unknown }).date ?? "") : "",
    closesAt: item.deadline && typeof item.deadline === "object" ? String((item.deadline as { closesAt?: unknown }).closesAt ?? "") : "",
  };
  const payload = applicationEditPayload(item.revision, draft);
  return payload !== null
    && payload.companyName === item.companyName
    && payload.postingTitle === item.postingTitle
    && payload.sourceUrl === item.sourceUrl
    && payload.jobDescription === item.jobDescription
    && payload.qualifications === item.qualifications
    && payload.memo === item.memo
    && JSON.stringify(payload.deadline) === JSON.stringify(item.deadline);
}
