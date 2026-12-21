import {
  apiScheduleListPath, parsePlanningListQuery, PLANNING_LIST_DEFAULTS,
} from "@/lib/planning-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parsePlanningListQuery(new URL(request.url).searchParams, PLANNING_LIST_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_SCHEDULE", detail: "잘못된 일정 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiScheduleListPath(id, parsed.query));
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}/schedules`);
}
