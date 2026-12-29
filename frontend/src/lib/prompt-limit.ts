import { MAX_LIMIT_VALUE } from "./preparation-response.ts";
import type { QuestionDraft } from "./preparation-request.ts";

export function extractPromptLimit(text: string) {
  const match = /[(（]\s*(?:최대\s*)?(\d{1,6}|\d{1,3},\d{3})\s*(자|바이트|bytes?)\s*(?:이내|이하)?\s*[)）]\s*$/i.exec(text);
  if (!match) return null;
  const prompt = text.slice(0, match.index).trim();
  const value = Number(match[1].replace(",", ""));
  if (!prompt || value < 1 || value > MAX_LIMIT_VALUE) return null;
  return { prompt, limitText: String(value), limitUnit: match[2] === "자" ? "CHARACTERS" : "BYTES" } as const;
}

export function separateLimit(draft: QuestionDraft) {
  const found = extractPromptLimit(draft.prompt);
  if (!found || (draft.limitText.trim() &&
    (draft.limitText.trim() !== found.limitText || draft.limitUnit !== found.limitUnit))) return draft;
  return { ...draft, ...found, limitValue: Number(found.limitText) };
}
