import Link from "next/link";
import { parseUiPageSearchParams, type PageSearchParams } from "@/lib/application-list-query";
import ApplicationList, { InvalidApplicationList } from "./application-list";
import UpcomingSchedules from "./upcoming-schedules";

export const dynamic = "force-dynamic";

export default async function Applications({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const parsed = parseUiPageSearchParams(await searchParams);
  return <main className="shell">
    <Link href="/">Apply Track</Link>
    <h1>지원 목록</h1>
    <p className="nav-links"><Link href="/applications/new">새 지원 등록</Link> <Link href="/documents">기본 서류</Link> <Link href="/gmail">Gmail 연결</Link> <Link href="/applications/trash">휴지통</Link></p>
    <UpcomingSchedules />
    {parsed.ok ? <ApplicationList query={parsed.query} /> : <InvalidApplicationList />}
  </main>;
}
