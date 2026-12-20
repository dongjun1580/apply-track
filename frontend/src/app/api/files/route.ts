import { proxyFileUpload } from "@/lib/file-proxy";

export async function POST(request: Request) {
  return proxyFileUpload(request);
}
