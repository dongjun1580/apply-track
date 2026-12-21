import {
  apiExtractionPreviewPath, EXTRACTION_PREVIEW_DEFAULTS, parseExtractionPreviewQuery,
} from "@/lib/document-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parseExtractionPreviewQuery(new URL(request.url).searchParams, EXTRACTION_PREVIEW_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "잘못된 미리보기 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiExtractionPreviewPath(id, parsed.query));
}
