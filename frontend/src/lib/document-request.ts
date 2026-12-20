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

export function submittedDocumentPayload(
  requestId: string,
  kind: unknown,
  source: { documentVersionId?: string | null; fileId?: string | null },
  confirmed: boolean,
): SubmittedDocumentRequest | null {
  if (!confirmed || !isUuid(requestId) || !isDocumentKind(kind)) return null;
  const versionId = source.documentVersionId ?? null;
  const fileId = source.fileId ?? null;
  const hasVersion = typeof versionId === "string" && versionId.length > 0;
  const hasFile = typeof fileId === "string" && fileId.length > 0;
  if (hasVersion === hasFile) return null;
  if (hasVersion) {
    if (!isUuid(versionId)) return null;
    return { requestId, kind, documentVersionId: versionId };
  }
  if (!isUuid(fileId)) return null;
  return { requestId, kind, fileId };
}

export function submittedSourceConflict(documentVersionId: string | null, fileId: string | null): boolean {
  return Boolean(documentVersionId) === Boolean(fileId);
}
