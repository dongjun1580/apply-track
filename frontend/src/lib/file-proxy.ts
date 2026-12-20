import "server-only";

const uuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const MAX_UPLOAD_BYTES = 11 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 10485760;
const MAX_ERROR_BYTES = 8192;
const MAX_SUCCESS_JSON_BYTES = 16384;
const TIMEOUT_MS = 60000;
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

type FetchInit = RequestInit & { duplex?: "half" };

function backendBase(): string {
  return process.env.BACKEND_URL ?? "http://localhost:8080";
}

function expectedOrigin(): string {
  return new URL(process.env.FRONTEND_URL ?? "http://localhost:3000").origin;
}

function unavailable() {
  return Response.json({
    code: "BACKEND_UNAVAILABLE",
    detail: "연결하지 못했습니다. 입력 내용은 유지됩니다. 잠시 후 다시 시도해 주세요.",
  }, { status: 502, headers: { "Cache-Control": "no-store" } });
}

function copyAuthHeaders(request: Request, extra: string[] = []): Headers {
  const headers = new Headers();
  for (const name of ["cookie", "x-csrf-token", "x-xsrf-token", ...extra]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

function appendCookies(from: Headers, to: Headers) {
  for (const cookie of from.getSetCookie()) to.append("Set-Cookie", cookie);
}

async function cancelBody(body: ReadableStream<Uint8Array> | null | undefined) {
  try { await body?.cancel(); } catch { /* already closed */ }
}

async function readBounded(stream: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array> {
  const reader = stream?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!reader) return new Uint8Array();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw new Error("too large");
      chunks.push(value);
    }
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

function jsonFromBytes(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder().decode(bytes));
}

function problemResponse(status: number, parsed: unknown, cookies: Headers): Response {
  const headers = new Headers({ "Cache-Control": "no-store", "Content-Type": "application/json" });
  appendCookies(cookies, headers);
  if (!parsed || typeof parsed !== "object") {
    return Response.json({ detail: "요청을 처리하지 못했습니다. 입력 내용은 유지됩니다." }, { status, headers });
  }
  const item = parsed as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  if (typeof item.code === "string") body.code = item.code;
  if (typeof item.detail === "string") body.detail = item.detail;
  if (typeof item.status === "number") body.status = item.status;
  if (!body.detail) body.detail = "요청을 처리하지 못했습니다. 입력 내용은 유지됩니다.";
  return Response.json(body, { status, headers });
}

function boundedUploadStream(request: Request, signal: AbortSignal, onOverflow: () => void): ReadableStream<Uint8Array> {
  const reader = request.body?.getReader();
  let size = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!reader) {
        controller.close();
        return;
      }
      if (signal.aborted) {
        await reader.cancel();
        controller.error(new Error("aborted"));
        return;
      }
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      size += value.byteLength;
      if (size > MAX_UPLOAD_BYTES) {
        onOverflow();
        await reader.cancel();
        controller.error(new Error("too large"));
        return;
      }
      controller.enqueue(value);
    },
    async cancel() {
      try { await reader?.cancel(); } catch { /* already closed */ }
    },
  });
}

function countedDownloadStream(stream: ReadableStream<Uint8Array> | null, max: number): ReadableStream<Uint8Array> {
  const reader = stream?.getReader();
  let size = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!reader) {
        controller.close();
        return;
      }
      const { done, value } = await reader.read();
      if (done) {
        if (size !== max) {
          controller.error(new Error("incomplete download"));
          return;
        }
        controller.close();
        return;
      }
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        controller.error(new Error("too large"));
        return;
      }
      controller.enqueue(value);
    },
    async cancel() {
      try { await reader?.cancel(); } catch { /* already closed */ }
    },
  });
}

