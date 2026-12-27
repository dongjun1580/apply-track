import { isIsoDate, isUuid } from "./application-response.ts";
import { parseIsoDateTime } from "./application-edit-request.ts";
import { type PageResult } from "./document-response.ts";
import {
  isLetterInputView, isLetterPosting, isNormalizedAnswerText, MAX_ANSWER_LENGTH, MAX_LETTER_QUESTIONS,
  type LetterInputView, type LetterPosting,
} from "./letter-response.ts";
import {
  isLimitUnit, isSpacePolicy, MAX_LIMIT_VALUE, MAX_PROMPT_LENGTH, type LimitUnit, type SpacePolicy,
} from "./preparation-response.ts";
import { isPolicyVersion, MAX_REVIEWED_TRANSMISSION_LENGTH } from "./letter-generation-request.ts";

export const LETTER_GENERATION_JSON_BYTES = 8388608;
export const LETTER_GENERATION_LIST_JSON_BYTES = 1048576;
export const LETTER_GENERATION_REQUEST_BYTES = 1048576;
export const LETTER_GENERATION_STATUSES = [
  "QUEUED", "RUNNING", "DISPATCHED", "SUCCEEDED", "FAILED", "OUTCOME_UNKNOWN",
] as const;
export const LETTER_GENERATION_FAILURE_CODES = [
  "OUTPUT_INVALID", "OUTPUT_LIMIT_EXCEEDED", "LIMIT_EXCEEDED", "BUDGET_EXCEEDED", "QUOTA_EXCEEDED",
  "PROVIDER_ERROR", "TIMEOUT", "WORKER_INTERRUPTED",
] as const;
export const MICRO_USD_PER_USD = 1_000_000;
export const LETTER_GENERATION_UNKNOWN_FAILURE_CODES = ["TIMEOUT", "WORKER_INTERRUPTED"] as const;
export const LETTER_GENERATION_SOURCE_KINDS = ["RESUME", "COVER_LETTER", "POSTING", "QUESTION"] as const;

export type LetterGenerationStatus = typeof LETTER_GENERATION_STATUSES[number];
export type LetterGenerationFailureCode = typeof LETTER_GENERATION_FAILURE_CODES[number];
export type LetterGenerationSourceKind = typeof LETTER_GENERATION_SOURCE_KINDS[number];

export type LetterGenerationBillingPolicy = {
  version: string;
  providerName: string;
  modelName: string;
  currency: "USD";
  monthlyLimitMicros: number;
  perCallLimitMicros: number;
  inputRateMicrosPerMillion: number;
  outputRateMicrosPerMillion: number;
  maxOutputTokens: number;
  store: boolean;
  trainingOptIn: boolean;
  dataPolicyUrl: string;
  retentionNotice: string;
};

export type LetterGenerationBudgetStatus = {
  periodStart: string;
  spentMicros: number;
  reservedMicros: number;
  remainingMicros: number;
  blocked: boolean;
};

export type LetterGenerationTransmissionPolicy = {
  version: string;
  providerName: string;
  modelName: string;
  requiresReviewedText: boolean;
  maxChars: number;
  dataPolicyUrl: string;
  notice: string;
  freeTierOnly: boolean;
};

export type LetterGenerationCapability = {
  available: boolean;
  policyVersion: string | null;
  providerName: string | null;
  modelName: string | null;
  policy?: LetterGenerationBillingPolicy | null;
  budget?: LetterGenerationBudgetStatus | null;
  transmissionPolicy?: LetterGenerationTransmissionPolicy | null;
};

export type LetterGenerationInputView = LetterInputView & {
  extractionId: string;
  reviewRevision: number;
};

export type LetterGenerationQuestionView = {
  questionId: string;
  position: number;
  prompt: string;
  limitValue: number | null;
  limitUnit: LimitUnit;
  spacePolicy: SpacePolicy;
};

export type LetterGenerationCandidateAnswer = {
  questionId: string;
  text: string;
  usedSourceKinds: string[];
};

export type LetterGenerationCandidate = {
  answers: LetterGenerationCandidateAnswer[];
  warnings: string[];
};

export type LetterGenerationSummary = {
  id: string;
  applicationId: string;
  status: LetterGenerationStatus;
  applicationRevision: number;
  preparationRevision: number;
  policyVersion: string;
  providerName: string;
  modelName: string;
  retryOf: string | null;
  importedLetterId: string | null;
  failureCode: LetterGenerationFailureCode | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
};

