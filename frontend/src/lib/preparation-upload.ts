import { koreanError, problemOf, readCsrf, readJson, type Csrf } from "./browser-api.ts";
import { fileSelectionKey, type LocalFile } from "./file-selection.ts";
import {
  isPreparationFileInfo, JPEG_MIME, MAX_CAPTURE_BYTES, PNG_MIME, type PreparationFileInfo,
} from "./preparation-response.ts";

export const CAPTURE_ACCEPT = `.png,.jpg,.jpeg,${PNG_MIME},${JPEG_MIME}`;

export type PreparationUploadAttempt = {
  selectionKey: string;
  requestId: string;
  uploaded: PreparationFileInfo | null;
  uploadFailed: boolean;
};

export type PreparationUploadResult =
  | { ok: true; file: PreparationFileInfo; attempt: PreparationUploadAttempt }
  | { ok: false; attempt: PreparationUploadAttempt; message: string; retryLater: boolean };

export function validateSelectedCapture(file: LocalFile | null | undefined): string | null {
  if (!file) return "PNG 또는 JPEG 캡처 이미지를 선택해 주세요.";
  if (!Number.isSafeInteger(file.size) || file.size < 1) return "빈 파일은 올릴 수 없습니다.";
  if (file.size > MAX_CAPTURE_BYTES) return "캡처 이미지는 10MB(10,485,760바이트)까지 올릴 수 있습니다.";
  const name = file.name.toLowerCase();
  const png = name.endsWith(".png");
  const jpeg = name.endsWith(".jpg") || name.endsWith(".jpeg");
  if (!png && !jpeg) return "PNG 또는 JPEG 캡처 이미지만 올릴 수 있습니다.";
  if (!file.type || file.type === "application/octet-stream") return null;
  if (png && file.type !== PNG_MIME) return "PNG 파일 형식을 확인해 주세요.";
  if (jpeg && file.type !== JPEG_MIME) return "JPEG 파일 형식을 확인해 주세요.";
  return null;
}

export function nextCaptureUploadAttempt(
  previous: PreparationUploadAttempt | null,
  file: LocalFile,
  createId: () => string,
): PreparationUploadAttempt {
  const selectionKey = fileSelectionKey(file);
  if (previous && previous.selectionKey === selectionKey && previous.requestId && !previous.uploadFailed) {
    return previous;
  }
  return { selectionKey, requestId: createId(), uploaded: null, uploadFailed: false };
}

export function markCaptureUploadFailed(attempt: PreparationUploadAttempt): PreparationUploadAttempt {
  return { ...attempt, uploaded: null, uploadFailed: true };
}

export function keepCaptureUploadForRetry(attempt: PreparationUploadAttempt): PreparationUploadAttempt {
  return { ...attempt, uploadFailed: false };
}

export function rememberUploadedCapture(
  attempt: PreparationUploadAttempt,
  uploaded: PreparationFileInfo,
): PreparationUploadAttempt {
  return { ...attempt, uploaded, uploadFailed: false };
}

export async function uploadBrowserCapture(
  file: File,
  attempt: PreparationUploadAttempt,
  signal: AbortSignal,
): Promise<PreparationUploadResult> {
  const invalid = validateSelectedCapture(file);
  if (invalid) return { ok: false, attempt, message: invalid, retryLater: false };
  if (attempt.uploaded) return { ok: true, file: attempt.uploaded, attempt };
  try {
    const csrf: Csrf = await readCsrf(signal);
    const body = new FormData();
    body.set("file", file);
    body.set("requestId", attempt.requestId);
    const response = await fetch("/api/files", {
      method: "POST",
      signal,
      headers: { [csrf.headerName]: csrf.token },
      body,
    });
    const data = await readJson(response);
    const problem = problemOf(data);
    if (response.status === 409 && problem?.code === "UPLOAD_IN_PROGRESS") {
      return {
        ok: false,
        attempt: keepCaptureUploadForRetry(attempt),
        message: "같은 캡처 업로드가 아직 진행 중입니다. 잠시 후 같은 파일로 다시 시도해 주세요.",
        retryLater: true,
      };
    }
    if (response.status === 409 && problem?.code === "UPLOAD_FAILED") {
      return {
        ok: false,
        attempt: markCaptureUploadFailed(attempt),
        message: "이전 업로드가 실패했습니다. 같은 파일을 다시 선택하지 않아도 새 업로드로 다시 시도합니다.",
        retryLater: false,
      };
    }
    if (response.status === 401) {
      return { ok: false, attempt: keepCaptureUploadForRetry(attempt), message: "로그인이 필요합니다. 선택한 캡처는 유지됩니다.", retryLater: false };
    }
    if (!response.ok) {
      const detail = typeof problem?.detail === "string" ? problem.detail : "캡처를 올리지 못했습니다. 선택한 파일은 유지됩니다.";
      return { ok: false, attempt: keepCaptureUploadForRetry(attempt), message: detail, retryLater: false };
    }
    if (response.status !== 201 || !isPreparationFileInfo(data)) {
      return {
        ok: false,
        attempt: keepCaptureUploadForRetry(attempt),
        message: "업로드 응답을 확인하지 못했습니다. 같은 파일로 다시 시도해 주세요.",
        retryLater: false,
      };
    }
    return { ok: true, file: data, attempt: rememberUploadedCapture(attempt, data) };
  } catch (error) {
    if (signal.aborted) {
      return { ok: false, attempt: keepCaptureUploadForRetry(attempt), message: "", retryLater: false };
    }
    return {
      ok: false,
      attempt: keepCaptureUploadForRetry(attempt),
      message: koreanError(error, "연결하지 못했습니다. 선택한 캡처는 유지됩니다. 같은 파일로 다시 시도해 주세요."),
      retryLater: false,
    };
  }
}
