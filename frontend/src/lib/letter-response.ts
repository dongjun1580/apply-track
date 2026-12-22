import { isUuid } from "./application-response.ts";
import { isDocumentKind, isFileInfo, isPage, type DocumentKind, type FileInfo, type PageResult } from "./document-response.ts";
import { isBlankAnswerText } from "./letter-count.ts";
import {
  isLimitUnit, isSpacePolicy, MAX_LIMIT_VALUE, MAX_PROMPT_LENGTH, MAX_QUESTIONS,
  type LimitUnit, type SpacePolicy,
} from "./preparation-response.ts";

export const MAX_ANSWER_LENGTH = 20000;
export const MAX_LETTER_INPUTS = 2;
export const MAX_LETTER_QUESTIONS = MAX_QUESTIONS;
export const LETTER_JSON_BYTES = 8388608;

export type LetterOrigin = "MANUAL" | "AI";
export type LetterStatus = "DRAFT" | "CONFIRMED";

export type LetterPosting = {
  companyName: string;
  postingTitle: string;
  sourceUrl: string | null;
  jobDescription: string | null;
  qualifications: string | null;
};

export type LetterInputView = {
  kind: DocumentKind;
  documentId: string;
  documentVersionId: string;
  versionNo: number;
  documentTitle: string;
  file: FileInfo;
};

export type LetterAnswerView = {
  questionId: string;
  position: number;
  prompt: string;
  limitValue: number | null;
  limitUnit: LimitUnit;
  spacePolicy: SpacePolicy;
  text: string;
};

export type LetterView = {
  id: string;
  applicationId: string;
  origin: LetterOrigin;
  status: LetterStatus;
  revision: number;
  preparationRevision: number;
  confirmedAt: string | null;
  parentLetterId: string | null;
  generationJobId?: string | null;
  posting: LetterPosting;
  inputs: LetterInputView[];
  answers: LetterAnswerView[];
  createdAt: string;
  updatedAt: string;
};

export type LetterSummary = {
  id: string;
  applicationId: string;
  origin: LetterOrigin;
  status: LetterStatus;
  revision: number;
  preparationRevision: number;
  confirmedAt: string | null;
  parentLetterId: string | null;
  generationJobId?: string | null;
  questionCount: number;
  inputCount: number;
  createdAt: string;
  updatedAt: string;
};

const SUMMARY_BODY_KEYS = [
  "posting", "inputs", "answers", "text", "prompt", "jobDescription", "qualifications", "companyName", "postingTitle",
];

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && Number.isFinite(Date.parse(value));
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

function isDocumentTitle(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 1 && value.trim().length <= 200;
}

function isNullableUuid(value: unknown): value is string | null {
  return value === null || isUuid(value);
}

function isOptionalGenerationJobId(item: Record<string, unknown>): boolean {
  if (!Object.prototype.hasOwnProperty.call(item, "generationJobId")) return true;
  return isNullableUuid(item.generationJobId);
}

export function isLetterOrigin(value: unknown): value is LetterOrigin {
  return value === "MANUAL" || value === "AI";
}

export function isLetterStatus(value: unknown): value is LetterStatus {
  return value === "DRAFT" || value === "CONFIRMED";
}

export function hasDisallowedAnswerControl(text: string): boolean {
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code === 9 || code === 10 || code === 13) continue;
    if (code < 32 || (code >= 127 && code <= 159)) return true;
  }
  return false;
}

export function isNormalizedAnswerText(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_ANSWER_LENGTH && !value.includes("\r")
    && !hasDisallowedAnswerControl(value);
}

export function isLetterPosting(value: unknown): value is LetterPosting {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.companyName === "string" && item.companyName.length > 0
    && typeof item.postingTitle === "string" && item.postingTitle.length > 0
    && ["sourceUrl", "jobDescription", "qualifications"].every(key => item[key] === null || typeof item[key] === "string");
}

export function isLetterInputView(value: unknown): value is LetterInputView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isDocumentKind(item.kind) && isUuid(item.documentId) && isUuid(item.documentVersionId)
    && isPositiveInt(item.versionNo) && isDocumentTitle(item.documentTitle) && isFileInfo(item.file);
}

export function isLetterAnswerView(value: unknown): value is LetterAnswerView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.questionId) || !isPositiveInt(item.position) || typeof item.prompt !== "string") return false;
  const prompt = item.prompt.trim();
  if (prompt.length < 1 || prompt.length > MAX_PROMPT_LENGTH || item.prompt !== prompt) return false;
  if (!isLimitUnit(item.limitUnit) || !isSpacePolicy(item.spacePolicy) || !isNormalizedAnswerText(item.text)) {
    return false;
  }
  if (item.limitValue === null) return item.limitUnit === "UNKNOWN";
  return isPositiveInt(item.limitValue) && item.limitValue <= MAX_LIMIT_VALUE && item.limitUnit !== "UNKNOWN";
}

