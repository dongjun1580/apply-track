import { apiExtractionReviewPath } from "@/lib/document-extraction-query";
import { proxyBackend } from "@/lib/backend-proxy";

function validId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!validId(id) || hasQuery(request)) {
    return new Response(null, { status: 404 });
  }
  return proxyBackend(request, apiExtractionReviewPath(id));
}
