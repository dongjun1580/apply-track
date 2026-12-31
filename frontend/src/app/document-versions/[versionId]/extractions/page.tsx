import Link from "next/link";
import { parseDocumentReturn } from "@/lib/document-return";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import {
  parseUiExtractionListSearchParams, type PageSearchParams,
} from "@/lib/document-extraction-query";
import ExtractionListScreen, { InvalidExtractionList } from "./extraction-list-screen";

export const dynamic = "force-dynamic";

export default async function DocumentVersionExtractionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<PageSearchParams>;
}) {
  const { versionId } = await params;
  if (!isUuid(versionId)) notFound();
  const { applicationId, kind, list, ...localParams } = await searchParams;
  const documentReturn = parseDocumentReturn({ applicationId, kind, list });
  const parsed = parseUiExtractionListSearchParams(localParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/">Apply Track</Link>
      {documentReturn && <Link href={documentReturn.sourcesHref}>기본 문서 선택으로 돌아가기</Link>}
      <Link href={documentReturn?.documentsHref ?? "/documents"}>기본 서류</Link>
      <Link href={documentReturn?.listHref ?? "/applications"}>지원 목록</Link>
    </p>
    <h1>문서 내용 읽기</h1>
    <p className="intro">선택한 파일 버전의 글자를 읽고, 결과를 직접 확인합니다. 읽기가 끝나도 자기소개서나 문항에는 자동으로 반영되지 않습니다.</p>
    {parsed.ok
      ? <ExtractionListScreen versionId={versionId} page={parsed.query.page} loginUrl={loginUrl} documentReturn={documentReturn} />
      : <InvalidExtractionList documentReturn={documentReturn} versionId={versionId} />}
  </main>;
}
