import { apiCaptureExtractionCreatePath } from "@/lib/capture-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function POST(request: Request, context: { params: Promise<{ id: string; captureId: string }> }) {
  const { id, captureId } = await context.params;
  if (!validId(id) || !validId(captureId)) {
    return new Response(null, { status: 404 });
  }
  if (hasQuery(request)) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "이 요청에는 조회 조건을 지정할 수 없습니다." }, { status: 400 });
  }
  return proxyBackend(request, apiCaptureExtractionCreatePath(id, captureId));
}
