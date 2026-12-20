import { apiTrashPath, parseTrashQuery, TRASH_LIST_DEFAULTS } from "@/lib/application-trash-query";
import { proxyBackend } from "@/lib/backend-proxy";

export async function GET(request: Request) {
  const parsed = parseTrashQuery(new URL(request.url).searchParams, TRASH_LIST_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_APPLICATION", detail: "잘못된 휴지통 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiTrashPath(parsed.query));
}
