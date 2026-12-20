import { type DocumentKind, type DocumentView, type VersionView } from "./document-response.ts";
import {
  savedSourceInputs, sameSourceInputs, sourceDraftFromView, sourceInputsFromDraft, type SourceDraft,
} from "./source-request.ts";
import { sourceForKind, type SourceSelectionView, type SourceView } from "./source-response.ts";

export function isSourceDraftDirty(draft: SourceDraft, saved: SourceView[]): boolean {
  const current = sourceInputsFromDraft(draft);
  if (!current) return true;
  return !sameSourceInputs(current, savedSourceInputs(saved));
}

export function confirmDiscardUnsavedSourceDraft(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 기본 문서 선택이 있습니다. 작성 중인 선택을 버리고 최신 내용을 불러올까요?");
}

export function shouldApplySourceFetch(options: {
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

export function shouldClearSourceEditorOnLoad(hasView: boolean, identityChanged: boolean): boolean {
  return identityChanged || !hasView;
}

export function keepHiddenSelection(draft: SourceDraft, saved: SourceView[], kind: DocumentKind): SourceDraft {
  const hidden = sourceForKind(saved, kind);
  if (!hidden || hidden.inLibrary) return draft;
  return { ...draft, [kind]: hidden.documentVersionId };
}

export function clearSourceKind(draft: SourceDraft, kind: DocumentKind): SourceDraft {
  return { ...draft, [kind]: null };
}

export function selectVisibleVersion(
  draft: SourceDraft,
  kind: DocumentKind,
  document: DocumentView,
  version: VersionView,
): SourceDraft | null {
  if (document.kind !== kind || document.inLibrary !== true) return null;
  if (version.documentId !== document.id) return null;
  return { ...draft, [kind]: version.id };
}

export function nextSourceSaveBody(previous: string | null, body: string): string {
  return previous === body ? previous : body;
}

export function applySavedSources(view: SourceSelectionView): { view: SourceSelectionView; draft: SourceDraft } {
  return { view, draft: sourceDraftFromView(view) };
}

export function hiddenSelectionMustStay(
  saved: SourceView[],
  draft: SourceDraft,
  kind: DocumentKind,
): boolean {
  const current = sourceForKind(saved, kind);
  if (!current || current.inLibrary) return false;
  return draft[kind] === current.documentVersionId;
}
