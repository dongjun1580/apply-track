import { apiTaskDeletePath, parsePlanningRevisionQuery } from "@/lib/planning-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function PUT(request: Request, context: { params: Promise<{ id: string; taskId: string }> }) {
  const { id, taskId } = await context.params;
  if (!validId(id) || !validId(taskId) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}/tasks/${taskId}`);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; taskId: string }> }) {
  const { id, taskId } = await context.params;
  if (!validId(id) || !validId(taskId)) {
    return new Response(null, { status: 404 });
  }
  const revision = parsePlanningRevisionQuery(new URL(request.url).searchParams);
  if (revision === null) {
    return Response.json({ code: "INVALID_TASK", detail: "할 일 저장 번호를 확인해 주세요." }, { status: 400 });
  }
  return proxyBackend(request, apiTaskDeletePath(id, taskId, revision));
}