function uniqueKinds(inputs: LetterInputView[]): boolean {
  const kinds = new Set<string>();
  const versionIds = new Set<string>();
  for (const input of inputs) {
    if (kinds.has(input.kind) || versionIds.has(input.documentVersionId)) return false;
    kinds.add(input.kind);
    versionIds.add(input.documentVersionId);
  }
  return true;
}

function uniqueAnswerIdsAndPositions(answers: LetterAnswerView[]): boolean {
  const ids = new Set<string>();
  const positions = new Set<number>();
  for (const answer of answers) {
    if (ids.has(answer.questionId) || positions.has(answer.position)) return false;
    ids.add(answer.questionId);
    positions.add(answer.position);
  }
  for (let position = 1; position <= answers.length; position += 1) {
    if (!positions.has(position)) return false;
  }
  return true;
}

function isLetterLifecycle(item: Record<string, unknown>, letterId: string): boolean {
  if (!isLetterStatus(item.status) || !isNullableUuid(item.parentLetterId)) return false;
  if (item.parentLetterId === letterId) return false;
  if (item.status === "DRAFT") return item.confirmedAt === null;
  return isTimestamp(item.confirmedAt) && isPositiveInt(item.revision);
}

export function isLetterView(value: unknown, applicationId: string, letterId?: string): value is LetterView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.id) || (letterId !== undefined && item.id !== letterId) || item.applicationId !== applicationId
    || !isUuid(item.applicationId) || !isLetterOrigin(item.origin) || !isLetterLifecycle(item, item.id)
    || !isNonNegativeInt(item.revision) || !isNonNegativeInt(item.preparationRevision)
    || !isLetterPosting(item.posting) || !Array.isArray(item.inputs) || !Array.isArray(item.answers)
    || !isTimestamp(item.createdAt) || !isTimestamp(item.updatedAt) || !isOptionalGenerationJobId(item)) {
    return false;
  }
  if (item.inputs.length > MAX_LETTER_INPUTS || item.answers.length < 1 || item.answers.length > MAX_LETTER_QUESTIONS) {
    return false;
  }
  if (!item.inputs.every(isLetterInputView) || !item.answers.every(isLetterAnswerView)) return false;
  const answers = item.answers as LetterAnswerView[];
  if (item.status === "CONFIRMED" && answers.some(answer => isBlankAnswerText(answer.text))) return false;
  return uniqueKinds(item.inputs as LetterInputView[]) && uniqueAnswerIdsAndPositions(answers);
}

export function letterAnswersAreBlank(view: LetterView): boolean {
  return view.answers.every(answer => isBlankAnswerText(answer.text));
}

function summaryHasBody(item: Record<string, unknown>): boolean {
  return SUMMARY_BODY_KEYS.some(key => key in item);
}

export function isLetterSummary(value: unknown, applicationId: string): value is LetterSummary {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (summaryHasBody(item) || !isUuid(item.id) || !isLetterLifecycle(item, item.id)) return false;
  return item.applicationId === applicationId && isUuid(item.applicationId)
    && isLetterOrigin(item.origin)
    && isNonNegativeInt(item.revision) && isNonNegativeInt(item.preparationRevision)
    && isPositiveInt(item.questionCount) && item.questionCount <= MAX_LETTER_QUESTIONS
    && isNonNegativeInt(item.inputCount) && item.inputCount <= MAX_LETTER_INPUTS
    && isTimestamp(item.createdAt) && isTimestamp(item.updatedAt) && isOptionalGenerationJobId(item);
}

export function isLetterSummaryPage(value: unknown, applicationId: string): value is PageResult<LetterSummary> {
  return isPage(value, item => isLetterSummary(item, applicationId));
}

export function letterDownloadPath(fileId: unknown): string | null {
  return isUuid(fileId) ? `/api/files/${fileId}` : null;
}

export function answersMatchNormalized(
  view: LetterView,
  expected: { questionId: string; text: string }[],
): boolean {
  if (view.answers.length !== expected.length) return false;
  const expectedById = new Map(expected.map(item => [item.questionId, item.text]));
  if (expectedById.size !== expected.length) return false;
  return view.answers.every(answer => expectedById.get(answer.questionId) === answer.text);
}

export function snapshotQuestionIds(view: LetterView): string[] {
  return view.answers.map(answer => answer.questionId);
}

export function confirmedLetterDetailPath(applicationId: unknown, letterVersionId: unknown): string | null {
  return isUuid(applicationId) && isUuid(letterVersionId)
    ? `/applications/${applicationId}/letters/${letterVersionId}`
    : null;
}

export function isCreatedManualLetterView(value: unknown, applicationId: string): value is LetterView {
  return isLetterView(value, applicationId) && value.origin === "MANUAL" && value.parentLetterId === null;
}

export function isForkedLetterView(
  value: unknown,
  applicationId: string,
  parentLetterId: string,
): value is LetterView {
  return isUuid(parentLetterId)
    && isLetterView(value, applicationId)
    && value.parentLetterId === parentLetterId
    && value.id !== parentLetterId;
}
