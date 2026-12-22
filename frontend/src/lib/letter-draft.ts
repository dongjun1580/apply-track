import { type PreparationView } from "./preparation-response.ts";
import {
  draftsFromLetter, letterAnswersSavePayload, letterConfirmationPayload, normalizeAnswerText, sameNormalizedAnswers,
  type LetterAnswerDraft,
} from "./letter-request.ts";
import { type LetterOrigin, type LetterStatus, type LetterView } from "./letter-response.ts";

export type LetterCreateAttempt = {
  requestId: string;
  preparationRevision: number;
};

export type LetterForkAttempt = {
  requestId: string;
};

export function canCreateManualLetter(preparation: PreparationView | null): boolean {
  if (!preparation || preparation.submissionStatus !== "PREPARING") return false;
  if (preparation.questions.length < 1) return false;
  return preparation.questions.every(question => question.confirmed);
}

export function canStartOrRetryManualLetterCreate(
  preparation: PreparationView | null,
  unresolvedCreate: boolean,
): boolean {
  if (!preparation) return false;
  if (unresolvedCreate) return true;
  return canCreateManualLetter(preparation);
}

export function createBlockedReason(preparation: PreparationView | null): string | null {
  if (!preparation) return "준비 내용을 확인한 뒤 직접 작성 초안을 만들 수 있습니다.";
  if (preparation.submissionStatus !== "PREPARING") {
    return "지원 완료된 지원에서는 새 직접 작성 초안을 만들 수 없습니다.";
  }
  if (preparation.questions.length < 1) return "확인한 문항이 1개 이상 있어야 직접 작성 초안을 만들 수 있습니다.";
  if (preparation.questions.some(question => !question.confirmed)) {
    return "모든 문항을 확인한 뒤에만 직접 작성 초안을 만들 수 있습니다.";
  }
  return null;
}

export function isLetterDraftDirty(drafts: LetterAnswerDraft[], saved: LetterView): boolean {
  const payload = letterAnswersSavePayload(saved.revision, drafts, saved.answers.map(answer => answer.questionId));
  if (!payload) return true;
  return !sameNormalizedAnswers(payload.answers, saved.answers);
}

export function confirmDiscardUnsavedLetterDraft(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 답변이 있습니다. 작성 중인 답변을 버리고 최신 초안을 불러올까요?");
}

export function shouldApplyLetterFetch(options: {
  dirty: boolean;
  explicitReload: boolean;
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  if (options.aborted || options.generation !== options.currentGeneration) return false;
  if (options.dirty && !options.explicitReload) return false;
  return true;
}

export function shouldClearLetterEditorOnLoad(hasView: boolean, identityChanged: boolean): boolean {
  return identityChanged || !hasView;
}

export function nextLetterCreateAttempt(
  previous: LetterCreateAttempt | null,
  preparationRevision: number,
  createId: () => string,
): LetterCreateAttempt {
  if (previous) return previous;
  return { requestId: createId(), preparationRevision };
}

export function nextLetterForkAttempt(
  previous: LetterForkAttempt | null,
  createId: () => string,
): LetterForkAttempt {
  if (previous) return previous;
  return { requestId: createId() };
}

export function nextAnswersSaveBody(previous: string | null, body: string): string {
  return previous === body ? previous : body;
}

export function letterReadonlyFromParent(submissionStatus: unknown): boolean {
  return submissionStatus === "SUBMITTED";
}

export function letterEditorReadonly(submissionStatus: unknown, letterStatus: unknown): boolean {
  return letterReadonlyFromParent(submissionStatus) || letterStatus === "CONFIRMED";
}

export function canStartOrRetryLetterFork(
  submissionStatus: unknown,
  letterStatus: unknown,
  unresolvedFork: boolean,
): boolean {
  if (letterStatus !== "CONFIRMED") return false;
  if (unresolvedFork) return true;
  return submissionStatus === "PREPARING";
}

export function canConfirmLetter(
  submissionStatus: unknown,
  letterStatus: unknown,
  unresolvedConfirm: boolean,
): boolean {
  if (letterStatus === "CONFIRMED") return unresolvedConfirm;
  if (letterStatus !== "DRAFT") return false;
  if (unresolvedConfirm) return true;
  return submissionStatus === "PREPARING";
}

export function confirmationReady(
  view: LetterView,
  drafts: LetterAnswerDraft[],
  reviewed: boolean,
  siteLimitsReviewed: boolean,
): boolean {
  return letterConfirmationPayload(view.revision, drafts, view.answers, reviewed, siteLimitsReviewed) !== null;
}

export function applySavedLetter(view: LetterView): { view: LetterView; drafts: LetterAnswerDraft[] } {
  return { view, drafts: draftsFromLetter(view) };
}

export function updateLetterDraft(
  drafts: LetterAnswerDraft[],
  questionId: string,
  text: string,
): LetterAnswerDraft[] {
  return drafts.map(draft => draft.questionId === questionId ? { ...draft, text } : draft);
}

export function normalizedDraftTexts(drafts: LetterAnswerDraft[]): { questionId: string; text: string }[] | null {
  const answers: { questionId: string; text: string }[] = [];
  for (const draft of drafts) {
    const text = normalizeAnswerText(draft.text);
    if (text === null) return null;
    answers.push({ questionId: draft.questionId, text });
  }
  return answers;
}

export function confirmedAnswerCopyText(view: LetterView, questionId: string): string | null {
  if (view.status !== "CONFIRMED") return null;
  const answer = view.answers.find(item => item.questionId === questionId);
  return answer ? answer.text : null;
}

export function confirmedAllCopyText(view: LetterView): string | null {
  if (view.status !== "CONFIRMED") return null;
  return [...view.answers]
    .sort((left, right) => left.position - right.position)
    .map(answer => `${answer.prompt}\n${answer.text}`)
    .join("\n\n");
}

export function copyUsesPersistedConfirmedView(view: LetterView, drafts: LetterAnswerDraft[]): boolean {
  if (view.status !== "CONFIRMED") return false;
  return confirmedAllCopyText(view) !== null && drafts.every(draft => {
    const persisted = view.answers.find(answer => answer.questionId === draft.questionId);
    return persisted !== undefined;
  });
}

export function letterStatusLabel(status: LetterStatus, origin: LetterOrigin = "MANUAL"): string {
  if (status === "CONFIRMED") return origin === "AI" ? "AI 확정본" : "확정본";
  return origin === "AI" ? "AI 수정안 초안" : "직접 작성 초안";
}
