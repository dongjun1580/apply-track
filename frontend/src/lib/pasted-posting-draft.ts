import type { PastedPostingCandidate, PastedPostingDeadline } from "./pasted-posting.ts";
export type { PastedPostingCandidate, PastedPostingDeadline } from "./pasted-posting.ts";
export type PastedPostingFieldKey =
  | "companyName"
  | "postingTitle"
  | "jobDescription"
  | "qualifications"
  | "deadline";

export type PastedPostingSelection = Record<PastedPostingFieldKey, boolean>;

export type PastedPostingCurrent = {
  companyName: string;
  postingTitle: string;
  jobDescription: string;
  qualifications: string;
  deadlineKind: string;
  deadlineDate: string;
};

export const PASTED_POSTING_FIELD_KEYS: PastedPostingFieldKey[] = [
  "companyName",
  "postingTitle",
  "jobDescription",
  "qualifications",
  "deadline",
];

export const emptyPastedPostingSelection: PastedPostingSelection = {
  companyName: false,
  postingTitle: false,
  jobDescription: false,
  qualifications: false,
  deadline: false,
};

function filledText(value: string | null | undefined): value is string {
  return typeof value === "string" && value !== "";
}

export function isPastedPostingDeadlineEmpty(current: PastedPostingCurrent): boolean {
  return current.deadlineKind === "UNKNOWN" && current.deadlineDate === "";
}

export function isPastedPostingFieldEmpty(current: PastedPostingCurrent, field: PastedPostingFieldKey): boolean {
  if (field === "deadline") return isPastedPostingDeadlineEmpty(current);
  return current[field] === "";
}

export function isPastedPostingFieldApplicable(
  candidate: PastedPostingCandidate,
  field: PastedPostingFieldKey,
): boolean {
  if (field === "companyName") return filledText(candidate.companyName);
  if (field === "postingTitle") return filledText(candidate.postingTitle);
  if (field === "jobDescription") return filledText(candidate.jobDescription);
  if (field === "qualifications") return filledText(candidate.qualifications);
  return candidate.deadline.kind === "DATE" || candidate.deadline.kind === "OPEN";
}

export function defaultPastedPostingSelection(
  current: PastedPostingCurrent,
  candidate: PastedPostingCandidate,
): PastedPostingSelection {
  const selection = { ...emptyPastedPostingSelection };
  for (const field of PASTED_POSTING_FIELD_KEYS) {
    selection[field] = isPastedPostingFieldEmpty(current, field) && isPastedPostingFieldApplicable(candidate, field);
  }
  return selection;
}

function nextDeadline(candidate: PastedPostingCandidate): { deadlineKind: string; deadlineDate: string } | null {
  if (candidate.deadline.kind === "DATE" && filledText(candidate.deadline.date)) {
    return { deadlineKind: "DATE", deadlineDate: candidate.deadline.date };
  }
  if (candidate.deadline.kind === "OPEN") {
    return { deadlineKind: "OPEN", deadlineDate: "" };
  }
  return null;
}

export function mergePastedPostingSelection(
  current: PastedPostingCurrent,
  candidate: PastedPostingCandidate,
  selection: PastedPostingSelection,
): PastedPostingCurrent {
  const next: PastedPostingCurrent = { ...current };
  if (selection.companyName && filledText(candidate.companyName)) next.companyName = candidate.companyName;
  if (selection.postingTitle && filledText(candidate.postingTitle)) next.postingTitle = candidate.postingTitle;
  if (selection.jobDescription && filledText(candidate.jobDescription)) next.jobDescription = candidate.jobDescription;
  if (selection.qualifications && filledText(candidate.qualifications)) next.qualifications = candidate.qualifications;
  if (selection.deadline) {
    const deadline = nextDeadline(candidate);
    if (deadline) {
      next.deadlineKind = deadline.deadlineKind;
      next.deadlineDate = deadline.deadlineDate;
    }
  }
  return next;
}

export function pastedPostingApplyWouldOverwrite(
  current: PastedPostingCurrent,
  candidate: PastedPostingCandidate,
  selection: PastedPostingSelection,
): boolean {
  const next = mergePastedPostingSelection(current, candidate, selection);
  for (const field of PASTED_POSTING_FIELD_KEYS) {
    if (!selection[field] || !isPastedPostingFieldApplicable(candidate, field)) continue;
    if (isPastedPostingFieldEmpty(current, field)) continue;
    if (field === "deadline") {
      if (next.deadlineKind !== current.deadlineKind || next.deadlineDate !== current.deadlineDate) return true;
      continue;
    }
    if (next[field] !== current[field]) return true;
  }
  return false;
}

export function hasSelectedApplicablePastedPostingField(
  candidate: PastedPostingCandidate,
  selection: PastedPostingSelection,
): boolean {
  return PASTED_POSTING_FIELD_KEYS.some(field => selection[field] && isPastedPostingFieldApplicable(candidate, field));
}

export function isPastedPostingPreviewCurrent(options: {
  previewRaw: string;
  currentRaw: string;
  previewGeneration: number;
  currentGeneration: number;
}): boolean {
  return options.previewRaw === options.currentRaw && options.previewGeneration === options.currentGeneration;
}

export function shouldApplyPastedPostingPreview(options: {
  previewRaw: string;
  currentRaw: string;
  previewGeneration: number;
  currentGeneration: number;
  reviewedOriginal: boolean;
  hasPreview: boolean;
}): boolean {
  return options.hasPreview
    && options.reviewedOriginal
    && isPastedPostingPreviewCurrent(options);
}

export function hasUnappliedPastedPostingRaw(raw: string): boolean {
  return raw !== "";
}

export function pastedPostingDeadlineLabel(deadline: PastedPostingDeadline): string {
  if (deadline.kind === "OPEN") return "상시 채용";
  if (deadline.kind === "DATE") return `날짜 ${deadline.date}`;
  return "직접 확인";
}
