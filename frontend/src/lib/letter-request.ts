import { isUuid } from "./application-response.ts";
import { isBlankAnswerText, knownCharacterLimitExceeded } from "./letter-count.ts";
import {
  hasDisallowedAnswerControl, isNormalizedAnswerText, MAX_ANSWER_LENGTH, MAX_LETTER_QUESTIONS,
  type LetterAnswerView, type LetterView,
} from "./letter-response.ts";

export type LetterCreateRequest = {
  requestId: string;
  preparationRevision: number;
};

export type LetterAnswerInput = {
  questionId: string;
  text: string;
};

export type LetterAnswersSaveRequest = {
  revision: number;
  answers: LetterAnswerInput[];
};

export type LetterConfirmationRequest = {
  revision: number;
  answers: LetterAnswerInput[];
  reviewed: true;
  siteLimitsReviewed: true;
};

export type LetterForkRequest = {
  requestId: string;
};

export type LetterAnswerDraft = {
  questionId: string;
  text: string;
};

export function normalizeAnswerText(value: string): string | null {
  if (typeof value !== "string" || hasDisallowedAnswerControl(value)) return null;
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized.length > MAX_ANSWER_LENGTH || !isNormalizedAnswerText(normalized)) return null;
  return normalized;
}

export function draftsFromLetter(view: LetterView): LetterAnswerDraft[] {
  return view.answers.map(answer => ({ questionId: answer.questionId, text: answer.text }));
}

export function letterCreatePayload(requestId: string, preparationRevision: number): LetterCreateRequest | null {
  if (!isUuid(requestId) || !Number.isSafeInteger(preparationRevision) || preparationRevision < 0) return null;
  return { requestId, preparationRevision };
}

export function letterForkPayload(requestId: string): LetterForkRequest | null {
  return isUuid(requestId) ? { requestId } : null;
}

export function letterAnswersSavePayload(
  revision: number,
  drafts: LetterAnswerDraft[],
  snapshotIds: string[],
): LetterAnswersSaveRequest | null {
  if (!Number.isSafeInteger(revision) || revision < 0) return null;
  if (drafts.length < 1 || drafts.length > MAX_LETTER_QUESTIONS || snapshotIds.length !== drafts.length) return null;
  const snapshot = new Set(snapshotIds);
  if (snapshot.size !== snapshotIds.length || snapshotIds.some(id => !isUuid(id))) return null;
  const answers: LetterAnswerInput[] = [];
  const seen = new Set<string>();
  for (const draft of drafts) {
    if (!isUuid(draft.questionId) || !snapshot.has(draft.questionId) || seen.has(draft.questionId)) return null;
    const text = normalizeAnswerText(draft.text);
    if (text === null) return null;
    seen.add(draft.questionId);
    answers.push({ questionId: draft.questionId, text });
  }
  if (seen.size !== snapshot.size) return null;
  return { revision, answers };
}

export function confirmationAnswersIssue(
  answers: LetterAnswerInput[],
  snapshot: LetterAnswerView[],
): string | null {
  if (answers.length !== snapshot.length) return "문항과 답변 수가 맞지 않습니다.";
  const byId = new Map(snapshot.map(answer => [answer.questionId, answer]));
  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    if (!question) return "문항과 답변이 맞지 않습니다.";
    if (isBlankAnswerText(answer.text)) return "모든 문항에 공백만이 아닌 답변이 있어야 확정할 수 있습니다.";
    if (knownCharacterLimitExceeded(answer.text, question.limitValue, question.limitUnit, question.spacePolicy)) {
      return "글자 수 제한을 초과한 답변이 있어 확정할 수 없습니다. 작성 중인 답변은 유지됩니다.";
    }
  }
  return null;
}

export function letterConfirmationPayload(
  revision: number,
  drafts: LetterAnswerDraft[],
  snapshot: LetterAnswerView[],
  reviewed: boolean,
  siteLimitsReviewed: boolean,
): LetterConfirmationRequest | null {
  if (reviewed !== true || siteLimitsReviewed !== true) return null;
  const saved = letterAnswersSavePayload(revision, drafts, snapshot.map(answer => answer.questionId));
  if (!saved) return null;
  if (confirmationAnswersIssue(saved.answers, snapshot)) return null;
  return { revision: saved.revision, answers: saved.answers, reviewed: true, siteLimitsReviewed: true };
}

export function sameNormalizedAnswers(left: LetterAnswerInput[], right: LetterAnswerView[] | LetterAnswerInput[]): boolean {
  if (left.length !== right.length) return false;
  const rightById = new Map(right.map(item => [item.questionId, item.text]));
  return left.every(item => rightById.get(item.questionId) === item.text);
}
