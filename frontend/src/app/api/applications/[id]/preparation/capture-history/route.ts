import { isUuid } from "@/lib/application-response";
import { captureHistoryPath, parseCaptureHistoryQuery } from "@/lib/capture-history-query";
import { proxyBackend } from "@/lib/backend-proxy";
export async function GET(request: Request, context: {params: Promise<{id: string}>}) {
  const {id} = await context.params;
  if (!isUuid(id)) return new Response(null, {status:404});
  const parsed = parseCaptureHistoryQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return new Response(null, {status:400});
  return proxyBackend(request, captureHistoryPath(id, parsed.query));
}
