import {
  apiCaptureExtractionPreviewPath, CAPTURE_EXTRACTION_PREVIEW_DEFAULTS, parseCaptureExtractionPreviewQuery,
} from "@/lib/capture-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; extractionId: string }> },
) {
  const { id, extractionId } = await context.params;
  if (!validId(id) || !validId(extractionId)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parseCaptureExtractionPreviewQuery(
    new URL(request.url).searchParams,
    CAPTURE_EXTRACTION_PREVIEW_DEFAULTS,
  );
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_EXTRACTION", detail: "잘못된 미리보기 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiCaptureExtractionPreviewPath(id, extractionId, parsed.query));
}
