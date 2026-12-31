import Link from "@/app/applications/application-link";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import ApplicationEditForm from "./application-edit-form";

export const dynamic = "force-dynamic";

export default async function ApplicationEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
    </p>
    <h1>지원 내용 수정</h1>
    <p className="intro">현재 공고와 메모를 수정합니다. 제출 상태와 제출 당시 기록은 유지됩니다.</p>
    <ApplicationEditForm applicationId={id} loginUrl={loginUrl} />
  </main>;
}