export type LetterGenerationView = LetterGenerationSummary & {
  posting: LetterPosting;
  inputs: LetterGenerationInputView[];
  questions: LetterGenerationQuestionView[];
  candidate: LetterGenerationCandidate | null;
  reviewedTransmissionText?: string | null;
};

const CAPABILITY_KEYS = ["available", "policyVersion", "providerName", "modelName"] as const;
const CAPABILITY_KEYS_WITH_POLICY = [...CAPABILITY_KEYS, "policy", "budget"] as const;
const CAPABILITY_KEYS_WITH_TRANSMISSION = [...CAPABILITY_KEYS_WITH_POLICY, "transmissionPolicy"] as const;
const TRANSMISSION_POLICY_KEYS = [
  "version", "providerName", "modelName", "requiresReviewedText", "maxChars", "dataPolicyUrl", "notice",
  "freeTierOnly",
] as const;
const POLICY_KEYS = [
  "version", "providerName", "modelName", "currency", "monthlyLimitMicros", "perCallLimitMicros",
  "inputRateMicrosPerMillion", "outputRateMicrosPerMillion", "maxOutputTokens", "store", "trainingOptIn",
  "dataPolicyUrl", "retentionNotice",
] as const;
const BUDGET_KEYS = ["periodStart", "spentMicros", "reservedMicros", "remainingMicros", "blocked"] as const;
const MAX_RETENTION_NOTICE = 2000;
const MAX_POLICY_URL = 500;
const SUMMARY_KEYS = [
  "id", "applicationId", "status", "applicationRevision", "preparationRevision", "policyVersion",
  "providerName", "modelName", "retryOf", "importedLetterId", "failureCode", "createdAt",
  "startedAt", "completedAt",
] as const;
const VIEW_KEYS = [...SUMMARY_KEYS, "posting", "inputs", "questions", "candidate"] as const;
const VIEW_KEYS_WITH_REVIEW = [...VIEW_KEYS, "reviewedTransmissionText"] as const;
const INPUT_KEYS = [
  "kind", "documentId", "documentVersionId", "versionNo", "documentTitle", "file",
  "extractionId", "reviewRevision",
] as const;
const QUESTION_KEYS = ["questionId", "position", "prompt", "limitValue", "limitUnit", "spacePolicy"] as const;
const CANDIDATE_KEYS = ["answers", "warnings"] as const;
const ANSWER_KEYS = ["questionId", "text", "usedSourceKinds"] as const;
const PAGE_KEYS = ["items", "page", "size", "totalElements", "totalPages"] as const;
const SUMMARY_FORBIDDEN_KEYS = [
  "posting", "inputs", "questions", "candidate", "answers", "prompt", "text", "reviewedTransmissionText",
] as const;
const MAX_PROVIDER_NAME = 200;
const MAX_WARNING_LENGTH = 500;
const MAX_WARNINGS = 20;
const MAX_TRANSMISSION_NOTICE = 4000;

function hasOwn(item: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(item, key);
}

function hasExactKeys(item: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(item);
  if (actual.length !== keys.length) return false;
  return keys.every(key => hasOwn(item, key));
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

function includesValue<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function isNullableName(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value.trim() === value
    && value.length >= 1 && value.length <= MAX_PROVIDER_NAME);
}

function isRequiredName(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 1
    && value.length <= MAX_PROVIDER_NAME;
}

export function isLetterGenerationDateTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = parseIsoDateTime(value);
  if (!parsed) return false;
  const millis = parsed.utcMicros / BigInt(1000);
  const msNumber = Number(millis);
  if (!Number.isFinite(msNumber)) return false;
  const year = new Date(msNumber).getUTCFullYear();
  return Number.isInteger(year) && year >= 1 && year <= 9999;
}

function isNullableDateTime(value: unknown): value is string | null {
  return value === null || isLetterGenerationDateTime(value);
}

export function isLetterGenerationStatus(value: unknown): value is LetterGenerationStatus {
  return includesValue(LETTER_GENERATION_STATUSES, value);
}

export function isLetterGenerationFailureCode(value: unknown): value is LetterGenerationFailureCode {
  return includesValue(LETTER_GENERATION_FAILURE_CODES, value);
}

function isUnknownFailureCode(value: unknown): boolean {
  return value === null || includesValue(LETTER_GENERATION_UNKNOWN_FAILURE_CODES, value);
}

function isHttpsPolicyUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() !== value || value.length < 12 || value.length > MAX_POLICY_URL) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function isRetentionNotice(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 1
    && value.length <= MAX_RETENTION_NOTICE;
}

export function isUtcMonthStart(value: unknown): value is string {
  return isIsoDate(value) && value.endsWith("-01");
}

export function remainingBudgetMicros(monthlyLimitMicros: number, spentMicros: number, reservedMicros: number): number | null {
  if (!isNonNegativeInt(monthlyLimitMicros) || !isNonNegativeInt(spentMicros) || !isNonNegativeInt(reservedMicros)) {
    return null;
  }
  const used = spentMicros + reservedMicros;
  if (!Number.isSafeInteger(used)) return null;
  return Math.max(0, monthlyLimitMicros - used);
}

export function isLetterGenerationBillingPolicy(value: unknown): value is LetterGenerationBillingPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return hasExactKeys(item, POLICY_KEYS) && isPolicyVersion(item.version) && isRequiredName(item.providerName)
    && isRequiredName(item.modelName) && item.currency === "USD" && isNonNegativeInt(item.monthlyLimitMicros)
    && isNonNegativeInt(item.perCallLimitMicros) && isNonNegativeInt(item.inputRateMicrosPerMillion)
    && isNonNegativeInt(item.outputRateMicrosPerMillion) && isPositiveInt(item.maxOutputTokens)
    && typeof item.store === "boolean" && typeof item.trainingOptIn === "boolean"
    && isHttpsPolicyUrl(item.dataPolicyUrl) && isRetentionNotice(item.retentionNotice);
}

export function isLetterGenerationBudgetStatus(
  value: unknown,
  policy: LetterGenerationBillingPolicy,
): value is LetterGenerationBudgetStatus {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, BUDGET_KEYS) || !isUtcMonthStart(item.periodStart)) return false;
  if (!isNonNegativeInt(item.spentMicros) || !isNonNegativeInt(item.reservedMicros)
    || !isNonNegativeInt(item.remainingMicros)) {
    return false;
  }
  const remaining = remainingBudgetMicros(policy.monthlyLimitMicros, item.spentMicros, item.reservedMicros);
  return typeof item.blocked === "boolean" && remaining !== null && item.remainingMicros === (item.blocked ? 0 : remaining);
}

function isLegacyCapabilityFields(item: Record<string, unknown>): boolean {
  if (typeof item.available !== "boolean") return false;
  if (item.available) {
    return isPolicyVersion(item.policyVersion) && isRequiredName(item.providerName) && isRequiredName(item.modelName);
  }
  const policyOk = item.policyVersion === null || isPolicyVersion(item.policyVersion);
  return policyOk && isNullableName(item.providerName) && isNullableName(item.modelName);
}

function isTransmissionNotice(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 1
    && value.length <= MAX_TRANSMISSION_NOTICE;
}

export function isLetterGenerationTransmissionPolicy(value: unknown): value is LetterGenerationTransmissionPolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return hasExactKeys(item, TRANSMISSION_POLICY_KEYS) && isPolicyVersion(item.version)
    && isRequiredName(item.providerName) && isRequiredName(item.modelName)
    && typeof item.requiresReviewedText === "boolean" && isPositiveInt(item.maxChars)
    && item.maxChars <= MAX_REVIEWED_TRANSMISSION_LENGTH && isHttpsPolicyUrl(item.dataPolicyUrl)
    && isTransmissionNotice(item.notice) && typeof item.freeTierOnly === "boolean";
}

function isNullableReviewedTransmissionText(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value.length <= MAX_REVIEWED_TRANSMISSION_LENGTH
    && !value.includes("\0"));
}

function isPolicyBudgetPair(item: Record<string, unknown>): boolean {
  if (item.policy === null && item.budget === null) return true;
  if (item.policy === null || item.budget === null) return false;
  const policy = item.policy;
  const budget = item.budget;
  if (!isLetterGenerationBillingPolicy(policy) || !isLetterGenerationBudgetStatus(budget, policy)) {
    return false;
  }
  if (item.available) {
    return policy.version === item.policyVersion && policy.providerName === item.providerName
      && policy.modelName === item.modelName;
  }
  return item.policyVersion === null && item.providerName === null && item.modelName === null;
}

function isTransmissionPolicyConsistent(item: Record<string, unknown>): boolean {
  if (item.transmissionPolicy === null) return true;
  if (!isLetterGenerationTransmissionPolicy(item.transmissionPolicy)) return false;
  if (!item.available) return true;
  return item.transmissionPolicy.version === item.policyVersion
    && item.transmissionPolicy.providerName === item.providerName
    && item.transmissionPolicy.modelName === item.modelName;
}

