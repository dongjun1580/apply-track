import { useCallback, useEffect, useRef, useState } from "react";
import { gmailAuto, type GmailAuto } from "@/lib/gmail-auto";
import GmailInboxPanel from "./gmail-inbox-panel";
import styles from "./gmail.module.css";

const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short",
});

export default function GmailMailbox({ recheck }: { recheck: () => void }) {
  const [auto, setAuto] = useState<GmailAuto | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const wasEnabled = useRef(false);
  const revision = useRef(0);
  const changing = useRef(false);

  const refresh = useCallback(async () => {
    if (changing.current) return;
    const current = ++revision.current;
    try {
      const next = await gmailAuto();
      if (current !== revision.current) return;
      if (wasEnabled.current && !next.enabled) recheck();
      wasEnabled.current = next.enabled;
      setAuto(next);
      setError(false);
    } catch {
      if (current === revision.current) setError(true);
    }
  }, [recheck]);

  useEffect(() => {
    void refresh();
    return () => { revision.current++; };
  }, [refresh]);

  useEffect(() => {
    if (!auto?.enabled) return;
    function whenVisible() {
      if (!document.hidden) void refresh();
    }
    const timer = window.setInterval(whenVisible, 15000);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [auto?.enabled, refresh]);

  async function toggle() {
    if (changing.current || !auto) return;
    changing.current = true;
    const current = ++revision.current;
    setSaving(true);
    try {
      const next = await gmailAuto(auto.enabled ? "disable" : "enable");
      if (current !== revision.current) return;
      if (next.enabled === auto.enabled) throw new Error();
      wasEnabled.current = next.enabled;
      setAuto(next);
      setError(false);
    } catch {
      if (current === revision.current) setError(true);
    } finally {
      changing.current = false;
      if (current === revision.current) setSaving(false);
    }
  }

  const label = error ? "확인 필요" : !auto ? "불러오는 중" : !auto.enabled ? "꺼짐"
    : auto.running ? "확인 중" : auto.failures ? "재시도 대기" : "켜짐";

  return <>
    <section className={styles.auto} id="gmail-auto" aria-labelledby="auto-title">
      <div className={styles.row}>
        <h3 id="auto-title">채용 메일 자동 확인</h3>
        <strong role="status" className={auto?.enabled && !error ? styles.connected : styles.badge}>
          {saving ? "변경 중" : label}
        </strong>
      </div>
      <p>켜면 서버가 지금부터 채용 메일의 제목과 미리보기 문구를 읽습니다. 첫 확인을 마친 뒤에는 화면을 닫아도 10분마다 확인합니다.</p>
      <p className="note">연결이 만료되거나 해제되면 자동 확인이 중단됩니다. 서버를 다시 시작해도 설정이 초기화됩니다.</p>
      {auto?.enabled && !error && <div className={styles.timing}>
        {auto.failures > 0 && <p>연속 {auto.failures}회 실패했습니다. 실패가 반복되면 간격을 늘려 다시 시도합니다.</p>}
        {auto.nextCheckAt && !auto.running && <p>{auto.failures ? "다음 재시도" : "다음 확인"} · <time dateTime={auto.nextCheckAt}>
          {koreanTime.format(new Date(auto.nextCheckAt))} (한국 시간)
        </time></p>}
      </div>}
      {error && <p role="alert">자동 확인 상태를 확인할 수 없습니다. 상태를 새로고침한 뒤에도 문제가 계속되면 Gmail 연결을 확인하세요.</p>}
      <div className={styles.actions}>
        {auto && (!error || auto.enabled) && <button type="button" className={auto.enabled ? undefined : styles.primary}
          disabled={saving} onClick={() => void toggle()}>
          {auto.enabled ? "자동 확인 끄기" : "자동 확인 켜기"}
        </button>}
        <button type="button" disabled={saving} onClick={() => void refresh()}>자동 확인 상태 새로고침</button>
      </div>
    </section>
    <GmailInboxPanel auto={auto} recheck={recheck} />
  </>;
}
