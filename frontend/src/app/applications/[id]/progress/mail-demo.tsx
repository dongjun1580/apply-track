import { useEffect, useRef, useState, type ReactNode } from "react";
import { mailDemo, type MailState } from "@/lib/mail-demo";
import type { StageView } from "@/lib/application-progress-response";
import styles from "./mail-demo.module.css";

const results = { PASSED: "합격", FAILED: "불합격", LOOKUP: "결과 조회 안내", UNKNOWN: "판단 보류" };
const statuses = { PENDING: "검토 대기", REVIEWED: "검토 완료", IGNORED: "무시함" };
const timestamp = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "medium",
});

export default function MailDemo({ stages, disabled, onApply, planningLink }: {
  stages: StageView[];
  disabled: boolean;
  onApply: (target: string, result: "PASSED" | "FAILED") => boolean;
  planningLink: ReactNode;
}) {
  const [inbox, setInbox] = useState<MailState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);

  async function update(...args: Parameters<typeof mailDemo>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(false);
    setNotice("");
    setEditing(null);
    if (!args.length) setInbox(null);
    try {
      const next = await mailDemo(...args);
      setInbox(next);
      if (args[0] === "disconnect") setNotice("모의 계정 연결을 해제하고 예시 메일을 지웠습니다.");
      if (args[0] === "sync" && !next.failed) setNotice("메일을 다시 확인했습니다.");
    } catch {
      setError(true);
      setInbox(null);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!inbox?.connected || busy || editing) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (document.hidden || !document.querySelector("#mail-demo[open]") || inFlight.current) return;
      try {
        const fresh = await mailDemo();
        if (!cancelled && !inFlight.current) setInbox(fresh);
      } catch {
        if (!cancelled && !inFlight.current) {
          setError(true);
          setInbox(null);
        }
      }
    }, 15000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [inbox, busy, editing]);

  const validTarget = target === "new" || stages.some(stage => stage.id === target);
  return <details id="mail-demo" className={styles.panel}
    onToggle={event => { if (event.currentTarget.open) void update(); }}>
    <summary>채용 메일함 체험 <span>모의 계정</span></summary>
    <p className="note">실제 Gmail에 접근하지 않습니다. 예시 메일과 검토 상태는 이 계정의 모든 지원에서 공유되며 연결 해제 시 초기화됩니다.</p>
    <div role="status">{busy ? "처리 중…" : notice}</div>
    {error && <div role="alert" className={styles.row}>
      메일함 상태를 확인할 수 없습니다. 다시 조회해 주세요.
      <button type="button" onClick={() => update()}>다시 시도</button>
    </div>}
    {inbox && !inbox.connected && <button type="button" className={styles.primary}
      disabled={busy} onClick={() => update("connect")}>모의 계정 연결</button>}
    {inbox?.connected && <div aria-busy={busy}>
      <div className={styles.bar}>
        <strong className="ready">모의 계정 연결됨 · 약 1분마다 자동 확인</strong>
        <span>마지막 확인 성공 {inbox.lastSuccessAt
          ? <time dateTime={inbox.lastSuccessAt}>{timestamp.format(new Date(inbox.lastSuccessAt))} (한국 시간)</time>
          : "기록 없음"}</span>
      </div>
      {inbox.failed && <p className="unavailable" role="alert">
        메일 확인 실패를 재현했습니다. 이전 목록을 유지합니다. ‘지금 확인’으로 다시 시도하세요.
      </p>}
      <div className={styles.row}>
        <button type="button" className={styles.primary} disabled={busy} onClick={() => update("sync")}>지금 확인</button>
        <button type="button" disabled={busy} onClick={() => update("fail")}>실패 재현</button>
        <button type="button" disabled={busy} onClick={() => update("disconnect")}>연결 해제</button>
      </div>
      <h2>예시 메일 {inbox.messages.length}건 · 검토 대기 {inbox.messages.filter(m => m.status === "PENDING").length}건</h2>
      <p className="note">검토 완료와 무시는 메일 상태만 바꿉니다. 전형 결과는 직접 입력하고 저장해야 반영됩니다.</p>
      <ul className={styles.list}>
        {inbox.messages.map(({ id, result, subject, status }) => <li key={id}
          data-result={result} data-status={status} data-message-id={id}>
          <div className={styles.bar}>
            <strong className={styles.badge}>{results[result]}</strong>
            <span>{statuses[status]}</span>
          </div>
          <h3>{subject}</h3>
          {status !== "IGNORED" && result === "LOOKUP" && <p>{planningLink}</p>}
          {status !== "IGNORED" && result === "UNKNOWN" && <p className="note">합격 여부를 확인할 수 없어 전형 결과를 비워 둡니다.</p>}
          <div className={styles.row} role="group" aria-label={subject}>
            {status === "PENDING" && <>
              <button type="button" disabled={busy} onClick={() => update("review", id)}>검토 완료</button>
              <button type="button" disabled={busy} onClick={() => update("ignore", id)}>무시</button>
            </>}
            {status !== "IGNORED" && (result === "PASSED" || result === "FAILED") &&
              <button type="button" disabled={busy || disabled} aria-expanded={editing === id}
                onClick={() => { setTarget(""); setEditing(editing === id ? null : id); setNotice(""); }}>
                {editing === id ? "입력 취소" : "결과 입력"}
              </button>}
          </div>
          {editing === id && (result === "PASSED" || result === "FAILED") && <div className={styles.draft}>
            <strong id="demo-warning">이 예시를 전형에 입력한 뒤 저장하면 실제 지원 기록이 바뀝니다.</strong>
            <label htmlFor="demo-target">{results[result]}을 입력할 전형</label>
            <div className={styles.row}>
              <select id="demo-target" value={target} disabled={busy || disabled} onChange={e => setTarget(e.target.value)}>
                <option value="">전형 선택</option>
                {stages.map(s => <option value={s.id} key={s.id}>{s.position}번 · {s.title}</option>)}
                <option value="new">새 전형 등록란</option>
              </select>
              <button type="button" aria-describedby="demo-warning" disabled={busy || disabled || !validTarget}
                onClick={() => {
                  if (onApply(target, result)) {
                    setEditing(null);
                    setNotice("예시 결과를 입력했습니다. 아직 저장되지 않았습니다.");
                  }
                }}>선택한 전형에 입력</button>
            </div>
          </div>}
        </li>)}
      </ul>
    </div>}
  </details>;
}
