import Link from "next/link";
import PostingReview from "./posting-review";
export const dynamic = "force-dynamic";

export default async function NewApplication({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  const { login } = await searchParams;
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell"><Link href="/">Apply Track</Link><h1>지원할 공고 확인</h1>
    <p>사람인 공고 주소를 입력하거나 정보를 직접 작성해 주세요.</p>
    {login === "failed" && <p role="alert">Google 로그인을 완료하지 못했습니다. 다시 시도하거나 공고 정보를 먼저 작성해 주세요.</p>}
    <Link href="/applications">지원 목록</Link>
    <PostingReview loginUrl={loginUrl} />
  </main>;
}
