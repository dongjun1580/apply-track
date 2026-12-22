import { isUuid } from "@/lib/application-response";
import {
  apiLetterGenerationCreatePath, apiLetterGenerationListPath, LETTER_GENERATION_LIST_DEFAULTS,
  parseLetterGenerationListQuery,
} from "@/lib/letter-generation-query";
import { proxyBackend } from "@/lib/backend-proxy";

function hasQuery(request: Request) {
  return [...new URL(request.url).searchParams.keys()].length > 0;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return new Response(null, { status: 404 });
  const parsed = parseLetterGenerationListQuery(new URL(request.url).searchParams, LETTER_GENERATION_LIST_DEFAULTS);
  if (!parsed.ok) {
    return Response.json({ code: "INVALID_LETTER", detail: "잘못된 생성 작업 목록 조회 조건입니다." }, { status: 400 });
  }
  return proxyBackend(request, apiLetterGenerationListPath(id, parsed.query));
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return new Response(null, { status: 404 });
  if (hasQuery(request)) {
    return Response.json({ code: "INVALID_LETTER", detail: "이 요청에는 조회 조건을 지정할 수 없습니다." }, { status: 400 });
  }
  return proxyBackend(request, apiLetterGenerationCreatePath(id));
}
