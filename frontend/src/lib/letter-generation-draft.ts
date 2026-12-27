import { isUuid } from "./application-response.ts";
import type { ApplicationDetail } from "./application-response.ts";
import type { ExtractionView } from "./document-extraction-response.ts";
import type { PreparationView } from "./preparation-response.ts";
import { sourceForKind, type SourceSelectionView, type SourceView } from "./source-response.ts";
import {
  isExpectedGenerationName, letterGenerationCreatePayload, type LetterGenerationCreateRequest,
  type LetterGenerationInputRequest, type ReviewedGenerationTransmission,
} from "./letter-generation-request.ts";
import {
  generationRequiresReviewedText, letterGenerationBudgetOf, letterGenerationPolicyOf,
  letterGenerationTransmissionPolicyOf, reviewedTransmissionMaxChars, type LetterGenerationCapability,
  type LetterGenerationView,
} from "./letter-generation-response.ts";
import { isReviewedTransmissionTextReady } from "./letter-generation-transmission.ts";

export type LetterGenerationCreateAttempt = {
  requestId: string;
  body: string;
  retryOf: string | null;
};

export type LetterGenerationImportAttempt = {
  requestId: string;
  body: string;
};

export type SelectedGenerationSources = {
  resume: SourceView;
  coverLetter: SourceView;
};

export function selectedGenerationSources(sources: SourceSelectionView | null): SelectedGenerationSources | null {
  if (!sources) return null;
  const resume = sourceForKind(sources.sources, "RESUME");
  const coverLetter = sourceForKind(sources.sources, "COVER_LETTER");
  if (!resume || !coverLetter) return null;
  return { resume, coverLetter };
}

export function reviewedExtractionsForVersion(items: ExtractionView[], documentVersionId: string): ExtractionView[] {
  return items.filter(item => item.documentVersionId === documentVersionId
    && item.status === "SUCCEEDED" && item.reviewed === true && item.revision >= 1);
}

export function generationBlockedReason(options: {
  application: ApplicationDetail | null;
  preparation: PreparationView | null;
  sources: SourceSelectionView | null;
  capability: LetterGenerationCapability | null;
  resumeExtraction: ExtractionView | null;
  coverLetterExtraction: ExtractionView | null;
}): string | null {
  if (!options.application || !options.preparation || !options.sources) {
    return "지원·준비·기본 문서 선택을 확인한 뒤 수정안을 만들 수 있습니다.";
  }
  if (options.application.submissionStatus !== "PREPARING" || options.preparation.submissionStatus !== "PREPARING") {
    return "지원 완료된 지원에서는 새 수정안을 만들 수 없습니다. 기존 작업은 조회할 수 있습니다.";
  }
  if (options.preparation.questions.length < 1) {
    return "확인한 문항이 1개 이상 있어야 수정안을 만들 수 있습니다.";
  }
  if (options.preparation.questions.some(question => !question.confirmed)) {
    return "모든 문항을 확인한 뒤에만 수정안을 만들 수 있습니다.";
  }
  const selected = selectedGenerationSources(options.sources);
  if (!selected) return "이력서와 자기소개서 버전을 모두 선택한 뒤에만 수정안을 만들 수 있습니다.";
  if (!options.resumeExtraction || options.resumeExtraction.documentVersionId !== selected.resume.documentVersionId) {
    return "선택한 이력서 버전의 검토된 읽기 결과를 골라 주세요.";
  }
  if (!options.coverLetterExtraction
    || options.coverLetterExtraction.documentVersionId !== selected.coverLetter.documentVersionId) {
    return "선택한 자기소개서 버전의 검토된 읽기 결과를 골라 주세요.";
  }
  if (!options.capability) return "생성 가능 여부를 확인한 뒤 요청할 수 있습니다.";
  if (!options.capability.available || !options.capability.policyVersion) {
    return "생성 제공자가 아직 준비되지 않았습니다. 기존 성공 작업의 가져오기는 할 수 있습니다.";
  }
  if (!currentGenerationConsentTarget(options.capability)) {
    return "현재 전송 대상의 제공자와 모델을 확인한 뒤 요청할 수 있습니다.";
  }
  if (generationBudgetExhausted(options.capability)) {
    return "이번 달 앱 계산 예산이 남아 있지 않아 새 요청을 보낼 수 없습니다. 기존 작업 조회와 가져오기는 할 수 있습니다.";
  }
  return null;
}

export function generationBudgetExhausted(capability: LetterGenerationCapability | null): boolean {
  const budget = letterGenerationBudgetOf(capability);
  return budget !== null && budget.remainingMicros <= 0;
}

