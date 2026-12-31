import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import LetterGenerationJobScreen from "./generation-job-screen";

export const dynamic = "force-dynamic";

export default async function LetterGenerationJobPage({
  params,
}: {
  params: Promise<{ id: string; jobId: string }>;
}) {
  const { id, jobId } = await params;
  if (!isUuid(id) || !isUuid(jobId)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/letter-generations`}>생성 작업 목록</Link>
      <Link href={`/applications/${id}/letters`}>자기소개서 초안</Link>
    </p>
    <h1>자기소개서 수정안</h1>
    <p className="intro">생성 작업의 고정 입력과 후보를 확인합니다. 가져오기 전에는 초안이 만들어지지 않으며, 기존 수동 초안은 바뀌지 않습니다.</p>
    <LetterGenerationJobScreen applicationId={id} jobId={jobId} loginUrl={loginUrl} />
  </main>;
}
