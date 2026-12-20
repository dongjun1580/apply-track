import {
  applicationEditPayload, draftFromApplication, normalizeEditFields, type ApplicationEditDraft,
} from "./application-edit-request.ts";
import { type ApplicationDetail } from "./application-response.ts";

export function isApplicationEditDirty(draft: ApplicationEditDraft, saved: ApplicationDetail): boolean {
  const current = normalizeEditFields(draft);
  const original = normalizeEditFields(draftFromApplication(saved));
  if (!current || !original) return true;
  return JSON.stringify(current) !== JSON.stringify(original);
}

export function confirmDiscardUnsavedApplicationEdit(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 지원 내용이 있습니다. 작성 중인 내용을 버리고 최신 내용을 불러올까요?");
}

export function shouldApplyApplicationEditFetch(options: {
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

export function shouldClearApplicationEditOnLoad(hasView: boolean, identityChanged: boolean): boolean {
  return identityChanged || !hasView;
}

export function nextApplicationEditBody(previous: string | null, body: string): string {
  return previous === body ? previous : body;
}

export function applyLoadedApplication(view: ApplicationDetail): { view: ApplicationDetail; draft: ApplicationEditDraft; revision: number } {
  return { view, draft: draftFromApplication(view), revision: view.revision };
}

export function retryApplicationEditBody(
  previous: string | null,
  revision: number,
  draft: ApplicationEditDraft,
): string | null {
  const payload = applicationEditPayload(revision, draft);
  if (!payload) return null;
  return nextApplicationEditBody(previous, JSON.stringify(payload));
}
