import Link from "next/link";
import type { GmailAuto } from "@/lib/gmail-auto";
import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react";
import { gmailInbox, GmailInboxConflict, type GmailInbox } from "@/lib/gmail-inbox";
import type { StageView } from "@/lib/application-progress-response";
import styles from "./gmail-inbox.module.css";

type Progress = {
  applicationId: string;
  stages: StageView[];
  disabled: boolean;
  onApply: (id: string, result: "PASSED" | "FAILED") => boolean;
  planningLink: ReactNode;
  guardNavigation: MouseEventHandler<HTMLAnchorElement>;
};

const labels = { PASSED: "합격 예상", FAILED: "불합격 예상", UNKNOWN: "결과 미확인", LOOKUP: "결과 조회 안내" };
const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });

export default function GmailInboxPanel({ progress, auto, recheck }: { progress?: Progress; auto?: GmailAuto | null; recheck?: () => void }) {
  const [inbox, setInbox] = useState<GmailInbox | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const panel = useRef<HTMLDetailsElement>(null);
  const version = useRef(0);

  useEffect(() => {
    if (!auto?.enabled || !panel.current?.open || document.hidden || active.current) return;
    const current = ++version.current;
    void gmailInbox().then(next => {
      if (current !== version.current) return;
      setInbox(next);
      setError(false);
    }).catch(reason => {
      if (current !== version.current) return;
      setInbox(null);
      setError(true);
      if (reason instanceof GmailInboxConflict) recheck?.();
    });
    return () => { version.current++; };
  }, [auto, recheck]);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState("");
  const [target, setTarget] = useState("");

  async function update(...args: Parameters<typeof gmailInbox>) {
    if (active.current) return;
    active.current = true;
    version.current++;
    setBusy(true);
    setError(false);
    setEditing("");
    setNotice("");
    if (!args.length) setInbox(null);
    try {
      const next = await gmailInbox(...args);
      setInbox(next);
      if (args[0] === "link") setNotice("메일을 이 지원에 연결했습니다. 전형 결과는 바뀌지 않았습니다.");
      if (args[0] === "ignore") setNotice("메일을 검토 목록에서 제외했습니다. Gmail 원본은 그대로입니다.");
      if (args[0] === "sync" && !next.failed) setNotice(next.hasMore ? "확인할 메일이 더 있습니다." : "메일 확인을 마쳤습니다.");
    } catch (reason) {
      if (reason instanceof GmailInboxConflict) recheck?.();
      setInbox(null);
      setError(true);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const visible = inbox?.messages.filter(m => !m.ignored && (!progress || !m.applicationId || m.applicationId === progress.applicationId)) ?? [];
  const disabled = busy || !!progress?.disabled;
  return <details ref={panel} className={styles.panel} id="gmail-inbox"
    onToggle={event => { if (event.currentTarget.open) void update(); }}>
    <summary>{progress ? "Gmail에서 확인한 메일 연결" : "채용 메일 검토"}</summary>
    {progress ? <p>이 지원에 해당하는 메일을 골라 연결하세요. 새 메일은 <Link href="/gmail" onClick={progress.guardNavigation}>Gmail 설정</Link>에서 확인할 수 있습니다.</p>
      : <p>처음에는 최근 30일, 이후에는 마지막 확인 이후의 채용 관련 메일을 5건씩 읽습니다. 제목과 미리보기 문구로 결과를 추정하고, 제목·판별 결과·연결 내역은 무시한 메일을 포함해 최대 100건까지 서버 메모리에 보관합니다.</p>}
    <p className="note">연결이 만료되거나 해제되면 메일 목록이 사라집니다. 저장한 전형 기록은 유지됩니다.</p>
    <div role="status">{busy ? "메일 목록을 확인하고 있습니다." : notice}</div>
    {error && <p role="alert">메일 목록을 불러올 수 없습니다. Gmail 연결 상태를 확인한 뒤 목록을 새로고침하세요.</p>}
    {inbox?.failed && <p role="alert">메일 확인에 실패했습니다. 기존 목록과 마지막 성공 시각은 유지됩니다.</p>}
    {inbox && <p className="note">마지막 확인 성공 · {inbox.lastSuccessAt
      ? <time dateTime={inbox.lastSuccessAt}>{time.format(new Date(inbox.lastSuccessAt))} (한국 시간)</time>
      : "기록 없음"}</p>}
    <div className={styles.actions}>
      {!progress && inbox && <button type="button" className={styles.primary} disabled={busy || auto?.running} onClick={() => void update("sync")}>
        {inbox.failed ? "다시 시도" : inbox.hasMore ? "다음 페이지 확인" : "채용 메일 확인"}
      </button>}
      <button type="button" disabled={busy} onClick={() => void update()}>목록 새로고침</button>
    </div>
    {!progress && inbox && <p><Link href="/applications">지원 목록</Link>에서 지원 완료 건을 열고 전형·결과 관리에서 메일을 연결하세요.</p>}
    {inbox && <div aria-busy={busy}>
      <h3>검토 목록 · {visible.length}건</h3>
      {!visible.length && <p>표시할 메일이 없습니다.</p>}
      <ul className={styles.list}>
        {visible.map(({id, result, applicationId, subject}) => <li key={id} data-gmail-id={id}>
          <div className={styles.meta}>
            <strong>{labels[result]}</strong>
            <span>{applicationId ? "연결됨" : "미연결"}</span>
          </div>
          <h4><bdi>{subject || "(제목 없음)"}</bdi></h4>
          {applicationId && !progress && <Link href={`/applications/${applicationId}/progress`}>연결된 전형·결과 관리</Link>}
          {!applicationId && <div className={styles.actions}>
            {progress && <button type="button" disabled={disabled} className={styles.primary}
              onClick={() => void update("link", id, progress.applicationId)}>이 지원에 연결</button>}
            <button type="button" disabled={disabled} onClick={() => void update("ignore", id)}>무시</button>
          </div>}
          {applicationId && progress && result === "LOOKUP" && progress.planningLink}
          {applicationId && progress && (result === "PASSED" || result === "FAILED") && <div className={styles.actions}>
            {editing === id ? <>
              <p>원문과 대조한 뒤 전형을 선택하세요. 전형을 저장할 때만 결과가 반영됩니다.</p>
              <label htmlFor="gmail-target">입력할 전형</label>
              <select id="gmail-target" value={target} onChange={e => setTarget(e.target.value)} disabled={disabled}>
                <option value="">전형 선택</option>
                {progress.stages.map(stage => <option key={stage.id} value={stage.id}>{stage.position}번 · {stage.title}</option>)}
                <option value="new">새 전형 등록란</option>
              </select>
              <button type="button" className={styles.primary}
                disabled={disabled || !(target === "new" || progress.stages.some(s => s.id === target))}
                onClick={() => {
                  if (progress.onApply(target, result)) {
                    setEditing("");
                    setNotice("결과를 입력했습니다. 해당 전형에서 저장해 주세요.");
                  }
                }}>선택한 전형에 입력</button>
              <button type="button" onClick={() => setEditing("")}>입력 취소</button>
            </> : <button type="button" disabled={disabled} onClick={() => {
              setTarget(""); setEditing(id); setNotice("");
            }}>결과 입력</button>}
          </div>}
        </li>)}
      </ul>
    </div>}
  </details>;
}
