import { proxyFileDownload } from "@/lib/file-proxy";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyFileDownload(request, id);
}
