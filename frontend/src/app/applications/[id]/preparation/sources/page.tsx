import Link from "@/app/applications/application-link";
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
    <h1>지원 서류 선택</h1>
    <p className="intro">이 지원에 쓸 이력서와 자기소개서 파일을 고른 뒤 저장합니다. 새 파일을 추가해도 이전에 고른 파일은 그대로 유지됩니다.</p>
    <SourcesScreen applicationId={id} loginUrl={loginUrl} />
  </main>;
}
