import { isUuid } from "./application-response.ts";
import { isDocumentKind, isFileInfo, type DocumentKind, type FileInfo } from "./document-response.ts";
import { isSubmissionStatus, type SubmissionStatus } from "./preparation-response.ts";

export const MAX_SOURCES = 2;
export const MAX_DOCUMENT_TITLE = 200;

export type SourceView = {
  kind: DocumentKind;
  documentId: string;
  documentVersionId: string;
  versionNo: number;
  documentTitle: string;
  inLibrary: boolean;
  file: FileInfo;
};

export type SourceSelectionView = {
  applicationId: string;
  submissionStatus: SubmissionStatus;
  revision: number;
  sources: SourceView[];
};

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

function isDocumentTitle(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 1 && value.trim().length <= MAX_DOCUMENT_TITLE;
}

export function isSourceView(value: unknown): value is SourceView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isDocumentKind(item.kind) && isUuid(item.documentId) && isUuid(item.documentVersionId)
    && isPositiveInt(item.versionNo) && isDocumentTitle(item.documentTitle)
    && typeof item.inLibrary === "boolean" && isFileInfo(item.file);
}

function uniqueKinds(sources: SourceView[]): boolean {
  const kinds = new Set<string>();
  const versionIds = new Set<string>();
  for (const source of sources) {
    if (kinds.has(source.kind) || versionIds.has(source.documentVersionId)) return false;
    kinds.add(source.kind);
    versionIds.add(source.documentVersionId);
  }
  return true;
}

export function isSourceSelectionView(value: unknown, applicationId: string): value is SourceSelectionView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId) || !isSubmissionStatus(item.submissionStatus)
    || !isNonNegativeInt(item.revision) || !Array.isArray(item.sources) || item.sources.length > MAX_SOURCES) {
    return false;
  }
  if (!item.sources.every(isSourceView)) return false;
  const sources = item.sources as SourceView[];
  return uniqueKinds(sources);
}

export function sourceDownloadPath(fileId: unknown): string | null {
  return isUuid(fileId) ? `/api/files/${fileId}` : null;
}

export function hiddenSelectedSources(sources: SourceView[]): SourceView[] {
  return sources.filter(source => source.inLibrary === false);
}

export function sourceForKind(sources: SourceView[], kind: DocumentKind): SourceView | null {
  return sources.find(source => source.kind === kind) ?? null;
}
