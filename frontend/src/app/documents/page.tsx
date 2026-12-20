import Link from "next/link";
import DocumentLibrary from "./document-library";

export const dynamic = "force-dynamic";

export default function DocumentsPage() {
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell">
    <Link href="/">Apply Track</Link>
    <h1>기본 서류</h1>
    <p className="intro">이력서와 자기소개서 파일을 올려 두고, 지원할 때 특정 버전을 다시 사용할 수 있습니다.</p>
    <p className="nav-links"><Link href="/applications">지원 목록</Link> <Link href="/applications/new">새 지원 등록</Link></p>
    <DocumentLibrary loginUrl={loginUrl} />
  </main>;
}