export function isLetterGenerationCapability(value: unknown): value is LetterGenerationCapability {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const hasPolicy = hasOwn(item, "policy");
  const hasBudget = hasOwn(item, "budget");
  const hasTransmission = hasOwn(item, "transmissionPolicy");
  if (hasPolicy !== hasBudget) return false;
  if (hasTransmission && !hasPolicy) return false;
  if (hasPolicy) {
    const keys = hasTransmission ? CAPABILITY_KEYS_WITH_TRANSMISSION : CAPABILITY_KEYS_WITH_POLICY;
    if (!hasExactKeys(item, keys) || !isLegacyCapabilityFields(item) || !isPolicyBudgetPair(item)) return false;
    return hasTransmission ? isTransmissionPolicyConsistent(item) : true;
  }
  return hasExactKeys(item, CAPABILITY_KEYS) && isLegacyCapabilityFields(item);
}

export function letterGenerationPolicyOf(
  capability: LetterGenerationCapability | null,
): LetterGenerationBillingPolicy | null {
  return capability?.policy ?? null;
}

export function letterGenerationBudgetOf(
  capability: LetterGenerationCapability | null,
): LetterGenerationBudgetStatus | null {
  return capability?.budget ?? null;
}

export function letterGenerationTransmissionPolicyOf(
  capability: LetterGenerationCapability | null,
): LetterGenerationTransmissionPolicy | null {
  return capability?.transmissionPolicy ?? null;
}

export function generationRequiresReviewedText(capability: LetterGenerationCapability | null): boolean {
  return letterGenerationTransmissionPolicyOf(capability)?.requiresReviewedText === true;
}

export function reviewedTransmissionMaxChars(capability: LetterGenerationCapability | null): number {
  return letterGenerationTransmissionPolicyOf(capability)?.maxChars ?? MAX_REVIEWED_TRANSMISSION_LENGTH;
}

export function formatUsdFromMicros(micros: number): string | null {
  if (!isNonNegativeInt(micros)) return null;
  const whole = Math.floor(micros / MICRO_USD_PER_USD);
  const fraction = micros % MICRO_USD_PER_USD;
  if (fraction === 0) return `$${whole}`;
  const digits = String(fraction).padStart(6, "0").replace(/0+$/, "");
  const padded = digits.length < 2 ? digits.padEnd(2, "0") : digits;
  return `$${whole}.${padded}`;
}

export function letterGenerationBudgetPeriodLabel(periodStart: string): string {
  return `${periodStart}부터의 UTC 월`;
}

export function isLetterGenerationInputView(value: unknown): value is LetterGenerationInputView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return hasExactKeys(item, INPUT_KEYS) && isUuid(item.extractionId)
    && isPositiveInt(item.reviewRevision) && isLetterInputView(item);
}

function uniqueInputs(inputs: LetterGenerationInputView[]): boolean {
  if (inputs.length !== 2) return false;
  const kinds = new Set(inputs.map(item => item.kind));
  const versions = new Set(inputs.map(item => item.documentVersionId));
  const extractions = new Set(inputs.map(item => item.extractionId));
  return kinds.has("RESUME") && kinds.has("COVER_LETTER") && kinds.size === 2
    && versions.size === 2 && extractions.size === 2;
}

export function isLetterGenerationQuestionView(value: unknown): value is LetterGenerationQuestionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, QUESTION_KEYS) || !isUuid(item.questionId) || !isPositiveInt(item.position)) {
    return false;
  }
  if (typeof item.prompt !== "string") return false;
  const prompt = item.prompt.trim();
  if (prompt.length < 1 || prompt.length > MAX_PROMPT_LENGTH || item.prompt !== prompt) return false;
  if (!isLimitUnit(item.limitUnit) || !isSpacePolicy(item.spacePolicy)) return false;
  if (item.limitValue === null) return item.limitUnit === "UNKNOWN";
  return isPositiveInt(item.limitValue) && item.limitValue <= MAX_LIMIT_VALUE && item.limitUnit !== "UNKNOWN";
}

