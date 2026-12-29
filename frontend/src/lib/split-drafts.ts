import { separateLimit } from "./prompt-limit.ts";
import { emptyQuestionDraft, normalizePrompt, type QuestionDraft } from "./preparation-request.ts";
import { MAX_QUESTIONS } from "./preparation-response.ts";

export function splitDrafts(drafts: QuestionDraft[], index: number, parts: string[], createId: () => string) {
  const replaced = drafts[index];
  if (!Number.isInteger(index) || index < 0 || index > drafts.length || parts.length < 2
    || drafts.length + parts.length - (replaced ? 1 : 0) > MAX_QUESTIONS
    || parts.some(part => !normalizePrompt(part))) return null;
  const next = parts.map((prompt, i) => {
    const base = i === 0 && replaced ? replaced : emptyQuestionDraft(createId());
    return separateLimit({ ...base, prompt: prompt.trim(), confirmed: false });
  });
  return [...drafts.slice(0, index), ...next, ...drafts.slice(index + 1)];
}
