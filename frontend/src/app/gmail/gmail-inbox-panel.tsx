import Link from "next/link";
import type { GmailAuto } from "@/lib/gmail-auto";
import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react";
import { gmailEmpty, visibleGmailMessages } from "@/lib/gmail-empty";
import { gmailInbox, searchCompany, GmailInboxConflict, type GmailInbox } from "@/lib/gmail-inbox";
import type { StageView } from "@/lib/application-progress-response";
import styles from "./gmail-inbox.module.css";

type Progress = {
  applicationId: string;
  companyName: string;
  postingTitle: string;
  stages: StageView[];
  disabled: boolean;
  onApply: (id: string, result: "PASSED" | "FAILED") => boolean;
  planningLink: ReactNode;
  guardNavigation: MouseEventHandler<HTMLAnchorElement>;
};

function ConnectionTarget({
  companyName, postingTitle, id, compact,
}: {
  companyName: string;
  postingTitle: string;
  id?: string;
  compact?: boolean;
}) {
  if (compact) {
    return <span id={id} className={styles.linkTargetBeside} data-link-target="">
      <span className={styles.linkTargetKicker}>연결 대상</span>
      <span className={styles.linkTargetPair}><span>회사명</span> <bdi>{companyName}</bdi></span>
      <span className={styles.linkTargetPair}><span>공고 제목</span> <bdi>{postingTitle}</bdi></span>
    </span>;
  }
  return <section className={styles.linkTarget} aria-labelledby="gmail-connection-target">
    <h3 id="gmail-connection-target">연결 대상</h3>
    <dl>
      <div>
        <dt>회사명</dt>
        <dd><bdi>{companyName}</bdi></dd>
      </div>
      <div>
        <dt>공고 제목</dt>
        <dd><bdi>{postingTitle}</bdi></dd>
      </div>
    </dl>
  </section>;
}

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
  const [unlinking, setUnlinking] = useState("");
  const [target, setTarget] = useState("");

  const [company, setCompany] = useState<{ ids: string[]; more: boolean } | null>(null);
  const [companyError, setCompanyError] = useState("");

  async function update(...args: Parameters<typeof gmailInbox> | ["company", string]) {
    if (active.current) return;
    active.current = true;
    version.current++;
    setBusy(true);
    setError(false);
    setEditing("");
    setUnlinking("");
    setNotice("");
    setCompanyError("");
    setCompany(null);
    if (!args.length) setInbox(null);
    try {
      if (args[0] === "company") {
        const { inbox, ids, more } = await searchCompany(args[1]);
        setInbox(inbox);
        setCompany({ ids, more });
        return;
      }
      const next = await gmailInbox(...args);
      setInbox(next);
      if (args[0] === "link") setNotice("메일을 이 지원에 연결했습니다. 전형 결과는 바뀌지 않았습니다.");
      if (args[0] === "unlink") setNotice("메일 연결을 해제했습니다. 다른 지원의 전형·결과 관리에서 다시 연결할 수 있습니다.");
      if (args[0] === "ignore") setNotice("메일을 검토 목록에서 제외했습니다. Gmail 원본은 그대로입니다.");
      if (args[0] === "sync" && !next.failed) setNotice(next.hasMore ? "확인할 메일이 더 있습니다." : "메일 확인을 마쳤습니다.");
    } catch (reason) {
      if (args[0] === "company" && !(reason instanceof GmailInboxConflict)) {
        setCompanyError(reason instanceof Error && reason.message ? reason.message : "회사명 검색에 실패했습니다.");
        return;
      }
      if (reason instanceof GmailInboxConflict) recheck?.();
      setInbox(null);
      setError(true);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  const visible = inbox ? visibleGmailMessages(inbox, progress?.applicationId) : [];
  const matches = new Set(company?.ids);
  const matchCount = visible.filter(message => matches.has(message.id)).length;
  if (matchCount) visible.sort((a, b) => Number(matches.has(b.id)) - Number(matches.has(a.id)));
  const empty = inbox && !busy && !company && !companyError ? gmailEmpty(inbox, progress?.applicationId, auto?.running) : null;
  const guidance = {
    ready: ["아직 메일을 확인하지 않았습니다", progress ? "Gmail 설정에서 채용 메일을 먼저 확인하세요." : "‘채용 메일 확인’을 누르면 최근 30일의 메일을 검색합니다."],
    running: ["채용 메일을 확인하고 있습니다", "자동 확인이 끝나면 목록이 갱신됩니다."],
    more: ["아직 확인할 메일이 남아 있습니다", progress ? "Gmail 설정에서 다음 페이지를 확인하세요." : "‘다음 페이지 확인’을 눌러 검색을 이어 가세요."],
    other: ["이 지원에 연결할 메일이 없습니다", "표시할 수 있는 메일은 모두 다른 지원에 연결되어 있습니다."],
    ignored: ["검토할 메일을 모두 제외했습니다", "Gmail 원본은 그대로 남아 있습니다."],
    empty: ["검색 조건에 맞는 메일이 없습니다", "다른 표현을 쓴 메일은 빠질 수 있습니다. Gmail에서 회사명이나 발신자로도 찾아보세요."],
  };
  const hint = empty && empty !== "visible" && empty !== "failed" ? guidance[empty] : null;
  const disabled = busy || !!progress?.disabled;
  return <details ref={panel} className={styles.panel} id="gmail-inbox"
    onToggle={event => { if (event.currentTarget.open) void update(); }}>
    <summary>{progress ? "Gmail에서 확인한 메일 연결" : "채용 메일 검토"}</summary>
    {progress ? <p>이 지원에 해당하는 메일을 골라 연결하세요. 새 메일은 <Link href="/gmail" onClick={progress.guardNavigation}>Gmail 설정</Link>에서 확인할 수 있습니다.</p>
      : <p>메일 제목과 미리보기 문구로 결과를 추정합니다. 목록 새로고침은 이미 가져온 메일만 다시 표시합니다.</p>}
    {!progress && <p className="note">메일이 빠졌다면 지원 목록에서 지원 완료 건을 열고 전형·결과 관리 → Gmail에서 확인한 메일 연결 → 회사명으로 추가 검색을 선택하세요.</p>}
    <details className={styles.scope}>
      <summary>검색 범위와 보관 기준</summary>
      <p>처음에는 최근 30일, 다음부터는 마지막 확인에 성공한 시점 이후의 메일을 5건씩 확인합니다. 보낸편지함과 임시보관함은 제외합니다.</p>
      <p>다음 검색어 중 하나라도 포함된 메일을 찾습니다.</p>
      <ul className={styles.keywords}>{["채용", "서류전형", "면접", "합격", "불합격", "전형결과", "코딩테스트"].map(word => <li key={word}>{word}</li>)}</ul>
      <p>제목·판별 결과·연결 내역은 무시한 메일을 포함해 최대 100건까지 서버 메모리에 보관합니다. 연결 종료 시 임시 목록은 사라지고 저장한 전형 기록은 유지됩니다.</p>
    </details>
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
    {progress && <ConnectionTarget companyName={progress.companyName} postingTitle={progress.postingTitle} />}
    {progress && inbox && <div className={styles.company}>
      <p id="company-search-guide">버튼을 누르면 저장된 회사명을 Gmail에 보내 최근 30일 메일 중 처음 5건까지 찾습니다. 검색 결과는 다른 지원에서도 볼 수 있는 내 임시 검토 목록에 추가되며 자동으로 연결되지 않습니다.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} disabled={disabled} aria-describedby="company-search-guide"
          onClick={() => void update("company", progress.applicationId)}>회사명으로 추가 검색</button>
      </div>
      <div role="status" data-company-status="">
        {company && <p>{matchCount ? `회사명 검색 결과 · ${matchCount}건` : company.ids.length
          ? "이 지원에 표시할 회사명 검색 결과가 없습니다." : "회사명 검색 결과가 없습니다."}
          {company.more && " 추가 결과는 Gmail에서 확인하세요."}</p>}
      </div>
      {companyError && <p role="alert">{companyError}</p>}
    </div>}
    {!progress && visible.some(m => !m.applicationId) && <p><Link href="/applications">지원 목록</Link>에서 지원 완료 건을 열고 전형·결과 관리에서 메일을 연결하세요.</p>}
    {inbox && <div aria-busy={busy}>
      {visible.length > 0 && <h3>검토 목록 · {visible.length}건</h3>}
      {hint && <div className={styles.empty} role="status" data-empty={empty}>
        <h3>{hint[0]}</h3>
        <p>{hint[1]}</p>
        {empty === "empty" && <strong>메일이 없어도 저장된 전형 결과는 바뀌지 않습니다.</strong>}
      </div>}
      <ul className={styles.list}>
        {visible.map(({id, result, applicationId, subject}) => <li key={id} data-gmail-id={id} data-company-match={matches.has(id) || undefined}>
          <div className={styles.meta}>
            {matches.has(id) && <strong>회사명 일치</strong>}
            <strong>{labels[result]}</strong>
            <span>{applicationId ? "연결됨" : "미연결"}</span>
          </div>
          <h4><bdi>{subject || "(제목 없음)"}</bdi></h4>
          {applicationId && !progress && <Link href={`/applications/${applicationId}/progress`}>연결된 전형·결과 관리</Link>}
          {!applicationId && <div className={styles.actions}>
            {progress && <div className={styles.linkRow}>
              <button type="button" disabled={disabled} className={styles.primary}
                aria-describedby={`gmail-link-target-${id}`}
                onClick={() => void update("link", id, progress.applicationId)}>이 지원에 연결</button>
              <ConnectionTarget compact id={`gmail-link-target-${id}`}
                companyName={progress.companyName} postingTitle={progress.postingTitle} />
            </div>}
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
              setTarget(""); setEditing(id); setUnlinking(""); setNotice("");
            }}>결과 입력</button>}
          </div>}
          {progress && applicationId === progress.applicationId && <div className={styles.actions}>
            {unlinking === id ? <>
              <p>연결 대상은 회사명 <bdi>{progress.companyName}</bdi>, 공고 제목 <bdi>{progress.postingTitle}</bdi>입니다. 연결을 해제해도 저장한 전형 결과와 입력한 초안은 그대로 남습니다. 해제한 메일은 다른 지원에 다시 연결할 수 있습니다.</p>
              <button type="button" className={styles.primary} disabled={disabled}
                onClick={() => void update("unlink", id, progress.applicationId)}>해제 확인</button>
              <button type="button" disabled={disabled} onClick={() => setUnlinking("")}>취소</button>
            </> : <button type="button" disabled={disabled} onClick={() => {
              setEditing(""); setUnlinking(id); setNotice("");
            }}>메일 연결 해제</button>}
          </div>}
        </li>)}
      </ul>
    </div>}
  </details>;
}
