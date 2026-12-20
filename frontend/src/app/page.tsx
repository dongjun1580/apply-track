import { isBackendReady } from "@/lib/backend-status";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function Home() {
  const ready = await isBackendReady();

  return (
    <main className="shell">
      <p className="brand">APPLY TRACK</p>
      <Link href="/applications/new">지원할 공고 확인하기</Link>
      <Link href="/applications">지원 목록</Link>
      <Link href="/documents">기본 서류</Link>
      <h1>지원 준비부터<br />면접 전 확인까지.</h1>
      <p className="intro">공고와 지원 서류, 전형 진행 상황을 한곳에서 관리합니다.</p>
      <section aria-labelledby="status-heading" className="status-card">
        <h2 id="status-heading">개발 환경 연결 확인</h2>
        <p className={ready ? "ready" : "unavailable"}>
          {ready ? "백엔드와 데이터베이스에 연결됐습니다." : "백엔드 또는 데이터베이스 연결을 확인해 주세요."}
        </p>
        <p className="note">Google 로그인 후 공고 정보를 준비 중으로 저장하고 지원 목록에서 확인할 수 있습니다.</p>
      </section>
    </main>
  );
}
