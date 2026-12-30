import { isCanonicalCaptureHistoryPath } from "./capture-history-query.ts";
import { isCaptureHistoryPage } from "./capture-history-response.ts";
import "server-only";
import { parseCompanyView, parseGmailAuto, parseGmailInbox } from "./gmail-inbox-response.ts";
import { parseGmailStatus, parseGmailUrl } from "./gmail-response.ts";
import { isCanonicalApiListPath } from "./application-list-query.ts";
import { isCanonicalStageListPath } from "./application-progress-query.ts";
import {
  isCanonicalScheduleListPath, isCanonicalTaskListPath, isCanonicalUpcomingPath,
} from "./planning-query.ts";
import { isAsciiLongRevision, isCanonicalTrashListPath } from "./application-trash-query.ts";
import {
  isCanonicalExtractionListPath, isCanonicalExtractionPreviewPath, isExtractionCreatePath,
  isExtractionJobPath, isExtractionReviewPath,
} from "./document-extraction-query.ts";
import {
  isExtractionCreateRequest, isExtractionReviewRequest, parseExtractionJsonBody,
} from "./document-extraction-request.ts";
import {
  isCanonicalCaptureExtractionListPath, isCanonicalCaptureExtractionPreviewPath,
  isCaptureExtractionCreatePath, isCaptureExtractionJobPath,
} from "./capture-extraction-query.ts";
import {
  isCaptureExtractionCreateRequest, parseCaptureExtractionJsonBody,
} from "./capture-extraction-request.ts";
import {
  isCanonicalLetterGenerationListPath, isLetterGenerationCapabilityPath, isLetterGenerationCreatePath,
  isLetterGenerationImportPath, isLetterGenerationJobPath, letterGenerationApplicationId, letterGenerationJobId,
  parseLetterGenerationListQuery,
} from "./letter-generation-query.ts";
import {
  isLetterGenerationCreateRequest, isLetterGenerationImportRequest, parseLetterGenerationJsonBody,
} from "./letter-generation-request.ts";
import {
  isLetterGenerationCapability, isLetterGenerationCreateSuccessStatus, isLetterGenerationImportSuccessStatus,
  isLetterGenerationSummaryPage, isLetterGenerationView, LETTER_GENERATION_JSON_BYTES,
  LETTER_GENERATION_LIST_JSON_BYTES, LETTER_GENERATION_REQUEST_BYTES,
} from "./letter-generation-response.ts";
import { isLetterView } from "./letter-response.ts";

const paths = new Set(["/api/job-extractions", "/api/auth/csrf", "/api/auth/status", "/api/auth/session", "/api/auth/logout"]);
const uuid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

function applicationPathAllowed(path: string, method: string): boolean {
  if (path === "/api/applications") return method === "POST";
  if (isCanonicalCaptureHistoryPath(path)) return method === "GET";
  if (isCanonicalApiListPath(path)) return method === "GET";
  if (isCanonicalTrashListPath(path)) return method === "GET";
  if (new RegExp(`^/api/applications/${uuid}$`).test(path)) return method === "GET" || method === "PUT";
  const trashDelete = path.match(new RegExp(`^/api/applications/${uuid}\\?revision=(\\d+)$`));
  if (trashDelete) return method === "DELETE" && isAsciiLongRevision(trashDelete[1]);
  if (new RegExp(`^/api/applications/${uuid}/restore$`).test(path)) return method === "POST";
  return false;
}

function documentPathAllowed(path: string, method: string): boolean {
  if (path === "/api/documents" || /^\/api\/documents\?page=\d+&size=\d+$/.test(path)) {
    return method === "GET" || (method === "POST" && path === "/api/documents");
  }
  if (new RegExp(`^/api/documents/${uuid}$`).test(path)) return method === "GET" || method === "DELETE";
  if (new RegExp(`^/api/documents/${uuid}/versions$`).test(path)) return method === "GET" || method === "POST";
  if (new RegExp(`^/api/documents/${uuid}/versions\\?page=\\d+&size=\\d+$`).test(path)) return method === "GET";
  return false;
}

function preparationPathAllowed(path: string, method: string): boolean {
  if (new RegExp(`^/api/applications/${uuid}/preparation$`).test(path)) return method === "GET";
  if (new RegExp(`^/api/applications/${uuid}/preparation/captures$`).test(path)) return method === "POST";
  if (new RegExp(`^/api/applications/${uuid}/preparation/captures/${uuid}\\?revision=\\d+$`).test(path)) {
    return method === "DELETE";
  }
  if (new RegExp(`^/api/applications/${uuid}/preparation/questions$`).test(path)) return method === "PUT";
  return false;
}

function sourcePathAllowed(path: string, method: string): boolean {
  if (new RegExp(`^/api/applications/${uuid}/preparation/sources$`).test(path)) {
    return method === "GET" || method === "PUT";
  }
  return false;
}

