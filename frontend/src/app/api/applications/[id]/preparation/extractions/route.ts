import {
  apiCaptureExtractionListPath, parseCaptureExtractionListQuery,
} from "@/lib/capture-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parseCaptureExtractionListQuery(new URL(request.url).searchParams);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "잘못된 캡처 읽기 목록 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiCaptureExtractionListPath(id, parsed.query));
}
