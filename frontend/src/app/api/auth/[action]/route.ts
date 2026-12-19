import { proxyBackend } from "@/lib/backend-proxy";
export async function GET(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!["csrf", "status", "session"].includes(action)) return new Response(null, { status: 404 });
  return proxyBackend(request, `/api/auth/${action}`);
}
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (action !== "logout") return new Response(null, { status: 404 });
  return proxyBackend(request, "/api/auth/logout");
}
