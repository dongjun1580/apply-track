"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { readCsrf, readJson } from "@/lib/browser-api";
import { parseGmailStatus, parseGmailUrl } from "@/lib/gmail-response";
import GmailMailbox from "./gmail-mailbox";
import styles from "./gmail.module.css";

type Action = "status" | "connect" | "disconnect";
const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "medium",
});
const minute = 60_000;
type Outcome = "cancelled" | "failed" | null;

export default function GmailSettings({ outcome }: { outcome: Outcome }) {
  const [status, setStatus] = useState<ReturnType<typeof parseGmailStatus>>(null);
  const [busy, setBusy] = useState<Action | "verify" | null>("status");
  const [error, setError] = useState<"login" | "request" | null>(null);
  const [notice, setNotice] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [reconnect, setReconnect] = useState(false);
  const hadGrant = useRef(false);
  const checkedDeadline = useRef<number | null>(null);
  const active = useRef<AbortController | null>(null);

  const run = useCallback(async (action: Action, initial: Outcome = null, quiet = false) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setError(null);
    setNotice("");
    setBusy(quiet ? "verify" : action);
    let leaving = false;
    try {
      const csrf = action === "status" ? null : await readCsrf(signal);
      const response = await fetch(`/api/gmail/${action}`, {
        method: csrf ? "POST" : "GET",
        headers: csrf ? { [csrf.headerName]: csrf.token } : {},
        cache: "no-store", signal, redirect: "error",
      });
      if (signal.aborted) return;
      if (response.status === 401) {
        setStatus(null);
        setError("login");
        return;
      }
      if (!response.ok) throw new Error();
      const body = await readJson(response);
      if (signal.aborted) return;
      if (action === "connect") {
        const url = parseGmailUrl(body);
        if (!url) throw new Error();
        window.location.assign(url);
        leaving = true;
        return;
      }
      const next = parseGmailStatus(body);
      if (!next || (action === "disconnect" && next.connected)) throw new Error();
      if (next.connected || action === "disconnect") hadGrant.current = next.connected;
      if (!next.connected) checkedDeadline.current = null;
      setReconnect(hadGrant.current && !next.connected && next.enabled);
      setRemaining(next.expiresAt ? Date.parse(next.expiresAt) - Date.now() : 0);
      setStatus(next);
      if (action === "disconnect") setNotice("연결을 해제했습니다.");
      else if (next.enabled && !next.connected) {
        if (initial === "cancelled") setNotice("연결을 취소했습니다. 원할 때 다시 시도할 수 있습니다.");
        if (initial === "failed") setNotice("연결하지 못했습니다. Google에서 권한을 다시 확인해 주세요.");
      }
    } catch {
      if (!signal.aborted) {
        setStatus(null);
        setError("request");
      }
    } finally {
      if (!signal.aborted && !leaving) {
        active.current = null;
        setBusy(null);
      }
    }
  }, []);

  useEffect(() => {
    function clear() {
      active.current?.abort();
      active.current = null;
    }
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      clear();
      void run("status");
    }
    void run("status", outcome);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      clear();
    };
  }, [run, outcome]);

  const recheck = useCallback(() => { void run("status", null, true); }, [run]);

  useEffect(() => {
    if (!status?.expiresAt || busy) return;
    const deadline = Date.parse(status.expiresAt);
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      const left = deadline - Date.now();
      if (left <= 0) {
        checkedDeadline.current = deadline;
        void run("status");
        return;
      }
      setRemaining(left);
      timer = window.setTimeout(tick, left % minute || minute);
    }
    // If the device clock is ahead, never loop on a still-valid server response.
    const left = deadline - Date.now();
    const overdueDelay = checkedDeadline.current === deadline ? minute : 0;
    timer = window.setTimeout(tick, left > 0 ? left % minute || minute : overdueDelay);
    function resume() {
      if (!document.hidden) tick();
    }
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [status, busy, run]);

  return <section className={`status-card ${styles.card}`} aria-labelledby="gmail-status">
    <div className={styles.row}>
      <h2 id="gmail-status">연결 상태</h2>
      {status && <strong className={status.connected ? styles.connected : styles.badge}>
        {status.connected ? "연결됨" : status.enabled ? "연결 안 됨" : "설정 필요"}
      </strong>}
    </div>
    <div role="status">
      {busy === "status" && <p>연결 상태를 확인하고 있습니다.</p>}
      {busy === "connect" && <p>Google 동의 화면으로 이동합니다.</p>}
      {busy === "disconnect" && <p>연결을 해제하고 있습니다.</p>}
      {notice && <p>{notice}</p>}
    </div>
    {error === "login" && <p role="alert">먼저 Apply Track에 <Link href="/applications/new">로그인</Link>해 주세요.</p>}
    {error === "request" && <p role="alert">요청 결과를 확인할 수 없습니다. 연결 상태를 다시 확인해 주세요.</p>}
    {status && !status.enabled && <p>서버에서 Gmail 연결 기능을 켜고 Google 인증 정보를 설정하면 사용할 수 있습니다.</p>}
    {status?.connected && status.expiresAt && !busy && <div id="gmail-expiry"
      className={remaining <= 10 * minute ? styles.warning : styles.timing}>
      <strong>연결 만료 예정 · {remaining > 0 ? remaining < minute ? "1분 미만 남음" : Math.ceil(remaining / minute) + "분 남음" : "서버 확인 필요"}</strong>
      <div><time dateTime={status.expiresAt}>{koreanTime.format(new Date(status.expiresAt))}</time> (한국 시간)</div>
      {remaining > 0 && remaining <= 10 * minute && <p>곧 연결이 만료됩니다. 만료되면 자동 확인이 멈추고 임시 메일 목록이 사라집니다.</p>}
    </div>}
    {reconnect && status && <div id="gmail-reconnect" role="status" className={styles.warning}>
      <strong>Gmail 연결이 종료되었습니다.</strong>
      <p>임시 메일 목록이 사라지고 자동 확인이 중단되었습니다. 저장한 전형 기록은 유지됩니다.</p>
      <p>계속 사용하려면 아래에서 Gmail을 다시 연결한 뒤 자동 확인을 다시 켜 주세요.</p>
    </div>}
    {status?.connected && <p>연결을 해제하면 Apply Track에서 임시 접근 권한을 지웁니다. Google 계정에 남은 동의는 Google 계정 설정에서 직접 철회할 수 있습니다.</p>}
    <div className={styles.actions}>
      {status?.enabled && !status.connected && <button type="button" className={styles.primary}
        disabled={!!busy} onClick={() => void run("connect")}>{reconnect ? "Gmail 다시 연결" : "Google에서 권한 확인"}</button>}
      {status?.connected && <button type="button" disabled={!!busy}
        onClick={() => void run("disconnect")}>연결 해제</button>}
      {(status || error) && <button type="button" disabled={!!busy}
        onClick={() => void run("status")}>상태 다시 확인</button>}
    </div>
    {status?.connected && (!busy || busy === "verify") && <GmailMailbox recheck={recheck} />}
  </section>;
}