function uniqueQuestions(questions: LetterGenerationQuestionView[]): boolean {
  if (questions.length < 1 || questions.length > MAX_LETTER_QUESTIONS) return false;
  const ids = new Set<string>();
  const positions = new Set<number>();
  for (const question of questions) {
    if (ids.has(question.questionId) || positions.has(question.position)) return false;
    ids.add(question.questionId);
    positions.add(question.position);
  }
  for (let position = 1; position <= questions.length; position += 1) {
    if (!positions.has(position)) return false;
  }
  return true;
}

function isUsedSourceKinds(value: unknown, allowed: Set<string>): value is string[] {
  if (!Array.isArray(value) || value.length < 1) return false;
  const seen = new Set<string>();
  for (const kind of value) {
    if (typeof kind !== "string" || kind === "QUESTIONS" || !allowed.has(kind) || seen.has(kind)) return false;
    seen.add(kind);
  }
  return true;
}

export function isLetterGenerationCandidate(
  value: unknown,
  questions: LetterGenerationQuestionView[],
  inputs: LetterGenerationInputView[],
): value is LetterGenerationCandidate {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, CANDIDATE_KEYS) || !Array.isArray(item.answers) || !Array.isArray(item.warnings)) {
    return false;
  }
  if (item.answers.length !== questions.length) return false;
  if (item.warnings.length > MAX_WARNINGS) return false;
  if (!item.warnings.every(warning => typeof warning === "string" && warning.trim() === warning
    && warning.length >= 1 && warning.length <= MAX_WARNING_LENGTH)) {
    return false;
  }
  const allowed = new Set<string>(["POSTING", "QUESTION", ...inputs.map(input => input.kind)]);
  const questionIds = new Set(questions.map(question => question.questionId));
  const seen = new Set<string>();
  for (const answer of item.answers) {
    if (!answer || typeof answer !== "object") return false;
    const row = answer as Record<string, unknown>;
    if (!hasExactKeys(row, ANSWER_KEYS) || !isUuid(row.questionId) || !questionIds.has(row.questionId)
      || seen.has(row.questionId) || !isNormalizedAnswerText(row.text) || row.text.length > MAX_ANSWER_LENGTH
      || !isUsedSourceKinds(row.usedSourceKinds, allowed)) {
      return false;
    }
    seen.add(row.questionId);
  }
  return seen.size === questionIds.size;
}

function isSummaryStatusConsistent(item: Record<string, unknown>): boolean {
  if (!isLetterGenerationStatus(item.status) || !hasOwn(item, "failureCode") || !hasOwn(item, "startedAt")
    || !hasOwn(item, "completedAt") || !hasOwn(item, "importedLetterId")) {
    return false;
  }
  if (!isNullableDateTime(item.startedAt) || !isNullableDateTime(item.completedAt)) return false;
  if (item.importedLetterId !== null && !isUuid(item.importedLetterId)) return false;
  if (item.status === "QUEUED") {
    return item.startedAt === null && item.completedAt === null && item.failureCode === null
      && item.importedLetterId === null;
  }
  if (item.status === "RUNNING" || item.status === "DISPATCHED") {
    return isLetterGenerationDateTime(item.startedAt) && item.completedAt === null
      && item.failureCode === null && item.importedLetterId === null;
  }
  if (item.status === "SUCCEEDED") {
    return isLetterGenerationDateTime(item.startedAt) && isLetterGenerationDateTime(item.completedAt)
      && item.failureCode === null;
  }
  if (item.status === "FAILED") {
    return isLetterGenerationDateTime(item.completedAt) && isLetterGenerationFailureCode(item.failureCode)
      && item.importedLetterId === null;
  }
  return isLetterGenerationDateTime(item.completedAt) && isUnknownFailureCode(item.failureCode)
    && item.importedLetterId === null;
}

function isSummaryMetadata(
  item: Record<string, unknown>,
  expected?: { applicationId?: string; jobId?: string },
): boolean {
  if (!isUuid(item.id) || (expected?.jobId !== undefined && item.id !== expected.jobId)) return false;
  if (!isUuid(item.applicationId) || (expected?.applicationId !== undefined && item.applicationId !== expected.applicationId)) {
    return false;
  }
  if (!isNonNegativeInt(item.applicationRevision) || !isNonNegativeInt(item.preparationRevision)) return false;
  if (!isPolicyVersion(item.policyVersion) || !isRequiredName(item.providerName) || !isRequiredName(item.modelName)) {
    return false;
  }
  if (!hasOwn(item, "retryOf") || (item.retryOf !== null && !isUuid(item.retryOf)) || item.retryOf === item.id) {
    return false;
  }
  if (!isLetterGenerationDateTime(item.createdAt)) return false;
  return isSummaryStatusConsistent(item);
}

