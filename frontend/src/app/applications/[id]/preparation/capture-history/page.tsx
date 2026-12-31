import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import HistoryScreen from "./history-screen";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return <main className="shell">
    <p className="nav-links"><Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/preparation`}>지원 준비</Link></p>
    <h1>캡처 판독 이력</h1>
    <HistoryScreen key={id} applicationId={id} />
  </main>;
}
