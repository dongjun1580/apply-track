import { proxyBackend } from "@/lib/backend-proxy";

async function route(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (new URL(request.url).search || !["status", "connect", "disconnect", "inbox", "sync", "auto"].includes(action)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, "/api/gmail/" + action);
}

export { route as GET, route as POST };
