import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import { parseUiPlanningSearchParams, type PageSearchParams } from "@/lib/planning-query";
import PlanningScreen, { InvalidPlanningList } from "./planning-screen";

export const dynamic = "force-dynamic";

export default async function PlanningPage({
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
  const parsed = parseUiPlanningSearchParams(localParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/progress`}>전형·결과 관리</Link>
    </p>
    <h1>일정·할 일</h1>
    <p className="intro">면접·시험 일정과 확인할 일을 직접 기록합니다. 일정 완료나 시간 경과가 전형·전체 결과를 바꾸지 않습니다.</p>
    {parsed.ok
      ? <PlanningScreen applicationId={id} query={parsed.query} loginUrl={loginUrl} />
      : <InvalidPlanningList applicationId={id} />}
  </main>;
}
