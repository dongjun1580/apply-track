import { isUuid } from "./application-response.ts";

export const MAX_FILE_BYTES = 10485760;
export const PDF_MIME = "application/pdf";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ALLOWED_FILE_MIMES = [PDF_MIME, DOCX_MIME] as const;

export type DocumentKind = "RESUME" | "COVER_LETTER";
export type FileInfo = {
  id: string;
  originalName: string;
  mediaType: string;
  size: number;
  createdAt: string;
};
export type VersionView = {
  id: string;
  documentId: string;
  versionNo: number;
  file: FileInfo;
  createdAt: string;
};
export type DocumentView = {
  id: string;
  kind: DocumentKind;
  title: string;
  inLibrary: boolean;
  revision: number;
  latestVersion: VersionView;
  createdAt: string;
  updatedAt: string;
};
export type FileSubmittedDocumentView = {
  id: string;
  applicationId: string;
  kind: DocumentKind;
  documentId: string;
  documentVersionId: string;
  versionNo: number;
  documentTitle: string;
  file: FileInfo;
  letterVersionId: null;
  createdAt: string;
};
export type LetterSubmittedDocumentView = {
  id: string;
  applicationId: string;
  kind: "COVER_LETTER";
  documentId: null;
  documentVersionId: null;
  versionNo: null;
  documentTitle: null;
  file: null;
  letterVersionId: string;
  createdAt: string;
};
export type SubmittedDocumentView = FileSubmittedDocumentView | LetterSubmittedDocumentView;
export type PageResult<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};
export type VersionCreated = {
  documentId: string;
  revision: number;
  version: VersionView;
};

export function isDocumentKind(value: unknown): value is DocumentKind {
  return value === "RESUME" || value === "COVER_LETTER";
}

export function kindLabel(kind: DocumentKind): string {
  return kind === "RESUME" ? "이력서" : "자기소개서";
}

export function isAllowedMediaType(value: unknown): value is typeof ALLOWED_FILE_MIMES[number] {
  return value === PDF_MIME || value === DOCX_MIME;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && Number.isFinite(Date.parse(value));
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

export function isFileInfo(value: unknown): value is FileInfo {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && typeof item.originalName === "string" && item.originalName.length > 0
    && isAllowedMediaType(item.mediaType) && isPositiveInt(item.size) && item.size <= MAX_FILE_BYTES
    && isTimestamp(item.createdAt);
}

export function isVersionView(value: unknown): value is VersionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && isUuid(item.documentId) && isPositiveInt(item.versionNo)
    && isFileInfo(item.file) && isTimestamp(item.createdAt);
}

export function isDocumentView(value: unknown): value is DocumentView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && isDocumentKind(item.kind) && typeof item.title === "string"
    && item.title.trim().length >= 1 && item.title.trim().length <= 200
    && typeof item.inLibrary === "boolean" && isNonNegativeInt(item.revision)
    && isVersionView(item.latestVersion) && item.latestVersion.documentId === item.id
    && isTimestamp(item.createdAt) && isTimestamp(item.updatedAt);
}

export function isLibraryDocument(value: unknown): value is DocumentView {
  return isDocumentView(value) && value.inLibrary === true;
}

export function isFileSubmittedDocumentView(value: unknown): value is FileSubmittedDocumentView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && isUuid(item.applicationId) && isDocumentKind(item.kind)
    && isUuid(item.documentId) && isUuid(item.documentVersionId) && isPositiveInt(item.versionNo)
    && typeof item.documentTitle === "string" && item.documentTitle.length > 0
    && isFileInfo(item.file) && item.letterVersionId === null && isTimestamp(item.createdAt);
}

export function isLetterSubmittedDocumentView(value: unknown): value is LetterSubmittedDocumentView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return isUuid(item.id) && isUuid(item.applicationId) && item.kind === "COVER_LETTER"
    && item.documentId === null && item.documentVersionId === null && item.versionNo === null
    && item.documentTitle === null && item.file === null && isUuid(item.letterVersionId)
    && isTimestamp(item.createdAt);
}

export function isSubmittedDocumentView(value: unknown): value is SubmittedDocumentView {
  return isFileSubmittedDocumentView(value) || isLetterSubmittedDocumentView(value);
}

export function isPage<T>(value: unknown, itemGuard: (item: unknown) => item is T): value is PageResult<T> {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return Array.isArray(item.items) && item.items.every(itemGuard)
    && ["page", "size", "totalPages", "totalElements"].every(key => isNonNegativeInt(item[key]))
    && Number(item.size) >= 1 && Number(item.size) <= 100;
}

export function isDocumentPage(value: unknown): value is PageResult<DocumentView> {
  return isPage(value, isLibraryDocument);
}

export function isVersionPage(value: unknown): value is PageResult<VersionView> {
  return isPage(value, isVersionView);
}

export function isVersionCreated(value: unknown, documentId: string): value is VersionCreated {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return item.documentId === documentId && isUuid(item.documentId) && isNonNegativeInt(item.revision)
    && isVersionView(item.version) && item.version.documentId === documentId;
}

export function isSubmittedDocumentList(value: unknown, applicationId: string): value is { items: SubmittedDocumentView[] } {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!Array.isArray(item.items) || !item.items.every(isSubmittedDocumentView)) return false;
  const kinds = new Set<string>();
  for (const submitted of item.items) {
    if (submitted.applicationId !== applicationId || kinds.has(submitted.kind)) return false;
    kinds.add(submitted.kind);
  }
  return true;
}

export function fileDownloadPath(fileId: unknown): string | null {
  return isUuid(fileId) ? `/api/files/${fileId}` : null;
}

export function formatFileSize(size: number): string {
  if (!Number.isFinite(size) || size < 0) return "크기 확인 불가";
  if (size < 1024) return `${size}바이트`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / (1024 * 1024)).toFixed(1)}MB`;
}
