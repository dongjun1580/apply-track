export function isExtractionResponse(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  if (typeof data.sourceUrl !== "string" || data.reviewRequired !== true) return false;
  if (["companyName", "postingTitle", "jobDescription", "qualifications"].some(key => data[key] !== null && typeof data[key] !== "string")) return false;
  if (!["missingFields", "warnings"].every(key => Array.isArray(data[key]) && data[key].every(v => typeof v === "string"))) return false;
  if (data.active !== null && typeof data.active !== "boolean") return false;
  if (data.deadlineLabel !== null && typeof data.deadlineLabel !== "string") return false;
  if (!data.deadline || typeof data.deadline !== "object") return false;
  const deadline = data.deadline as Record<string, unknown>;
  return ["UNKNOWN", "OPEN"].includes(String(deadline.kind)) ||
    (deadline.kind === "DATE" && typeof deadline.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(deadline.date) && Number.isFinite(Date.parse(deadline.date)) && new Date(deadline.date).toISOString().slice(0, 10) === deadline.date) ||
    (deadline.kind === "DATE_TIME" && typeof deadline.closesAt === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(deadline.closesAt) && Number.isFinite(Date.parse(deadline.closesAt)));
}