function validLetterPageQuery(page: string, size: string): boolean {
  if (!/^\d+$/.test(page) || !/^\d+$/.test(size)) return false;
  const sizeValue = Number(size);
  return Number.isSafeInteger(Number(page)) && Number.isSafeInteger(sizeValue) && sizeValue >= 1 && sizeValue <= 100;
}

function letterPathAllowed(path: string, method: string): boolean {
  if (new RegExp(`^/api/applications/${uuid}/letters$`).test(path)) return method === "GET" || method === "POST";
  const list = path.match(new RegExp(`^/api/applications/${uuid}/letters\\?page=(\\d+)&size=(\\d+)$`));
  if (list) return method === "GET" && validLetterPageQuery(list[1], list[2]);
  if (new RegExp(`^/api/applications/${uuid}/letters/${uuid}$`).test(path)) return method === "GET";
  if (new RegExp(`^/api/applications/${uuid}/letters/${uuid}/answers$`).test(path)) return method === "PUT";
  if (new RegExp(`^/api/applications/${uuid}/letters/${uuid}/confirmation$`).test(path)) return method === "POST";
  if (new RegExp(`^/api/applications/${uuid}/letters/${uuid}/fork$`).test(path)) return method === "POST";
  return false;
}

function letterGenerationPathAllowed(path: string, method: string): boolean {
  if (isLetterGenerationCapabilityPath(path)) return method === "GET";
  if (isCanonicalLetterGenerationListPath(path)) return method === "GET";
  if (isLetterGenerationCreatePath(path)) return method === "POST";
  if (isLetterGenerationJobPath(path)) return method === "GET";
  if (isLetterGenerationImportPath(path)) return method === "POST";
  return false;
}

function progressPathAllowed(path: string, method: string): boolean {
  if (new RegExp(`^/api/applications/${uuid}/progress$`).test(path)) return method === "GET" || method === "PUT";
  if (new RegExp(`^/api/applications/${uuid}/stages$`).test(path)) return method === "POST";
  if (isCanonicalStageListPath(path)) return method === "GET";
  if (new RegExp(`^/api/applications/${uuid}/stages/${uuid}$`).test(path)) return method === "PUT";
  const stageDelete = path.match(new RegExp(`^/api/applications/${uuid}/stages/${uuid}\\?revision=(\\d+)$`));
  if (stageDelete) return method === "DELETE" && isAsciiLongRevision(stageDelete[1]);
  return false;
}

function extractionPathAllowed(path: string, method: string): boolean {
  if (isCanonicalExtractionListPath(path)) return method === "GET";
  if (isExtractionCreatePath(path)) return method === "POST";
  if (isExtractionJobPath(path)) return method === "GET";
  if (isCanonicalExtractionPreviewPath(path)) return method === "GET";
  if (isExtractionReviewPath(path)) return method === "POST";
  return false;
}

function captureExtractionPathAllowed(path: string, method: string): boolean {
  if (isCanonicalCaptureExtractionListPath(path)) return method === "GET";
  if (isCaptureExtractionCreatePath(path)) return method === "POST";
  if (isCaptureExtractionJobPath(path)) return method === "GET";
  if (isCanonicalCaptureExtractionPreviewPath(path)) return method === "GET";
  return false;
}

function planningPathAllowed(path: string, method: string): boolean {
  if (isCanonicalScheduleListPath(path) || isCanonicalTaskListPath(path) || isCanonicalUpcomingPath(path)) {
    return method === "GET";
  }
  if (new RegExp(`^/api/applications/${uuid}/schedules$`).test(path)) return method === "POST";
  if (new RegExp(`^/api/applications/${uuid}/tasks$`).test(path)) return method === "POST";
  if (new RegExp(`^/api/applications/${uuid}/schedules/${uuid}$`).test(path)) return method === "PUT";
  if (new RegExp(`^/api/applications/${uuid}/tasks/${uuid}$`).test(path)) return method === "PUT";
  const scheduleDelete = path.match(new RegExp(`^/api/applications/${uuid}/schedules/${uuid}\\?revision=(\\d+)$`));
  if (scheduleDelete) return method === "DELETE" && isAsciiLongRevision(scheduleDelete[1]);
  const taskDelete = path.match(new RegExp(`^/api/applications/${uuid}/tasks/${uuid}\\?revision=(\\d+)$`));
  if (taskDelete) return method === "DELETE" && isAsciiLongRevision(taskDelete[1]);
  return false;
}

