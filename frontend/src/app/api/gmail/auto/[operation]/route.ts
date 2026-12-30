import { proxyBackend } from "@/lib/backend-proxy";

export async function POST(request: Request, context: { params: Promise<{ operation: string }> }) {
  const { operation } = await context.params;
  if (new URL(request.url).search || !["enable", "disable"].includes(operation)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, "/api/gmail/auto/" + operation);
}
