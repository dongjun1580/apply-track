import Link from "next/link";
import { parseDocumentReturn } from "@/lib/document-return";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import {
  parseUiExtractionPreviewSearchParams, type PageSearchParams,
} from "@/lib/document-extraction-query";
import ExtractionDetailScreen, { InvalidExtractionPreview } from "./extraction-detail-screen";

export const dynamic = "force-dynamic";

export default async function ExtractionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PageSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { applicationId, kind, list, ...localParams } = await searchParams;
  const documentReturn = parseDocumentReturn({ applicationId, kind, list });
  const parsed = parseUiExtractionPreviewSearchParams(localParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/">Apply Track</Link>
      {documentReturn && <Link href={documentReturn.sourcesHref}>기본 문서 선택으로 돌아가기</Link>}
      <Link href={documentReturn?.documentsHref ?? "/documents"}>기본 서류</Link>
      <Link href={documentReturn?.listHref ?? "/applications"}>지원 목록</Link>
    </p>
    <h1>읽은 내용 확인</h1>
    <p className="intro">읽은 글과 원본을 대조한 뒤 직접 검토합니다. 확인해도 자기소개서나 문항, 제출 서류는 바뀌지 않습니다.</p>
    {parsed.ok
      ? <ExtractionDetailScreen extractionId={id} previewPage={parsed.query.page} loginUrl={loginUrl} documentReturn={documentReturn} />
      : <InvalidExtractionPreview documentReturn={documentReturn} extractionId={id} />}
  </main>;
}
