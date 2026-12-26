import { isUuid } from "@/lib/application-response";
import { apiLetterGenerationImportPath } from "@/lib/letter-generation-query";
import { proxyBackend } from "@/lib/backend-proxy";

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function POST(request: Request, context: { params: Promise<{ id: string; jobId: string }> }) {
  const { id, jobId } = await context.params;
  if (!isUuid(id) || !isUuid(jobId)) return new Response(null, { status: 404 });
  if (hasQuery(request)) {
    return Response.json({ code: "INVALID_LETTER", detail: "이 요청에는 조회 조건을 지정할 수 없습니다." }, { status: 400 });
  }
  return proxyBackend(request, apiLetterGenerationImportPath(id, jobId));
}
