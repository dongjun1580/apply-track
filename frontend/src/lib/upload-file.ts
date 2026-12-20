import { isFileInfo, type FileInfo } from "./document-response.ts";
import { keepUploadForRetry, markUploadFailed, rememberUploadedFile, validateSelectedFile, type UploadAttempt } from "./file-selection.ts";
import { koreanError, problemOf, readCsrf, readJson, type Csrf } from "./browser-api.ts";

export type UploadResult =
  | { ok: true; file: FileInfo; attempt: UploadAttempt }
  | { ok: false; attempt: UploadAttempt; message: string; retryLater: boolean };

export async function uploadBrowserFile(
  file: File,
  attempt: UploadAttempt,
  signal: AbortSignal,
): Promise<UploadResult> {
  const invalid = validateSelectedFile(file);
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
        attempt: keepUploadForRetry(attempt),
        message: "같은 파일 업로드가 아직 진행 중입니다. 잠시 후 같은 파일로 다시 시도해 주세요.",
        retryLater: true,
      };
    }
    if (response.status === 409 && problem?.code === "UPLOAD_FAILED") {
      return {
        ok: false,
        attempt: markUploadFailed(attempt),
        message: "이전 업로드가 실패했습니다. 같은 파일을 다시 선택하지 않아도 새 업로드로 다시 시도합니다.",
        retryLater: false,
      };
    }
    if (response.status === 401) {
      return { ok: false, attempt: keepUploadForRetry(attempt), message: "로그인이 필요합니다. 선택한 파일은 유지됩니다.", retryLater: false };
    }
    if (!response.ok) {
      const detail = typeof problem?.detail === "string" ? problem.detail : "파일을 올리지 못했습니다. 선택한 파일은 유지됩니다.";
      return { ok: false, attempt: keepUploadForRetry(attempt), message: detail, retryLater: false };
    }
    if (response.status !== 201 || !isFileInfo(data)) {
      return {
        ok: false,
        attempt: keepUploadForRetry(attempt),
        message: "업로드 응답을 확인하지 못했습니다. 같은 파일로 다시 시도해 주세요.",
        retryLater: false,
      };
    }
    return { ok: true, file: data, attempt: rememberUploadedFile(attempt, data) };
  } catch (error) {
    if (signal.aborted) {
      return { ok: false, attempt: keepUploadForRetry(attempt), message: "", retryLater: false };
    }
    return {
      ok: false,
      attempt: keepUploadForRetry(attempt),
      message: koreanError(error, "연결하지 못했습니다. 선택한 파일은 유지됩니다. 같은 파일로 다시 시도해 주세요."),
      retryLater: false,
    };
  }
}
