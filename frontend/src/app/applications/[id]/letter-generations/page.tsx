import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import {
  parseUiLetterGenerationListSearchParams, type PageSearchParams,
} from "@/lib/letter-generation-query";
import LetterGenerationsScreen, { InvalidLetterGenerationList } from "./generations-screen";

export const dynamic = "force-dynamic";

export default async function LetterGenerationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PageSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const generationParams = { ...await searchParams };
  delete generationParams.list;
  const parsed = parseUiLetterGenerationListSearchParams(generationParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/preparation`}>지원 준비</Link>
      <Link href={`/applications/${id}/letters`}>자기소개서 초안</Link>
    </p>
    <h1>자기소개서 수정안 생성</h1>
    <p className="intro">확인한 문항, 선택한 문서 버전, 검토된 읽기 결과로 수정안을 만듭니다. 전송 전에 파일명과 공고를 확인하고, 성공한 결과는 검토한 뒤에만 새 초안으로 가져옵니다.</p>
    {parsed.ok
      ? <LetterGenerationsScreen applicationId={id} page={parsed.query.page} loginUrl={loginUrl} />
      : <InvalidLetterGenerationList applicationId={id} />}
  </main>;
}