export function generationHasBillingPolicy(capability: LetterGenerationCapability | null): boolean {
  return letterGenerationPolicyOf(capability) !== null && letterGenerationBudgetOf(capability) !== null;
}

export function currentGenerationConsentTarget(capability: LetterGenerationCapability | null): {
  policyVersion: string;
  expectedProviderName: string;
  expectedModelName: string;
} | null {
  if (!capability?.available || !capability.policyVersion) return null;
  if (!isExpectedGenerationName(capability.providerName) || !isExpectedGenerationName(capability.modelName)) {
    return null;
  }
  return {
    policyVersion: capability.policyVersion,
    expectedProviderName: capability.providerName,
    expectedModelName: capability.modelName,
  };
}

export function reviewedTransmissionPayload(
  capability: LetterGenerationCapability | null,
  text: string | null | undefined,
  privacyConfirmed: boolean,
): ReviewedGenerationTransmission | null | undefined {
  if (!generationRequiresReviewedText(capability)) return undefined;
  if (!privacyConfirmed || typeof text !== "string") return null;
  if (!isReviewedTransmissionTextReady(text, reviewedTransmissionMaxChars(capability))) return null;
  return { text, confirmed: true };
}

export function buildLetterGenerationCreateRequest(options: {
  requestId: string;
  applicationRevision: number;
  preparationRevision: number;
  inputs: LetterGenerationInputRequest[];
  capability: LetterGenerationCapability | null;
  retryOf: string | null;
  possibleDuplicateCostAcknowledged: boolean;
  reviewedTransmissionText?: string | null;
  privacyConfirmed?: boolean;
}): LetterGenerationCreateRequest | null {
  const target = currentGenerationConsentTarget(options.capability);
  if (!target) return null;
  const reviewedTransmission = reviewedTransmissionPayload(
    options.capability,
    options.reviewedTransmissionText,
    options.privacyConfirmed === true,
  );
  if (reviewedTransmission === null) return null;
  return letterGenerationCreatePayload({
    requestId: options.requestId,
    applicationRevision: options.applicationRevision,
    preparationRevision: options.preparationRevision,
    inputs: options.inputs,
    incompleteSourceAcknowledged: true,
    externalTransmissionConfirmed: true,
    policyVersion: target.policyVersion,
    retryOf: options.retryOf,
    possibleDuplicateCostAcknowledged: options.possibleDuplicateCostAcknowledged,
    expectedProviderName: target.expectedProviderName,
    expectedModelName: target.expectedModelName,
    ...(reviewedTransmission ? { reviewedTransmission } : {}),
  });
}

export function providerUnavailableBanner(capability: LetterGenerationCapability | null): string | null {
  if (!capability || capability.available) return null;
  if (letterGenerationTransmissionPolicyOf(capability)) {
    return "생성 제공자 키가 없거나 무료 계정 확인이 끝나지 않았습니다. 공개된 전송 정책은 확인할 수 있습니다. 새 요청은 할 수 없고, 이미 성공한 수정안은 가져와 볼 수 있습니다.";
  }
  if (generationHasBillingPolicy(capability)) {
    return "생성 제공자 키가 없거나 아직 켜지지 않았습니다. 공개된 비용과 보관 정책은 확인할 수 있습니다. 새 요청은 할 수 없고, 이미 성공한 수정안은 가져와 볼 수 있습니다.";
  }
  return "생성 제공자가 아직 준비되지 않았습니다. 새 요청은 할 수 없고, 이미 성공한 수정안은 가져와 볼 수 있습니다.";
}

export function generationBudgetExhaustedBanner(capability: LetterGenerationCapability | null): string | null {
  if (!capability?.available || !generationBudgetExhausted(capability)) return null;
  return "이번 달 앱 계산 예산이 남아 있지 않아 새 요청을 보낼 수 없습니다. 기존 작업 조회와 가져오기는 할 수 있습니다.";
}

export function canStartLetterGeneration(options: {
  application: ApplicationDetail | null;
  preparation: PreparationView | null;
  sources: SourceSelectionView | null;
  capability: LetterGenerationCapability | null;
  resumeExtraction: ExtractionView | null;
  coverLetterExtraction: ExtractionView | null;
  unresolvedCreate: boolean;
}): boolean {
  if (options.unresolvedCreate) return true;
  return generationBlockedReason(options) === null;
}

export function canRetryLetterGenerationNow(options: {
  capability: LetterGenerationCapability | null;
  capabilityRefreshRequired: boolean;
  unresolvedCreate: boolean;
}): boolean {
  if (options.unresolvedCreate) return true;
  if (options.capabilityRefreshRequired) return false;
  if (!currentGenerationConsentTarget(options.capability)) return false;
  return !generationBudgetExhausted(options.capability);
}

