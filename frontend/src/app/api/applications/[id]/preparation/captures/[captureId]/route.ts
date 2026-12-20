import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; captureId: string }> }) {
  const { id, captureId } = await context.params;
  const query = new URL(request.url).searchParams;
  const revision = query.get("revision");
  if (!validId(id) || !validId(captureId) || [...query.keys()].some(key => key !== "revision")) {
    return new Response(null, { status: 404 });
  }
  if (revision === null || !/^\d+$/.test(revision) || !Number.isSafeInteger(Number(revision))) {
    return Response.json({ code: "INVALID_PREPARATION", detail: "준비 편집 버전을 확인해 주세요." }, { status: 400 });
  }
  return proxyBackend(request, `/api/applications/${id}/preparation/captures/${captureId}?revision=${revision}`);
}
