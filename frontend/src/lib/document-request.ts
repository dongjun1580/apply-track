import { isUuid } from "./application-response.ts";
import { isDocumentKind, type DocumentKind } from "./document-response.ts";

export type CreateDocumentRequest = {
  requestId: string;
  kind: DocumentKind;
  title: string;
  fileId: string;
};

export type AddVersionRequest = {
  requestId: string;
  fileId: string;
  revision: number;
};

export type SubmittedDocumentRequest = {
  requestId: string;
  kind: DocumentKind;
  documentVersionId?: string;
  fileId?: string;
  letterVersionId?: string;
};

export type SubmittedDocumentSource = {
  documentVersionId?: string | null;
  fileId?: string | null;
  letterVersionId?: string | null;
};

export function normalizeTitle(value: string): string | null {
  const title = value.trim();
  return title.length >= 1 && title.length <= 200 ? title : null;
}

export function createDocumentPayload(
  requestId: string,
  kind: unknown,
  title: string,
  fileId: string,
): CreateDocumentRequest | null {
  const normalized = normalizeTitle(title);
  if (!isUuid(requestId) || !isDocumentKind(kind) || !normalized || !isUuid(fileId)) return null;
  return { requestId, kind, title: normalized, fileId };
}

export function addVersionPayload(
  requestId: string,
  fileId: string,
  revision: number,
): AddVersionRequest | null {
  if (!isUuid(requestId) || !isUuid(fileId) || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { requestId, fileId, revision };
}

function presentSource(value: string | null | undefined): value is string {
  return typeof value === "string" && value.length > 0;
}

export function submittedDocumentPayload(
  requestId: string,
  kind: unknown,
  source: SubmittedDocumentSource,
  confirmed: boolean,
): SubmittedDocumentRequest | null {
  if (!confirmed || !isUuid(requestId) || !isDocumentKind(kind)) return null;
  const versionId = source.documentVersionId ?? null;
  const fileId = source.fileId ?? null;
  const letterVersionId = source.letterVersionId ?? null;
  const selected = [versionId, fileId, letterVersionId].filter(presentSource);
  if (selected.length !== 1) return null;
  if (presentSource(versionId)) {
    if (!isUuid(versionId)) return null;
    return { requestId, kind, documentVersionId: versionId };
  }
  if (presentSource(fileId)) {
    if (!isUuid(fileId)) return null;
    return { requestId, kind, fileId };
  }
  if (kind !== "COVER_LETTER" || !isUuid(letterVersionId)) return null;
  return { requestId, kind, letterVersionId };
}

export function submittedSourceConflict(
  documentVersionId: string | null,
  fileId: string | null,
  letterVersionId: string | null = null,
): boolean {
  return [documentVersionId, fileId, letterVersionId].filter(presentSource).length !== 1;
}
