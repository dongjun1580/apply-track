import { apiUpcomingPath, parseUpcomingQuery, UPCOMING_DEFAULTS } from "@/lib/planning-query";
import { proxyBackend } from "@/lib/backend-proxy";

export async function GET(request: Request) {
  const parsed = parseUpcomingQuery(new URL(request.url).searchParams, UPCOMING_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_SCHEDULE", detail: "잘못된 다가오는 일정 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiUpcomingPath(parsed.query));
}
