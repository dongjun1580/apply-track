import { proxyBackend } from "@/lib/backend-proxy";

export async function POST(request: Request) {
  return proxyBackend(request, "/api/applications");
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const page = query.get("page") ?? "0";
  const size = query.get("size") ?? "20";
  if (!/^\d+$/.test(page) || !/^\d+$/.test(size) || Number(size) < 1 || Number(size) > 100) {
    return Response.json({ detail: "잘못된 페이지 요청입니다." }, { status: 400 });
  }
  return proxyBackend(request, `/api/applications?page=${page}&size=${size}`);
}
