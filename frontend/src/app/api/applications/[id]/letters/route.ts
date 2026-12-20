import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) return new Response(null, { status: 404 });
  return proxyBackend(request, `/api/applications/${id}/letters`);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const page = query.get("page") ?? "0";
  const size = query.get("size") ?? "20";
  if (!/^\d+$/.test(page) || !/^\d+$/.test(size) || Number(size) < 1 || Number(size) > 100) {
    return Response.json({ detail: "잘못된 페이지 요청입니다." }, { status: 400 });
  }
  return proxyBackend(request, `/api/applications/${id}/letters?page=${page}&size=${size}`);
}
