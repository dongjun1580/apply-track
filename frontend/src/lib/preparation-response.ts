import { isUuid } from "./application-response.ts";

export const MAX_CAPTURE_BYTES = 10485760;
export const MAX_CAPTURES = 20;
export const MAX_QUESTIONS = 30;
export const MAX_PROMPT_LENGTH = 5000;
export const MAX_LIMIT_VALUE = 100000;
export const PNG_MIME = "image/png";
export const JPEG_MIME = "image/jpeg";
export const ALLOWED_CAPTURE_MIMES = [PNG_MIME, JPEG_MIME] as const;

export type CaptureMediaType = typeof ALLOWED_CAPTURE_MIMES[number];
export type LimitUnit = "CHARACTERS" | "BYTES" | "UNKNOWN";
export type SpacePolicy = "INCLUDED" | "EXCLUDED" | "UNKNOWN";
export type SubmissionStatus = "PREPARING" | "SUBMITTED";

export type PreparationFileInfo = {
  id: string;
  originalName: string;
  mediaType: CaptureMediaType;
  size: number;
  createdAt: string;
};

export type CaptureView = {
  id: string;
  position: number;
  file: PreparationFileInfo;
  createdAt: string;
};

export type QuestionView = {
  id: string;
  position: number;
  prompt: string;
  limitValue: number | null;
  limitUnit: LimitUnit;
  spacePolicy: SpacePolicy;
  confirmed: boolean;
};

export type PreparationView = {
  applicationId: string;
  submissionStatus: SubmissionStatus;
  revision: number;
  automaticExtractionAvailable: boolean;
  captures: CaptureView[];
  questions: QuestionView[];
};

export type CaptureCreated = {
  captureId: string;
  preparation: PreparationView;
};

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && Number.isFinite(Date.parse(value));
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

export function isCaptureMediaType(value: unknown): value is CaptureMediaType {
  return value === PNG_MIME || value === JPEG_MIME;
}

export function isLimitUnit(value: unknown): value is LimitUnit {
  return value === "CHARACTERS" || value === "BYTES" || value === "UNKNOWN";
}

export function isSpacePolicy(value: unknown): value is SpacePolicy {
  return value === "INCLUDED" || value === "EXCLUDED" || value === "UNKNOWN";
}

export function isSubmissionStatus(value: unknown): value is SubmissionStatus {
  return value === "PREPARING" || value === "SUBMITTED";
}

export function isPreparationFileInfo(value: unknown): value is PreparationFileInfo {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && typeof item.originalName === "string" && item.originalName.length > 0
    && item.originalName.length <= 255 && isCaptureMediaType(item.mediaType)
    && isPositiveInt(item.size) && item.size <= MAX_CAPTURE_BYTES && isTimestamp(item.createdAt);
}

export function isQuestionView(value: unknown): value is QuestionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.id) || !isPositiveInt(item.position) || typeof item.prompt !== "string") return false;
  const prompt = item.prompt.trim();
  if (prompt.length < 1 || prompt.length > MAX_PROMPT_LENGTH || item.prompt !== prompt) return false;
  if (!isLimitUnit(item.limitUnit) || !isSpacePolicy(item.spacePolicy) || typeof item.confirmed !== "boolean") {
    return false;
  }
  if (item.limitValue === null) return item.limitUnit === "UNKNOWN";
  return isPositiveInt(item.limitValue) && item.limitValue <= MAX_LIMIT_VALUE && item.limitUnit !== "UNKNOWN";
}

export function isCaptureView(value: unknown): value is CaptureView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && isPositiveInt(item.position) && isPreparationFileInfo(item.file)
    && isTimestamp(item.createdAt);
}

function uniqueIdsAndPositions(items: { id: string; position: number }[]): boolean {
  const ids = new Set<string>();
  const positions = new Set<number>();
  for (const item of items) {
    if (ids.has(item.id) || positions.has(item.position)) return false;
    ids.add(item.id);
    positions.add(item.position);
  }
  return true;
}

export function isPreparationView(value: unknown, applicationId: string): value is PreparationView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId) || !isSubmissionStatus(item.submissionStatus)
    || !isNonNegativeInt(item.revision) || typeof item.automaticExtractionAvailable !== "boolean"
    || !Array.isArray(item.captures) || !Array.isArray(item.questions)) {
    return false;
  }
  if (item.captures.length > MAX_CAPTURES || item.questions.length > MAX_QUESTIONS) return false;
  if (!item.captures.every(isCaptureView) || !item.questions.every(isQuestionView)) return false;
  const captures = item.captures as CaptureView[];
  const questions = item.questions as QuestionView[];
  if (!uniqueIdsAndPositions(captures) || !uniqueIdsAndPositions(questions)) return false;
  const fileIds = new Set(captures.map(capture => capture.file.id));
  if (fileIds.size !== captures.length) return false;
  return questions.every((question, index) => question.position === index + 1);
}

export function isCaptureCreated(value: unknown, applicationId: string): value is CaptureCreated {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.captureId) && isPreparationView(item.preparation, applicationId)
    && item.preparation.captures.some(capture => capture.id === item.captureId);
}

export function captureDownloadPath(fileId: unknown): string | null {
  return isUuid(fileId) ? `/api/files/${fileId}` : null;
}

export function formatCaptureSize(size: number): string {
  if (!Number.isFinite(size) || size < 0) return "크기 확인 불가";
  if (size < 1024) return `${size}바이트`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / (1024 * 1024)).toFixed(1)}MB`;
}

export function limitUnitLabel(unit: LimitUnit): string {
  if (unit === "CHARACTERS") return "글자 수";
  if (unit === "BYTES") return "바이트";
  return "미확인";
}

export function spacePolicyLabel(policy: SpacePolicy): string {
  if (policy === "INCLUDED") return "공백 포함";
  if (policy === "EXCLUDED") return "공백 제외";
  return "미확인";
}
