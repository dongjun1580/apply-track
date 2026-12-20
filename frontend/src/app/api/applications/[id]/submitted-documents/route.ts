import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) return new Response(null, { status: 404 });
  return proxyBackend(request, `/api/applications/${id}/submitted-documents`);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id)) return new Response(null, { status: 404 });
  return proxyBackend(request, `/api/applications/${id}/submitted-documents`);
}
