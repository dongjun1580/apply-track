import { isUuid } from "./application-response.ts";
import { isDocumentKind, type DocumentKind } from "./document-response.ts";
import { MAX_SOURCES, type SourceSelectionView, type SourceView } from "./source-response.ts";

export type SourceInput = {
  kind: DocumentKind;
  documentVersionId: string;
};

export type SourcesSaveRequest = {
  revision: number;
  sources: SourceInput[];
};

export type SourceDraft = {
  RESUME: string | null;
  COVER_LETTER: string | null;
};

export function emptySourceDraft(): SourceDraft {
  return { RESUME: null, COVER_LETTER: null };
}

export function sourceDraftFromView(view: SourceSelectionView): SourceDraft {
  return {
    RESUME: view.sources.find(source => source.kind === "RESUME")?.documentVersionId ?? null,
    COVER_LETTER: view.sources.find(source => source.kind === "COVER_LETTER")?.documentVersionId ?? null,
  };
}

export function sourceInputsFromDraft(draft: SourceDraft): SourceInput[] | null {
  const sources: SourceInput[] = [];
  for (const kind of ["COVER_LETTER", "RESUME"] as DocumentKind[]) {
    const documentVersionId = draft[kind];
    if (documentVersionId === null) continue;
    if (!isUuid(documentVersionId)) return null;
    sources.push({ kind, documentVersionId });
  }
  return sources.length <= MAX_SOURCES ? sources : null;
}

export function sourcesSavePayload(revision: number, draft: SourceDraft): SourcesSaveRequest | null {
  if (!Number.isSafeInteger(revision) || revision < 0) return null;
  const sources = sourceInputsFromDraft(draft);
  if (!sources) return null;
  const kinds = new Set(sources.map(source => source.kind));
  if (kinds.size !== sources.length) return null;
  return { revision, sources };
}

export function sameSourceInputs(left: SourceInput[], right: SourceInput[]): boolean {
  if (left.length !== right.length) return false;
  const rightByKind = new Map(right.map(item => [item.kind, item.documentVersionId]));
  return left.every(item => rightByKind.get(item.kind) === item.documentVersionId);
}

export function savedSourceInputs(sources: SourceView[]): SourceInput[] {
  return sources.map(source => ({ kind: source.kind, documentVersionId: source.documentVersionId }));
}

export function isSourceInput(value: unknown): value is SourceInput {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isDocumentKind(item.kind) && isUuid(item.documentVersionId);
}

export function selectionMatchesKind(kind: unknown, documentKind: unknown): boolean {
  return isDocumentKind(kind) && kind === documentKind;
}
