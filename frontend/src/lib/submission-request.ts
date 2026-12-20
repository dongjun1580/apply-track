export type SubmissionRequest = { submittedOn: string; revision: number };

export function seoulToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function isSubmissionDate(value: unknown, today: string): value is string {
  return isIsoDate(value) && isIsoDate(today) && value <= today;
}

export function isSubmissionRequest(value: unknown, today: string): value is SubmissionRequest {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isSubmissionDate(item.submittedOn, today) && Number.isSafeInteger(item.revision) && Number(item.revision) >= 0;
}

export function canConfirmSubmission(submittedOn: string, confirmed: boolean, today: string): boolean {
  return confirmed && isSubmissionDate(submittedOn, today);
}

export function submissionPayload(submittedOn: string, revision: number, today: string): SubmissionRequest | null {
  const payload = { submittedOn, revision };
  return isSubmissionRequest(payload, today) ? payload : null;
}
