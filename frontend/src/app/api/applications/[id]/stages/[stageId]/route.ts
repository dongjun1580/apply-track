import { apiStageDeletePath, parseStageRevisionQuery } from "@/lib/application-progress-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function PUT(request: Request, context: { params: Promise<{ id: string; stageId: string }> }) {
  const { id, stageId } = await context.params;
  if (!validId(id) || !validId(stageId) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}/stages/${stageId}`);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; stageId: string }> }) {
  const { id, stageId } = await context.params;
  if (!validId(id) || !validId(stageId)) {
    return new Response(null, { status: 404 });
  }
  const revision = parseStageRevisionQuery(new URL(request.url).searchParams);
  if (revision === null) {
    return Response.json({ code: "INVALID_STAGE", detail: "전형 저장 번호를 확인해 주세요." }, { status: 400 });
  }
  return proxyBackend(request, apiStageDeletePath(id, stageId, revision));
}
