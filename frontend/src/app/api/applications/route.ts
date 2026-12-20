import { API_LIST_DEFAULTS, apiListPath, parseListQuery } from "@/lib/application-list-query";
import { proxyBackend } from "@/lib/backend-proxy";

export async function POST(request: Request) {
  return proxyBackend(request, "/api/applications");
}

export async function GET(request: Request) {
  const parsed = parseListQuery(new URL(request.url).searchParams, API_LIST_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ detail: "잘못된 목록 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiListPath(parsed.query));
}
