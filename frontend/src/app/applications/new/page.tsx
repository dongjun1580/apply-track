import Link from "next/link";
import PostingReview from "./posting-review";
export const dynamic = "force-dynamic";

export default async function NewApplication({ searchParams }: { searchParams: Promise<{ login?: string }> }) {
  const { login } = await searchParams;
  const loginUrl = new URL("/oauth2/authorization/google", process.env.BACKEND_PUBLIC_URL ?? "http://localhost:8080").toString();
  return <main className="shell"><Link href="/">Apply Track</Link><h1>지원할 공고 확인</h1>
    <p>공고 본문을 붙여 넣고 회사명·공고 제목·마감을 확인·보완한 뒤 준비 중으로 저장해 주세요. 공고 주소는 참고용으로 선택 입력할 수 있으며, 주소만으로는 정보를 가져오지 못할 수 있습니다.</p>
    {login === "failed" && <p role="alert">Google 로그인을 완료하지 못했습니다. 다시 시도하거나 공고 정보를 먼저 작성해 주세요.</p>}
    <Link href="/applications">지원 목록</Link>
    <PostingReview loginUrl={loginUrl} />
  </main>;
}
