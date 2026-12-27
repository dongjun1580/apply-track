import { isUuid } from "./application-response.ts";
import { apiExtractionPreviewPath } from "./document-extraction-query.ts";
import {
  isExtractionPreview, type ExtractionPreview,
} from "./document-extraction-response.ts";
import { MAX_REVIEWED_TRANSMISSION_LENGTH } from "./letter-generation-request.ts";
import type { LetterGenerationQuestionView } from "./letter-generation-response.ts";
import {
  limitUnitLabel, spacePolicyLabel, type LimitUnit, type SpacePolicy,
} from "./preparation-response.ts";

export const REVIEWED_TRANSMISSION_PREVIEW_SIZE = 50;
export const REVIEWED_TRANSMISSION_EMAIL_MASK = "[이메일 가림]";
export const REVIEWED_TRANSMISSION_PHONE_MASK = "[전화번호 가림]";
export const REVIEWED_TRANSMISSION_RRN_MASK = "[주민등록번호 가림]";

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const KOREAN_PHONE_PATTERN = /(?:\+82[-\s.]?|0)(?:1[016789]|2|[3-6][1-5]|70)[-\s.]?\d{3,4}[-\s.]?\d{4}/g;
const RRN_PATTERN = /\b\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-4]\d{6}\b/g;
const SECRET_PATTERN = /(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/g;

export type ReviewedTransmissionQuestion = {
  position: number;
  prompt: string;
  limitValue: number | null;
  limitUnit: LetterGenerationQuestionView["limitUnit"];
  spacePolicy: LetterGenerationQuestionView["spacePolicy"];
};

export type ReviewedTransmissionDraftInput = {
  resumeText: string;
  coverLetterText: string;
  companyName: string;
  postingTitle: string;
  jobDescription: string | null;
  qualifications: string | null;
  questions: ReviewedTransmissionQuestion[];
};

export type ReviewedTransmissionMaskSuggestion = {
  text: string;
  emailCount: number;
  phoneCount: number;
  rrnCount: number;
};

export type ReviewedTransmissionPrivacyHints = {
  email: boolean;
  phone: boolean;
  rrn: boolean;
  secret: boolean;
};

export type ReviewedTransmissionSeedKeyOptions = {
  applicationId: string;
  resume: { id: string; documentVersionId: string; revision: number };
  coverLetter: { id: string; documentVersionId: string; revision: number };
  posting: {
    companyName: string;
    postingTitle: string;
    jobDescription: string | null;
    qualifications: string | null;
  };
  questions: Array<{
    id: string;
    position: number;
    prompt: string;
    limitValue: number | null;
    limitUnit: LimitUnit;
    spacePolicy: SpacePolicy;
  }>;
};

function countMatches(text: string, pattern: RegExp): number {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return [...text.matchAll(new RegExp(pattern.source, flags))].length;
}

function replaceMatches(text: string, pattern: RegExp, replacement: string): string {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return text.replace(new RegExp(pattern.source, flags), replacement);
}

function section(title: string, body: string): string {
  return `[${title}]\n${body}`;
}

function questionBlock(question: ReviewedTransmissionQuestion): string {
  const limit = question.limitValue === null
    ? "없음"
    : `${question.limitValue} · ${limitUnitLabel(question.limitUnit)}`;
  return [
    `${question.position}. ${question.prompt}`,
    `제한: ${limit}`,
    `공백: ${spacePolicyLabel(question.spacePolicy)}`,
  ].join("\n");
}

export function reviewedTransmissionSeedKey(options: ReviewedTransmissionSeedKeyOptions): string {
  const questions = [...options.questions].sort((left, right) => left.position - right.position);
  return JSON.stringify([
    options.applicationId,
    [options.resume.id, options.resume.documentVersionId, options.resume.revision],
    [options.coverLetter.id, options.coverLetter.documentVersionId, options.coverLetter.revision],
    [
      options.posting.companyName,
      options.posting.postingTitle,
      options.posting.jobDescription,
      options.posting.qualifications,
    ],
    questions.map(question => [
      question.id,
      question.position,
      question.prompt,
      question.limitValue,
      question.limitUnit,
      question.spacePolicy,
    ]),
  ]);
}

export function composeReviewedTransmissionDraft(input: ReviewedTransmissionDraftInput): string {
  const questions = [...input.questions].sort((left, right) => left.position - right.position);
  return [
    section("이력서", input.resumeText),
    section("자기소개서", input.coverLetterText),
    section("회사", input.companyName),
    section("모집명", input.postingTitle),
    section("공고 본문", input.jobDescription ?? "없음"),
    section("자격 요건", input.qualifications ?? "없음"),
    section("문항", questions.map(questionBlock).join("\n\n")),
  ].join("\n\n");
}

export function reviewedTransmissionContainsFileMetadata(
  text: string,
  metadata: readonly string[],
): boolean {
  return metadata.some(value => value.length > 0 && text.includes(value));
}

export function suggestReviewedTransmissionMasks(text: string): ReviewedTransmissionMaskSuggestion {
  const emailCount = countMatches(text, EMAIL_PATTERN);
  const afterEmail = replaceMatches(text, EMAIL_PATTERN, REVIEWED_TRANSMISSION_EMAIL_MASK);
  const phoneCount = countMatches(afterEmail, KOREAN_PHONE_PATTERN);
  const afterPhone = replaceMatches(afterEmail, KOREAN_PHONE_PATTERN, REVIEWED_TRANSMISSION_PHONE_MASK);
  const rrnCount = countMatches(afterPhone, RRN_PATTERN);
  return {
    text: replaceMatches(afterPhone, RRN_PATTERN, REVIEWED_TRANSMISSION_RRN_MASK),
    emailCount,
    phoneCount,
    rrnCount,
  };
}

export function reviewedTransmissionPrivacyHints(text: string): ReviewedTransmissionPrivacyHints {
  return {
    email: countMatches(text, EMAIL_PATTERN) > 0,
    phone: countMatches(text, KOREAN_PHONE_PATTERN) > 0,
    rrn: countMatches(text, RRN_PATTERN) > 0,
    secret: countMatches(text, SECRET_PATTERN) > 0,
  };
}

export function reviewedTransmissionHasSuggestedMasks(suggestion: ReviewedTransmissionMaskSuggestion): boolean {
  return suggestion.emailCount + suggestion.phoneCount + suggestion.rrnCount > 0;
}

export function isReviewedTransmissionTextReady(text: string, maxChars: number): boolean {
  const limit = Number.isSafeInteger(maxChars) && maxChars >= 1
    ? Math.min(maxChars, MAX_REVIEWED_TRANSMISSION_LENGTH)
    : MAX_REVIEWED_TRANSMISSION_LENGTH;
  return text.trim().length >= 1 && text.length >= 1 && text.length <= limit && !text.includes("\0");
}

export function joinExtractionPreviewPages(
  pages: ExtractionPreview[],
  expected: { extractionId: string; documentVersionId: string; charCount: number | null },
): string | null {
  if (!isUuid(expected.extractionId) || !isUuid(expected.documentVersionId) || pages.length < 1) return null;
  const first = pages[0];
  if (first.extractionId !== expected.extractionId || first.documentVersionId !== expected.documentVersionId) {
    return null;
  }
  if (first.page !== 0 || first.totalPages < 1 || pages.length !== first.totalPages) return null;
  const chunks: string[] = [];
  let expectedPosition = 1;
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    if (page.extractionId !== expected.extractionId || page.documentVersionId !== expected.documentVersionId) {
      return null;
    }
    if (page.page !== index || page.size !== first.size || page.totalPages !== first.totalPages
      || page.totalElements !== first.totalElements) {
      return null;
    }
    for (const item of page.items) {
      if (item.position !== expectedPosition) return null;
      chunks.push(item.text);
      expectedPosition += 1;
    }
  }
  if (expectedPosition - 1 !== first.totalElements) return null;
  const text = chunks.join("");
  if (expected.charCount !== null && text.length !== expected.charCount) return null;
  return text.length >= 1 ? text : null;
}

