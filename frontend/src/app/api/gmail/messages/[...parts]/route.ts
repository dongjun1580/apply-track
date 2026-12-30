import { proxyBackend } from "@/lib/backend-proxy";

export async function POST(request: Request, context: { params: Promise<{ parts: string[] }> }) {
  const { parts } = await context.params;
  if (new URL(request.url).search || parts.some(part => !/^[a-zA-Z0-9_-]{1,128}$/.test(part))) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, "/api/gmail/messages/" + parts.join("/"));
}
