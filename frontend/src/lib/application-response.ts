export type ApplicationSummary = {
  id: string;
  companyName: string;
  postingTitle: string;
  deadline: { kind: string; date?: string | null; closesAt?: string | null };
  submissionStatus: "PREPARING" | "SUBMITTED";
  submittedOn: string | null;
  revision: number;
};
export type SubmittedPosting = {
  companyName: string;
  postingTitle: string;
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
};
export type ApplicationDetail = ApplicationSummary & {
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
  memo: string | null;
  submittedPosting: SubmittedPosting | null;
};
export function isUuid(value:unknown):value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value); }
export function isIsoDate(value:unknown):value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
export function validDeadline(value:unknown):boolean {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  if (item.kind === "OPEN" || item.kind === "UNKNOWN") return item.date == null && item.closesAt == null;
  if (item.kind === "DATE" && typeof item.date === "string" && item.closesAt == null) return isIsoDate(item.date);
  return item.kind === "DATE_TIME" && item.date == null && typeof item.closesAt === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(item.closesAt) && Number.isFinite(Date.parse(item.closesAt));
}
function validRevision(value:unknown):value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function validSubmittedOn(status:unknown, submittedOn:unknown):boolean {
  if (status === "PREPARING") return submittedOn === null;
  return status === "SUBMITTED" && isIsoDate(submittedOn);
}
export function isSubmittedPosting(value:unknown):value is SubmittedPosting {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  return typeof item.companyName === "string" && typeof item.postingTitle === "string"
    && ["sourceUrl","jobDescription","qualifications"].every(key => item[key] === null || typeof item[key] === "string");
}
export function isApplicationSummary(value: unknown): value is ApplicationSummary {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  return isUuid(item.id) && typeof item.companyName === "string" && typeof item.postingTitle === "string"
    && ["PREPARING", "SUBMITTED"].includes(String(item.submissionStatus)) && validDeadline(item.deadline)
    && validSubmittedOn(item.submissionStatus, item.submittedOn) && validRevision(item.revision);
}
export function isApplication(value: unknown): value is ApplicationDetail {
  if (!isApplicationSummary(value)) return false;
  const item = value as unknown as Record<string, unknown>;
  if (!["sourceUrl", "jobDescription", "qualifications", "memo"].every(key => item[key] === null || typeof item[key] === "string")) return false;
  if (item.submissionStatus === "PREPARING") return item.submittedPosting === null;
  return item.submittedPosting === null || isSubmittedPosting(item.submittedPosting);
}
export function isApplicationPage(value:unknown):value is {items:ApplicationSummary[];page:number;size:number;totalPages:number;totalElements:number} {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  return Array.isArray(item.items) && item.items.every(isApplicationSummary) && ["page","size","totalPages","totalElements"].every(key=>Number.isSafeInteger(item[key]) && Number(item[key]) >= 0) && Number(item.size) >= 1;
}
export type TrashedApplicationSummary = {
  id: string;
  companyName: string;
  postingTitle: string;
  submissionStatus: "PREPARING" | "SUBMITTED";
  submittedOn: string | null;
  revision: number;
  trashedAt: string;
};
export function isIsoDateTime(value:unknown):value is string {
  return typeof value === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}
export function isTrashedApplicationSummary(value: unknown): value is TrashedApplicationSummary {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  if ("jobDescription" in item || "qualifications" in item || "memo" in item || "sourceUrl" in item || "submittedPosting" in item) {
    return false;
  }
  return isUuid(item.id) && typeof item.companyName === "string" && typeof item.postingTitle === "string"
    && ["PREPARING", "SUBMITTED"].includes(String(item.submissionStatus))
    && validSubmittedOn(item.submissionStatus, item.submittedOn) && validRevision(item.revision)
    && isIsoDateTime(item.trashedAt);
}
export function isTrashedApplicationPage(value:unknown):value is {items:TrashedApplicationSummary[];page:number;size:number;totalPages:number;totalElements:number} {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string,unknown>;
  return Array.isArray(item.items) && item.items.every(isTrashedApplicationSummary) && ["page","size","totalPages","totalElements"].every(key=>Number.isSafeInteger(item[key]) && Number(item[key]) >= 0) && Number(item.size) >= 1;
}
export function deadlineDate(deadline:ApplicationDetail["deadline"]):string|null {
  return deadline.kind === "DATE" ? deadline.date ?? null : deadline.kind === "DATE_TIME" && deadline.closesAt ? new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date(deadline.closesAt)) : null;
}
