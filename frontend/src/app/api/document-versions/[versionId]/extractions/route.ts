import {
  apiExtractionCreatePath, apiExtractionListPath, parseExtractionListQuery, EXTRACTION_LIST_DEFAULTS,
} from "@/lib/document-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function GET(request: Request, context: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await context.params;
  if (!validId(versionId)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parseExtractionListQuery(new URL(request.url).searchParams, EXTRACTION_LIST_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "잘못된 추출 목록 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiExtractionListPath(versionId, parsed.query));
}

export async function POST(request: Request, context: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await context.params;
  if (!validId(versionId)) {
    return new Response(null, { status: 404 });
  }
  if (hasQuery(request)) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "이 요청에는 조회 조건을 지정할 수 없습니다." }, { status: 400 });
  }
  return proxyBackend(request, apiExtractionCreatePath(versionId));
}
