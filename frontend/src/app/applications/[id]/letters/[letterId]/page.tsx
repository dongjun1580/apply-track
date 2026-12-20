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
    <h1>자기소개서</h1>
    <p className="intro">초안을 만들 당시의 공고, 문항, 선택한 파일 버전을 확인하고 답변을 중간 저장하거나 확정합니다. 확정본만 복사할 수 있으며 지원 상태는 바뀌지 않습니다.</p>
    <LetterScreen applicationId={id} letterId={letterId} loginUrl={loginUrl} />
  </main>;
}
