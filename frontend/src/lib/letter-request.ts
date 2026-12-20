import { isUuid } from "./application-response.ts";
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

export function sameNormalizedAnswers(left: LetterAnswerInput[], right: LetterAnswerView[] | LetterAnswerInput[]): boolean {
  if (left.length !== right.length) return false;
  const rightById = new Map(right.map(item => [item.questionId, item.text]));
  return left.every(item => rightById.get(item.questionId) === item.text);
}