export function canImportLetterGeneration(
  submissionStatus: unknown,
  job: LetterGenerationView | null,
  unresolvedImport: boolean,
): boolean {
  if (!job || job.status !== "SUCCEEDED" || !job.candidate) return false;
  if (unresolvedImport) return true;
  if (job.importedLetterId) return true;
  return submissionStatus === "PREPARING";
}

export function nextLetterGenerationCreateAttempt(
  previous: LetterGenerationCreateAttempt | null,
  payload: LetterGenerationCreateRequest | null,
): LetterGenerationCreateAttempt | null {
  if (previous) return previous;
  if (!payload) return null;
  const valid = letterGenerationCreatePayload(payload);
  if (!valid) return null;
  return { requestId: valid.requestId, body: JSON.stringify(valid), retryOf: valid.retryOf };
}

export function nextLetterGenerationImportAttempt(
  previous: LetterGenerationImportAttempt | null,
  requestId: string,
): LetterGenerationImportAttempt | null {
  if (previous) return previous;
  if (!isUuid(requestId)) return null;
  return { requestId, body: JSON.stringify({ requestId }) };
}

export function isLetterGenerationPolicyChanged(status: number, code: unknown): boolean {
  return status === 409 && code === "GENERATION_POLICY_CHANGED";
}

export function isLetterGenerationPrivacyReviewRequired(status: number, code: unknown): boolean {
  return (status === 400 || status === 409) && code === "GENERATION_PRIVACY_REVIEW_REQUIRED";
}

export function isConfirmedLetterGenerationCreateFailure(status: number, code: unknown): boolean {
  if (isLetterGenerationPrivacyReviewRequired(status, code)) return true;
  if (status === 400 || status === 404 || status === 413 || status === 429 || status === 503) return true;
  if (status === 409 && (code === "REQUEST_CONFLICT" || code === "REVISION_CONFLICT"
    || code === "PREPARATION_CLOSED" || code === "QUESTIONS_NOT_CONFIRMED" || code === "SOURCE_REQUIRED"
    || code === "SOURCE_TEXT_MISSING" || code === "GENERATION_IN_PROGRESS"
    || code === "GENERATION_POLICY_CHANGED")) {
    return true;
  }
  return false;
}

export function isConfirmedLetterGenerationImportFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404 || status === 413) return true;
  if (status === 409 && (code === "REQUEST_CONFLICT" || code === "REVISION_CONFLICT"
    || code === "PREPARATION_CLOSED" || code === "GENERATION_STALE" || code === "GENERATION_NOT_SUCCEEDED")) {
    return true;
  }
  return false;
}

export function generationInputsFromSelection(
  resume: ExtractionView,
  coverLetter: ExtractionView,
): LetterGenerationInputRequest[] | null {
  if (resume.documentVersionId === coverLetter.documentVersionId) return null;
  if (resume.status !== "SUCCEEDED" || !resume.reviewed || resume.revision < 1) return null;
  if (coverLetter.status !== "SUCCEEDED" || !coverLetter.reviewed || coverLetter.revision < 1) return null;
  return [
    {
      kind: "RESUME",
      documentVersionId: resume.documentVersionId,
      extractionId: resume.id,
      reviewRevision: resume.revision,
    },
    {
      kind: "COVER_LETTER",
      documentVersionId: coverLetter.documentVersionId,
      extractionId: coverLetter.id,
      reviewRevision: coverLetter.revision,
    },
  ];
}

export function shouldApplyLetterGenerationFetch(options: {
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  return !options.aborted && options.generation === options.currentGeneration;
}

export function retryRequiresDuplicateCostAck(job: LetterGenerationView | null): boolean {
  return job?.status === "OUTCOME_UNKNOWN";
}

export function retryDuplicateAckLabel(capability: LetterGenerationCapability | null): string {
  if (letterGenerationTransmissionPolicyOf(capability)?.freeTierOnly) {
    return "이전 호출이 이미 처리되었을 수 있음을 확인했습니다. 유료로 자동 전환하지 않습니다.";
  }
  return "이전 호출 비용이 이미 발생했을 수 있음을 확인했습니다.";
}

export function storedReviewedTransmissionText(job: LetterGenerationView | null): string | null {
  return typeof job?.reviewedTransmissionText === "string" ? job.reviewedTransmissionText : null;
}

export function canRetryLetterGeneration(job: LetterGenerationView | null): boolean {
  return job !== null && (job.status === "FAILED" || job.status === "OUTCOME_UNKNOWN");
}