export async function proxyBackend(request: Request, path: string) {
  const inboxPath = (path === "/api/gmail/inbox" && request.method === "GET")
    || (request.method === "POST" && (path === "/api/gmail/sync"
      || new RegExp(`^/api/gmail/messages/[A-Za-z0-9_-]{1,128}/(?:ignore|(?:link|unlink)/${uuid})$`).test(path)));
  const autoPath = (request.method === "GET" && path === "/api/gmail/auto")
    || (request.method === "POST" && ["/api/gmail/auto/enable", "/api/gmail/auto/disable"].includes(path));
  const companyPath = request.method === "POST" && new RegExp("^/api/gmail/company/(" + uuid + ")$").exec(path);
  const gmailPath = !!companyPath || autoPath || inboxPath || (path === "/api/gmail/status" ? request.method === "GET"
    : ["/api/gmail/connect", "/api/gmail/disconnect"].includes(path) && request.method === "POST");
  const mailPath = (path === "/api/mail-demo" && request.method === "GET")
    || (request.method === "POST" && /^\/api\/mail-demo\/(?:connect|disconnect|sync|fail|messages\/[A-Za-z0-9_-]{1,64}\/(?:review|ignore))$/.test(path));
  const applicationPath = applicationPathAllowed(path, request.method);
  const submissionPath = new RegExp(`^/api/applications/${uuid}/submission$`).test(path);
  const submittedDocumentsPath = new RegExp(`^/api/applications/${uuid}/submitted-documents$`).test(path);
  const documentPath = documentPathAllowed(path, request.method);
  const preparationPath = preparationPathAllowed(path, request.method);
  const sourcePath = sourcePathAllowed(path, request.method);
  const letterPath = letterPathAllowed(path, request.method);
  const letterGenerationPath = letterGenerationPathAllowed(path, request.method);
  const progressPath = progressPathAllowed(path, request.method);
  const planningPath = planningPathAllowed(path, request.method);
  const extractionPath = extractionPathAllowed(path, request.method);
  const captureExtractionPath = captureExtractionPathAllowed(path, request.method);
  if (submissionPath && request.method !== "POST") return new Response(null, { status: 404 });
  if (submittedDocumentsPath && request.method !== "GET" && request.method !== "POST") return new Response(null, { status: 404 });
  if (!gmailPath && !mailPath && !paths.has(path) && !applicationPath && !submissionPath && !submittedDocumentsPath && !documentPath
    && !preparationPath && !sourcePath && !letterPath && !letterGenerationPath && !progressPath && !planningPath
    && !extractionPath && !captureExtractionPath) {
    return new Response(null, { status: 404 });
  }
  const expectedOrigin = new URL(process.env.FRONTEND_URL ?? "http://localhost:3000").origin;
  if ((request.method === "POST" || request.method === "PUT" || request.method === "DELETE")
    && request.headers.get("origin") !== expectedOrigin) {
    return Response.json({ detail: "요청 출처를 확인할 수 없습니다." }, { status: 403 });
  }
  try {
    const headers = new Headers({ Accept: "application/json" });
    for (const name of ["cookie", "x-csrf-token", "x-xsrf-token", "content-type"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    let body: string | undefined;
    const largePayload = applicationPath || submissionPath || documentPath || submittedDocumentsPath
      || preparationPath || sourcePath || progressPath || planningPath;
    const applicationPut = request.method === "PUT" && new RegExp(`^/api/applications/${uuid}$`).test(path);
    const requestLimit = letterPath ? 8388608
      : letterGenerationPath ? LETTER_GENERATION_REQUEST_BYTES
      : (preparationPath || sourcePath || applicationPut || progressPath || planningPath || extractionPath
        || captureExtractionPath) ? 1048576
      : largePayload ? 262144 : 8192;
    if (request.method === "POST" || request.method === "PUT") {
      const reader = request.body?.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      body = "";
      if (reader) try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > requestLimit) return new Response(null, { status: 413 });
          body += decoder.decode(value, { stream: true });
        }
        body += decoder.decode();
      } finally { await reader.cancel(); }
      if ((mailPath || gmailPath) && body) return new Response(null, { status: 400 });
      if (extractionPath) {
        const parsedBody = parseExtractionJsonBody(body ?? "");
        const validBody = isExtractionReviewPath(path)
          ? isExtractionReviewRequest(parsedBody)
          : isExtractionCreateRequest(parsedBody);
        if (!validBody) {
          return Response.json({ code: "INVALID_EXTRACTION", detail: "추출 요청 내용을 확인해 주세요." }, { status: 400 });
        }
      }
      if (captureExtractionPath) {
        const parsedBody = parseCaptureExtractionJsonBody(body ?? "");
        if (!isCaptureExtractionCreateRequest(parsedBody)) {
          return Response.json({ code: "INVALID_EXTRACTION", detail: "캡처 읽기 요청 내용을 확인해 주세요." }, { status: 400 });
        }
      }
      if (letterGenerationPath) {
        const parsedBody = parseLetterGenerationJsonBody(body ?? "");
        const validBody = isLetterGenerationImportPath(path)
          ? isLetterGenerationImportRequest(parsedBody)
          : isLetterGenerationCreateRequest(parsedBody);
        if (!validBody) {
          return Response.json({ code: "INVALID_LETTER", detail: "수정안 생성 요청 내용을 확인해 주세요." }, { status: 400 });
        }
      }
    }
    const upstream = await fetch(new URL(path, process.env.BACKEND_URL ?? "http://localhost:8080"), {
      method: request.method, headers, body, cache: "no-store", redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    if (upstream.status >= 300 && upstream.status < 400) throw new Error("redirect");
    if (isCanonicalCaptureHistoryPath(path) && upstream.ok && upstream.status !== 200) throw new Error("invalid history status");
    if (gmailPath && !upstream.ok) {
      await upstream.body?.cancel();
      return Response.json({ code: "GMAIL_UNAVAILABLE" }, {
        status: upstream.status, headers: { "Cache-Control": "no-store" },
      });
    }
    if (gmailPath && upstream.status !== 200) throw new Error("invalid gmail status");
    if (upstream.status === 204) {
      if (letterGenerationPath) throw new Error("generation empty success");
      const headers = new Headers({ "Cache-Control": "no-store" });
      for (const cookie of upstream.headers.getSetCookie()) headers.append("Set-Cookie", cookie);
      return new Response(null, { status: 204, headers });
    }
    const reader = upstream.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          const generationLimit = isCanonicalLetterGenerationListPath(path) || isLetterGenerationCapabilityPath(path)
            ? LETTER_GENERATION_LIST_JSON_BYTES
            : LETTER_GENERATION_JSON_BYTES;
          if (size > ((letterPath) ? LETTER_GENERATION_JSON_BYTES
            : letterGenerationPath ? generationLimit
            : (largePayload || extractionPath || captureExtractionPath) ? 1048576 : 262144)) {
            throw new Error("response too large");
          }
          chunks.push(value);
        }
      } finally { await reader.cancel(); }
    }
    const output = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
    const parsed: unknown = JSON.parse(new TextDecoder().decode(output));
    if (parsed === null || typeof parsed !== "object") throw new Error("invalid response");
    if (gmailPath && !(companyPath ? parseCompanyView(parsed, companyPath[1])
      : autoPath ? parseGmailAuto(parsed) : inboxPath ? parseGmailInbox(parsed)
      : path === "/api/gmail/connect" ? parseGmailUrl(parsed) : parseGmailStatus(parsed))) {
      throw new Error("invalid gmail response");
    }
    if (isCanonicalCaptureHistoryPath(path) && upstream.ok) {
      const query = new URL(path, "http://local").searchParams;
      if (!isCaptureHistoryPage(parsed, {page: Number(query.get("page")), size: Number(query.get("size"))})) throw new Error("invalid history");
    }
    if (letterGenerationPath && upstream.ok) {
      const applicationId = letterGenerationApplicationId(path);
      const jobId = letterGenerationJobId(path);
      if (!applicationId) throw new Error("invalid generation path");
      if (isLetterGenerationCapabilityPath(path)) {
        if (upstream.status !== 200 || !isLetterGenerationCapability(parsed)) throw new Error("invalid capability");
      } else if (isCanonicalLetterGenerationListPath(path)) {
        const parsedQuery = parseLetterGenerationListQuery(new URL(path, "http://generation.invalid").searchParams);
        if (upstream.status !== 200 || !parsedQuery.ok
          || !isLetterGenerationSummaryPage(parsed, applicationId, parsedQuery.query)) {
          throw new Error("invalid generation list");
        }
      } else if (isLetterGenerationCreatePath(path)) {
        if (!isLetterGenerationCreateSuccessStatus(upstream.status)
          || !isLetterGenerationView(parsed, { applicationId })) {
          throw new Error("invalid generation create");
        }
      } else if (isLetterGenerationJobPath(path)) {
        if (upstream.status !== 200 || !jobId || !isLetterGenerationView(parsed, { applicationId, jobId })) {
          throw new Error("invalid generation job");
        }
      } else if (isLetterGenerationImportPath(path)) {
        if (!isLetterGenerationImportSuccessStatus(upstream.status) || !isLetterView(parsed, applicationId)) {
          throw new Error("invalid generation import");
        }
      }
    }
    const contentType = upstream.headers.get("content-type") ?? "";
    const responseHeaders = new Headers({ "Cache-Control": "no-store", "Content-Type": contentType.includes("problem+json") ? "application/problem+json" : "application/json" });
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("Set-Cookie", cookie);
    if (!upstream.headers.get("content-type")?.includes("json")) throw new Error("invalid response");
    return new Response(output, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ code: "BACKEND_UNAVAILABLE", detail: "연결하지 못했습니다. 입력 내용은 유지됩니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
