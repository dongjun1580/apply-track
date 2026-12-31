import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import LettersScreen from "./letters-screen";

export const dynamic = "force-dynamic";

export default async function LettersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/preparation`}>지원 준비</Link>
      <Link href={`/applications/${id}/letter-generations`}>수정안 생성</Link>
    </p>
    <h1>자기소개서 초안</h1>
    <p className="intro">확인한 문항과 선택한 문서 버전을 고정한 직접 작성 초안을 만듭니다. 확정본과 파생 초안도 이 목록에서 확인합니다. AI 수정안은 생성 화면에서 검토한 뒤 가져옵니다.</p>
    <LettersScreen applicationId={id} loginUrl={loginUrl} />
  </main>;
}
