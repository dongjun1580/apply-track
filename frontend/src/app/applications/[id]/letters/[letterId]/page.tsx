import "./editor.css";
import Link from "@/app/applications/application-link";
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
  return <main className="shell letter-editor">
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
      <Link href={`/applications/${id}`}>지원 상세</Link>
      <Link href={`/applications/${id}/letters`}>초안 목록</Link>
    </p>
    <h1>자기소개서</h1>
    <LetterScreen applicationId={id} letterId={letterId} loginUrl={loginUrl} />
  </main>;
}
