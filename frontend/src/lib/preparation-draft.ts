import {
  draftsFromView, normalizeQuestionInput, sameQuestionInputs, type QuestionDraft, type QuestionInput,
} from "./preparation-request.ts";
import { MAX_QUESTIONS, type PreparationView, type QuestionView } from "./preparation-response.ts";

export function savedQuestionInputs(questions: QuestionView[]): QuestionInput[] {
  return questions.map(question => ({
    id: question.id,
    prompt: question.prompt,
    limitValue: question.limitValue,
    limitUnit: question.limitUnit,
    spacePolicy: question.spacePolicy,
    confirmed: question.confirmed,
  }));
}

export function comparableDraftInputs(drafts: QuestionDraft[]): QuestionInput[] | null {
  const inputs: QuestionInput[] = [];
  for (const draft of drafts) {
    const input = normalizeQuestionInput(draft);
    if (!input) return null;
    inputs.push(input);
  }
  return inputs;
}

export function isQuestionDraftDirty(drafts: QuestionDraft[], saved: QuestionView[]): boolean {
  const current = comparableDraftInputs(drafts);
  if (!current) return true;
  return !sameQuestionInputs(current, savedQuestionInputs(saved));
}

export function resetConfirmedOnContentEdit(previous: QuestionDraft, next: QuestionDraft): QuestionDraft {
  const contentChanged = previous.prompt !== next.prompt || previous.limitText !== next.limitText
    || previous.limitUnit !== next.limitUnit || previous.spacePolicy !== next.spacePolicy;
  return contentChanged ? { ...next, confirmed: false } : next;
}

export function moveQuestionDraft(drafts: QuestionDraft[], index: number, direction: -1 | 1): QuestionDraft[] {
  const target = index + direction;
  if (index < 0 || index >= drafts.length || target < 0 || target >= drafts.length) return drafts;
  const next = drafts.slice();
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

export function canAddQuestion(drafts: QuestionDraft[]): boolean {
  return drafts.length < MAX_QUESTIONS;
}

export function questionsMatchSaved(viewQuestions: QuestionView[], saved: QuestionView[]): boolean {
  return sameQuestionInputs(savedQuestionInputs(viewQuestions), savedQuestionInputs(saved));
}

export function applyCaptureViewKeepingDraft(
  next: PreparationView,
  drafts: QuestionDraft[],
  savedQuestions: QuestionView[],
): { view: PreparationView; drafts: QuestionDraft[]; conflict: boolean } {
  const dirty = isQuestionDraftDirty(drafts, savedQuestions);
  if (!dirty) {
    return { view: next, drafts: draftsFromView(next.questions), conflict: false };
  }
  if (!questionsMatchSaved(next.questions, savedQuestions)) {
    return { view: next, drafts, conflict: true };
  }
  return {
    view: { ...next, questions: savedQuestions },
    drafts,
    conflict: false,
  };
}

export function confirmDiscardUnsavedDraft(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 문항이 있습니다. 작성 중인 문항을 버리고 최신 준비 내용을 불러올까요?");
}
