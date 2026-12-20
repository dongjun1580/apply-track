import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import LetterScreen from "./letter-screen";

export const dynamic = "force-dynamic";

export default async function LetterDetailPage({
  params,
}: {
  params: Promise<{ id: string; letterId: string }>;
}) {
  const { id, letterId } = await params;
  if (!isUuid(id) || !isUuid(letterId)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/letters`}>초안 목록</Link>
    </p>
    <h1>직접 작성 초안</h1>
    <p className="intro">초안을 만들 당시의 공고, 문항, 선택한 파일 버전을 확인하고 답변을 중간 저장합니다. 최종 확정이나 복사는 아직 없습니다.</p>
    <LetterScreen applicationId={id} letterId={letterId} loginUrl={loginUrl} />
  </main>;
}