export async function proxyFileUpload(request: Request) {
  if (request.method !== "POST") return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== expectedOrigin()) {
    return Response.json({ detail: "요청 출처를 확인할 수 없습니다." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    await cancelBody(request.body);
    return Response.json({ code: "INVALID_FILE", detail: "파일 업로드 형식을 확인해 주세요." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const declared = request.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_UPLOAD_BYTES)) {
    await cancelBody(request.body);
    return Response.json({ code: "FILE_TOO_LARGE", detail: "파일은 10MB까지 올릴 수 있습니다." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }

  const timeout = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
  let overflow = false;
  try {
    const headers = copyAuthHeaders(request, ["content-type"]);
    headers.set("Accept", "application/json");
    const init: FetchInit = {
      method: "POST",
      headers,
      body: boundedUploadStream(request, timeout, () => { overflow = true; }),
      cache: "no-store",
      redirect: "manual",
      signal: timeout,
      duplex: "half",
    };
    const upstream = await fetch(new URL("/api/files", backendBase()), init);
    if (upstream.status >= 300 && upstream.status < 400) {
      await cancelBody(upstream.body);
      throw new Error("redirect");
    }
    const limit = upstream.ok ? MAX_SUCCESS_JSON_BYTES : MAX_ERROR_BYTES;
    const bytes = await readBounded(upstream.body, limit);
    const parsed = jsonFromBytes(bytes);
    if (parsed === null || typeof parsed !== "object") throw new Error("invalid response");
    if (!upstream.headers.get("content-type")?.includes("json")) throw new Error("invalid response");
    if (!upstream.ok) return problemResponse(upstream.status, parsed, upstream.headers);
    const headersOut = new Headers({
      "Cache-Control": "no-store",
      "Content-Type": upstream.headers.get("content-type")?.includes("problem+json") ? "application/problem+json" : "application/json",
    });
    appendCookies(upstream.headers, headersOut);
    return new Response(new Uint8Array(bytes), { status: upstream.status, headers: headersOut });
  } catch {
    await cancelBody(request.body);
    if (overflow) {
      return Response.json({ code: "FILE_TOO_LARGE", detail: "파일은 10MB까지 올릴 수 있습니다." }, { status: 413, headers: { "Cache-Control": "no-store" } });
    }
    return unavailable();
  }
}

export async function proxyFileDownload(request: Request, id: string) {
  if (request.method !== "GET" || !uuid.test(id)) return new Response(null, { status: 404 });
  const timeout = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
  let upstream: Response | undefined;
  try {
    const headers = copyAuthHeaders(request);
    headers.set("Accept", "application/pdf, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/json");
    upstream = await fetch(new URL(`/api/files/${id}`, backendBase()), {
      method: "GET",
      headers,
      cache: "no-store",
      redirect: "manual",
      signal: timeout,
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      await cancelBody(upstream.body);
      throw new Error("redirect");
    }
    if (!upstream.ok) {
      const bytes = await readBounded(upstream.body, MAX_ERROR_BYTES);
      let parsed: unknown = null;
      try { parsed = jsonFromBytes(bytes); } catch { parsed = null; }
      return problemResponse(upstream.status, parsed, upstream.headers);
    }
    const mediaType = (upstream.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const disposition = upstream.headers.get("content-disposition") ?? "";
    const lengthHeader = upstream.headers.get("content-length");
    const length = lengthHeader && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : null;
    if (!ALLOWED_MIME.has(mediaType) || !/^attachment(?:;|$)/i.test(disposition)
      || length === null || length < 1 || length > MAX_DOWNLOAD_BYTES) {
      await cancelBody(upstream.body);
      throw new Error("invalid download");
    }
    const headersOut = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": mediaType,
      "Content-Disposition": disposition,
    });
    if (length !== null) headersOut.set("Content-Length", String(length));
    appendCookies(upstream.headers, headersOut);
    return new Response(countedDownloadStream(upstream.body, length), { status: 200, headers: headersOut });
  } catch {
    await cancelBody(upstream?.body);
    return unavailable();
  }
}
