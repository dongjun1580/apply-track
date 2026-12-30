"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { readCsrf, readJson } from "@/lib/browser-api";
import { parseGmailStatus, parseGmailUrl } from "@/lib/gmail-response";
import GmailMailbox from "./gmail-mailbox";
import styles from "./gmail.module.css";

type Action = "status" | "connect" | "disconnect";
type Outcome = "cancelled" | "failed" | null;

export default function GmailSettings({ outcome }: { outcome: Outcome }) {
  const [status, setStatus] = useState<ReturnType<typeof parseGmailStatus>>(null);
  const [busy, setBusy] = useState<Action | null>("status");
  const [error, setError] = useState<"login" | "request" | null>(null);
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);

  const run = useCallback(async (action: Action, initial: Outcome = null) => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setError(null);
    setNotice("");
    setBusy(action);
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

  const recheck = useCallback(() => { void run("status"); }, [run]);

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
    {status?.connected && <p>연결을 해제하면 Apply Track에서 임시 접근 권한을 지웁니다. Google 계정에 남은 동의는 Google 계정 설정에서 직접 철회할 수 있습니다.</p>}
    <div className={styles.actions}>
      {status?.enabled && !status.connected && <button type="button" className={styles.primary}
        disabled={!!busy} onClick={() => void run("connect")}>Google에서 권한 확인</button>}
      {status?.connected && <button type="button" disabled={!!busy}
        onClick={() => void run("disconnect")}>연결 해제</button>}
      {(status || error) && <button type="button" disabled={!!busy}
        onClick={() => void run("status")}>상태 다시 확인</button>}
    </div>
    {status?.connected && !busy && <GmailMailbox recheck={recheck} />}
  </section>;
}
