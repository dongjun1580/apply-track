import { parseTrashRevisionQuery, applicationTrashDeletePath } from "@/lib/application-trash-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}`);
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, `/api/applications/${id}`);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) {
    return new Response(null, { status: 404 });
  }
  const revision = parseTrashRevisionQuery(new URL(request.url).searchParams);
  if (revision === null) {
    return Response.json({ code: "INVALID_APPLICATION", detail: "입력한 지원 정보와 마감 형식을 확인해 주세요." }, { status: 400 });
  }
  return proxyBackend(request, applicationTrashDeletePath(id, revision));
}