export async function loadAllExtractionPreviewText(options: {
  extractionId: string;
  documentVersionId: string;
  charCount: number | null;
  signal: AbortSignal;
}): Promise<string> {
  const pages: ExtractionPreview[] = [];
  let page = 0;
  let totalPages = 1;
  while (page < totalPages) {
    const response = await fetch(
      apiExtractionPreviewPath(options.extractionId, {
        page, size: REVIEWED_TRANSMISSION_PREVIEW_SIZE,
      }),
      { signal: options.signal, cache: "no-store" },
    );
    if (!response.ok) {
      throw new Error(response.status === 401 ? "로그인 후 읽은 내용을 확인할 수 있습니다."
        : response.status === 404 ? "읽기 결과를 찾지 못했습니다."
        : response.status === 409 ? "아직 미리보기를 열 수 없습니다."
        : "읽은 내용을 불러오지 못했습니다.");
    }
    const data: unknown = await response.json();
    if (!isExtractionPreview(data, {
      extractionId: options.extractionId,
      documentVersionId: options.documentVersionId,
      page,
      size: REVIEWED_TRANSMISSION_PREVIEW_SIZE,
    })) {
      throw new Error("미리보기 응답을 확인하지 못했습니다.");
    }
    pages.push(data);
    totalPages = data.totalPages;
    page += 1;
    if (page > 100) throw new Error("읽은 내용을 모두 불러오지 못했습니다.");
  }
  const text = joinExtractionPreviewPages(pages, {
    extractionId: options.extractionId,
    documentVersionId: options.documentVersionId,
    charCount: options.charCount,
  });
  if (text === null) throw new Error("읽은 내용 전체를 확인하지 못했습니다.");
  return text;
}

export function retryReviewedTransmissionSeed(stored: string | null | undefined): string {
  return typeof stored === "string" ? stored : "";
}

export function extractionPreviewApiPath(extractionId: string, page: number): string {
  return apiExtractionPreviewPath(extractionId, { page, size: REVIEWED_TRANSMISSION_PREVIEW_SIZE });
}
