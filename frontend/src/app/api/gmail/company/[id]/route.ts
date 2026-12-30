import { proxyBackend } from "@/lib/backend-proxy";
import { isUuid } from "@/lib/gmail-inbox-response";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (new URL(request.url).search || !isUuid(id)) return new Response(null, { status: 404 });
  return proxyBackend(request, "/api/gmail/company/" + id);
}
