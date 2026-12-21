import { apiScheduleDeletePath, parsePlanningRevisionQuery } from "@/lib/planning-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function PUT(request: Request, context: { params: Promise<{ id: string; scheduleId: string }> }) {
  const { id, scheduleId } = await context.params;
  if (!validId(id) || !validId(scheduleId) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}/schedules/${scheduleId}`);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; scheduleId: string }> }) {
  const { id, scheduleId } = await context.params;
  if (!validId(id) || !validId(scheduleId)) {
    return new Response(null, { status: 404 });
  }
  const revision = parsePlanningRevisionQuery(new URL(request.url).searchParams);
  if (revision === null) {
    return Response.json({ code: "INVALID_SCHEDULE", detail: "일정 저장 번호를 확인해 주세요." }, { status: 400 });
  }
  return proxyBackend(request, apiScheduleDeletePath(id, scheduleId, revision));
}
