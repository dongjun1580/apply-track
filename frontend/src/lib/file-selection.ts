import { isUuid } from "./application-response.ts";
import { DOCX_MIME, MAX_FILE_BYTES, PDF_MIME, type FileInfo } from "./document-response.ts";

export const FILE_ACCEPT = `.pdf,.docx,${PDF_MIME},${DOCX_MIME}`;

export type LocalFile = { name: string; size: number; type: string; lastModified?: number };

export type UploadAttempt = {
  selectionKey: string;
  requestId: string;
  uploaded: FileInfo | null;
  uploadFailed: boolean;
};

export function fileSelectionKey(file: LocalFile): string {
  return `${file.name}\n${file.size}\n${file.type}\n${file.lastModified ?? 0}`;
}

export function validateSelectedFile(file: LocalFile | null | undefined): string | null {
  if (!file) return "PDF 또는 DOCX 파일을 선택해 주세요.";
  if (!Number.isSafeInteger(file.size) || file.size < 1) return "빈 파일은 올릴 수 없습니다.";
  if (file.size > MAX_FILE_BYTES) return "파일은 10MB(10,485,760바이트)까지 올릴 수 있습니다.";
  const name = file.name.toLowerCase();
  const pdf = name.endsWith(".pdf");
  const docx = name.endsWith(".docx");
  if (!pdf && !docx) return "PDF 또는 DOCX 파일만 올릴 수 있습니다.";
  // Some browsers report Word files as generic binary/ZIP; the server inspects actual bytes.
  if (!file.type || file.type === "application/octet-stream" || (docx && file.type === "application/zip")) return null;
  if (file.type && file.type !== PDF_MIME && file.type !== DOCX_MIME) {
    return "PDF 또는 DOCX 파일만 올릴 수 있습니다.";
  }
  if (pdf && file.type && file.type !== PDF_MIME) return "PDF 파일 형식을 확인해 주세요.";
  if (docx && file.type && file.type !== DOCX_MIME) return "DOCX 파일 형식을 확인해 주세요.";
  return null;
}

export function nextUploadAttempt(
  previous: UploadAttempt | null,
  file: LocalFile,
  createId: () => string,
): UploadAttempt {
  const selectionKey = fileSelectionKey(file);
  if (previous && previous.selectionKey === selectionKey && previous.requestId && !previous.uploadFailed) {
    return previous;
  }
  return { selectionKey, requestId: createId(), uploaded: null, uploadFailed: false };
}

export function markUploadFailed(attempt: UploadAttempt): UploadAttempt {
  return { ...attempt, uploaded: null, uploadFailed: true };
}

export function keepUploadForRetry(attempt: UploadAttempt): UploadAttempt {
  return { ...attempt, uploadFailed: false };
}

export function rememberUploadedFile(attempt: UploadAttempt, uploaded: FileInfo): UploadAttempt {
  return { ...attempt, uploaded, uploadFailed: false };
}

export function metadataRequestId(
  previous: { body: string; id: string } | null,
  body: string,
  createId: () => string,
): { body: string; id: string } {
  return previous?.body === body ? previous : { body, id: createId() };
}

export function isUploadRequestId(value: unknown): value is string {
  return isUuid(value);
}
