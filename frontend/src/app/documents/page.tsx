import Link from "next/link";
import { parseDocumentReturn } from "@/lib/document-return";
import DocumentLibrary from "./document-library";

export const dynamic = "force-dynamic";

export default async function DocumentsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const returnTo = parseDocumentReturn(await searchParams);
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <Link href="/">Apply Track</Link>
    <h1>기본 서류</h1>
    <p className="intro">이력서와 자기소개서 파일을 올려 두고, 지원할 때 특정 버전을 다시 사용할 수 있습니다.</p>
    <DocumentLibrary key={returnTo ? `${returnTo.applicationId}-${returnTo.kind}` : "standalone"} loginUrl={loginUrl} returnTo={returnTo} />
  </main>;
}
