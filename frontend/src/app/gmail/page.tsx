import Link from "next/link";
import GmailSettings from "./gmail-settings";
import styles from "./gmail.module.css";

export default async function GmailPage({ searchParams }: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const { result } = await searchParams;
  const outcome = result === "cancelled" || result === "failed" ? result : null;
  return <main className={`shell ${styles.page}`}>
    <Link href="/applications">지원 목록</Link>
    <h1>Gmail 연결</h1>
    <p className="intro">Apply Track 로그인과 별도로 Google에서 Gmail 읽기 권한에 동의할 수 있습니다.</p>
    <GmailSettings key={outcome} outcome={outcome} />
    <section className={styles.explanation} aria-labelledby="permissions">
      <h2 id="permissions">동의하기 전에</h2>
      <dl>
        <dt>권한 범위</dt>
        <dd>선택한 Gmail 계정의 모든 메일을 읽을 수 있는 권한입니다. 메일 전송·수정·삭제 권한은 요청하지 않습니다.</dd>
        <dt>현재 기능</dt>
        <dd>직접 확인하거나 자동 확인을 켜면 처음에는 최근 30일의 채용 관련 메일에서 제목과 미리보기 문구를 읽습니다. 전형 결과는 직접 검토하고 저장해야 반영됩니다.</dd>
        <dt>연결 기간</dt>
        <dd>서버 메모리에 임시로 보관한 접근 권한은 만료되거나 서버를 재시작하면 사라집니다. 자동으로 갱신하지 않습니다.</dd>
      </dl>
    </section>
  </main>;
}
