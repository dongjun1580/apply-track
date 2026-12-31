import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import { parseUiStageSearchParams, type PageSearchParams } from "@/lib/application-progress-query";
import ProgressScreen, { InvalidStageList } from "./progress-screen";

export const dynamic = "force-dynamic";

export default async function ProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PageSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const localParams = { ...await searchParams };
  delete localParams.list;
  const parsed = parseUiStageSearchParams(localParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
    </p>
    <h1>전형·결과 관리</h1>
    <p className="intro">개별 전형 결과와 지원 전체 최종 결과를 각각 직접 기록합니다. 서류 합격이 최종 합격은 아닙니다.</p>
    {parsed.ok
      ? <ProgressScreen applicationId={id} query={parsed.query} loginUrl={loginUrl} />
      : <InvalidStageList applicationId={id} />}
  </main>;
}
