import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import PreparationScreen from "./preparation-screen";

export const dynamic = "force-dynamic";

export default async function PreparationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/preparation/capture-history`}>캡처 판독 이력</Link>
      <Link href={`/applications/${id}/preparation/sources`}>기본 문서 선택</Link>
      <Link href={`/applications/${id}/letters`}>자기소개서 초안</Link>
      <Link href={`/applications/${id}/letter-generations`}>수정안 생성</Link>
    </p>
    <h1>지원 준비</h1>
    <p className="intro">문항 캡처를 보관하고, 읽은 글은 확인한 뒤 문항으로 저장합니다. 준비 내용을 저장해도 지원 상태는 바뀌지 않습니다.</p>
    <PreparationScreen applicationId={id} loginUrl={loginUrl} />
  </main>;
}
