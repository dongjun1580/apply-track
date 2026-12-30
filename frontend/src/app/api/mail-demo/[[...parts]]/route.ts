import { proxyBackend } from "@/lib/backend-proxy";

async function route(request: Request, context: { params: Promise<{ parts?: string[] }> }) {
  const { parts = [] } = await context.params;
  if (new URL(request.url).search || parts.some(part => !/^[a-zA-Z0-9_-]{1,64}$/.test(part))) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, ["/api/mail-demo", ...parts].join("/"));
}

export { route as GET, route as POST };
