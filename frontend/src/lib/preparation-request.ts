import { isUuid } from "./application-response.ts";
import {
  isLimitUnit, isSpacePolicy, MAX_LIMIT_VALUE, MAX_PROMPT_LENGTH, MAX_QUESTIONS,
  type LimitUnit, type QuestionView, type SpacePolicy,
} from "./preparation-response.ts";

export type QuestionInput = {
  id: string;
  prompt: string;
  limitValue: number | null;
  limitUnit: LimitUnit;
  spacePolicy: SpacePolicy;
  confirmed: boolean;
};

export type QuestionDraft = QuestionInput & { limitText: string };

export type CaptureAttachRequest = {
  requestId: string;
  fileId: string;
  revision: number;
};

export type QuestionsSaveRequest = {
  revision: number;
  questions: QuestionInput[];
};

export function emptyQuestionDraft(id: string): QuestionDraft {
  return {
    id,
    prompt: "",
    limitText: "",
    limitValue: null,
    limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN",
    confirmed: false,
  };
}

export function questionDraftFromView(question: QuestionView): QuestionDraft {
  return {
    id: question.id,
    prompt: question.prompt,
    limitText: question.limitValue === null ? "" : String(question.limitValue),
    limitValue: question.limitValue,
    limitUnit: question.limitUnit,
    spacePolicy: question.spacePolicy,
    confirmed: question.confirmed,
  };
}

export function draftsFromView(questions: QuestionView[]): QuestionDraft[] {
  return questions.map(questionDraftFromView);
}

export function normalizePrompt(value: string): string | null {
  const prompt = value.trim();
  return prompt.length >= 1 && prompt.length <= MAX_PROMPT_LENGTH ? prompt : null;
}

export function parseLimitValue(limitText: string): number | null | undefined {
  const trimmed = limitText.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_LIMIT_VALUE) return undefined;
  return value;
}

export function normalizeQuestionInput(draft: QuestionDraft): QuestionInput | null {
  if (!isUuid(draft.id) || !isSpacePolicy(draft.spacePolicy) || typeof draft.confirmed !== "boolean") return null;
  const prompt = normalizePrompt(draft.prompt);
  if (!prompt) return null;
  const limitValue = parseLimitValue(draft.limitText);
  if (limitValue === undefined) return null;
  if (limitValue === null) {
    return { id: draft.id, prompt, limitValue: null, limitUnit: "UNKNOWN", spacePolicy: draft.spacePolicy, confirmed: draft.confirmed };
  }
  if (!isLimitUnit(draft.limitUnit) || draft.limitUnit === "UNKNOWN") return null;
  return {
    id: draft.id, prompt, limitValue, limitUnit: draft.limitUnit, spacePolicy: draft.spacePolicy, confirmed: draft.confirmed,
  };
}

export function questionsSavePayload(revision: number, drafts: QuestionDraft[]): QuestionsSaveRequest | null {
  if (!Number.isSafeInteger(revision) || revision < 0 || drafts.length > MAX_QUESTIONS) return null;
  const questions: QuestionInput[] = [];
  const ids = new Set<string>();
  for (const draft of drafts) {
    const input = normalizeQuestionInput(draft);
    if (!input || ids.has(input.id)) return null;
    ids.add(input.id);
    questions.push(input);
  }
  return { revision, questions };
}

export function captureAttachPayload(requestId: string, fileId: string, revision: number): CaptureAttachRequest | null {
  if (!isUuid(requestId) || !isUuid(fileId) || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { requestId, fileId, revision };
}

export function sameQuestionInputs(left: QuestionInput[], right: QuestionInput[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return item.id === other.id && item.prompt === other.prompt && item.limitValue === other.limitValue
      && item.limitUnit === other.limitUnit && item.spacePolicy === other.spacePolicy && item.confirmed === other.confirmed;
  });
}
