import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import SourcesScreen from "./sources-screen";

export const dynamic = "force-dynamic";

export default async function PreparationSourcesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/preparation`}>지원 준비</Link>
    </p>
    <h1>기본 문서 선택</h1>
    <p className="intro">이 지원 준비에 사용할 이력서와 자기소개서의 특정 버전을 고릅니다. 최신 버전을 자동으로 고르지 않으며, 선택을 저장해도 지원 상태는 바뀌지 않습니다.</p>
    <SourcesScreen applicationId={id} loginUrl={loginUrl} />
  </main>;
}