export function isLetterGenerationSummary(
  value: unknown,
  expected?: { applicationId?: string; jobId?: string },
): value is LetterGenerationSummary {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, SUMMARY_KEYS)) return false;
  if (SUMMARY_FORBIDDEN_KEYS.some(key => key in item)) return false;
  return isSummaryMetadata(item, expected);
}

export function isLetterGenerationView(
  value: unknown,
  expected?: { applicationId?: string; jobId?: string },
): value is LetterGenerationView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  const hasReview = hasOwn(item, "reviewedTransmissionText");
  if (!(hasReview ? hasExactKeys(item, VIEW_KEYS_WITH_REVIEW) : hasExactKeys(item, VIEW_KEYS))) return false;
  if (!isSummaryMetadata(item, expected)) return false;
  if (hasReview && !isNullableReviewedTransmissionText(item.reviewedTransmissionText)) return false;
  if (!hasOwn(item, "candidate") || !isLetterPosting(item.posting)) return false;
  if (!Array.isArray(item.inputs) || !item.inputs.every(isLetterGenerationInputView)) return false;
  if (!uniqueInputs(item.inputs as LetterGenerationInputView[])) return false;
  if (!Array.isArray(item.questions) || !item.questions.every(isLetterGenerationQuestionView)) return false;
  if (!uniqueQuestions(item.questions as LetterGenerationQuestionView[])) return false;
  if (item.status === "SUCCEEDED") {
    return isLetterGenerationCandidate(
      item.candidate,
      item.questions as LetterGenerationQuestionView[],
      item.inputs as LetterGenerationInputView[],
    );
  }
  return item.candidate === null;
}

export function isLetterGenerationSummaryPage(
  value: unknown,
  applicationId: string,
  expected?: { page: number; size: number },
): value is PageResult<LetterGenerationSummary> {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, PAGE_KEYS) || !Array.isArray(item.items)) return false;
  if (!isNonNegativeInt(item.page) || !isPositiveInt(item.size) || item.size > 100) return false;
  if (expected && (item.page !== expected.page || item.size !== expected.size)) return false;
  if (!isNonNegativeInt(item.totalElements) || !isNonNegativeInt(item.totalPages)) return false;
  if (item.items.length > item.size) return false;
  const ids = new Set<string>();
  for (const entry of item.items) {
    if (!isLetterGenerationSummary(entry, { applicationId })) return false;
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
  }
  return true;
}

export function isLetterGenerationCreateSuccessStatus(status: number): boolean {
  return status === 200 || status === 202;
}

export function isLetterGenerationImportSuccessStatus(status: number): boolean {
  return status === 200 || status === 201;
}

export function letterGenerationStatusLabel(status: LetterGenerationStatus): string {
  if (status === "QUEUED") return "생성 대기 중";
  if (status === "RUNNING") return "생성 준비 중";
  if (status === "DISPATCHED") return "외부 전송 후 결과 대기 중";
  if (status === "SUCCEEDED") return "수정안 생성 완료 · 가져오기 전";
  if (status === "OUTCOME_UNKNOWN") return "결과 불확실 · 자동 재호출 없음";
  return "생성 실패";
}

export function letterGenerationFailureLabel(code: LetterGenerationFailureCode): string {
  if (code === "OUTPUT_INVALID") return "생성된 답변 형식을 확인하지 못했습니다.";
  if (code === "OUTPUT_LIMIT_EXCEEDED") return "생성된 답변이 허용 길이를 넘었습니다.";
  if (code === "LIMIT_EXCEEDED") return "입력 또는 호출 한도를 넘어 생성을 중단했습니다.";
  if (code === "BUDGET_EXCEEDED") return "앱이 계산한 월 예산을 넘어 생성을 중단했습니다.";
  if (code === "QUOTA_EXCEEDED") return "무료 사용 한도를 넘어 생성을 중단했습니다. 유료로 자동 전환하지 않습니다.";
  if (code === "PROVIDER_ERROR") return "생성 제공자 처리 중 문제가 생겼습니다.";
  if (code === "TIMEOUT") return "제한 시간 안에 생성을 마치지 못했습니다.";
  return "생성 작업이 중간에 끊겼습니다.";
}

export function shouldPollLetterGeneration(status: LetterGenerationStatus | null): boolean {
  return status === "QUEUED" || status === "RUNNING" || status === "DISPATCHED";
}
