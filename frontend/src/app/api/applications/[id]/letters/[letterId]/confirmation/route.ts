import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export async function POST(request: Request, context: { params: Promise<{ id: string; letterId: string }> }) {
  const { id, letterId } = await context.params;
  if (!validId(id) || !validId(letterId)) return new Response(null, { status: 404 });
  return proxyBackend(request, `/api/applications/${id}/letters/${letterId}/confirmation`);
}
