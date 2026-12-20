"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isApplication, isTrashedApplicationPage, type TrashedApplicationSummary } from "@/lib/application-response";
import { trashHref, withTrashPage, type ApplicationTrashQuery } from "@/lib/application-trash-query";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";

function restoreMessage(status: number, data: unknown): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 목록과 기준 버전은 유지됩니다.";
  if (status === 404) return "지원 정보를 찾지 못했습니다. 목록과 기준 버전은 유지됩니다.";
  if (status === 409) return "다른 변경이 있어 복구하지 못했습니다. 목록과 기준 버전은 유지됩니다. 휴지통을 다시 확인해 주세요.";
  if (status === 400) return "복구 요청을 확인해 주세요. 목록과 기준 버전은 유지됩니다.";
  return typeof problem?.detail === "string" ? problem.detail : "복구하지 못했습니다. 목록과 기준 버전은 유지됩니다.";
}

export default function TrashList({ query }: { query: ApplicationTrashQuery }) {
  const [items, setItems] = useState<TrashedApplicationSummary[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreConflict, setRestoreConflict] = useState(false);
  const [restoreMessageText, setRestoreMessageText] = useState("");
  const generation = useRef(0);
  const restoreGeneration = useRef(0);
  const restoreController = useRef<AbortController | null>(null);
  const loadedKey = useRef("");
  const queryKey = `${query.page}|${query.size}`;

  useEffect(() => {
    const controller = new AbortController();
    const current = ++generation.current;
    const queryChanged = loadedKey.current !== queryKey;
    loadedKey.current = queryKey;
    if (queryChanged) {
      setItems([]);
      setTotalPages(0);
      setFailed(false);
      setBusyId(null);
      setRestoreFailed(false);
      setRestoreConflict(false);
      setRestoreMessageText("");
      setMessage("불러오는 중입니다.");
    }
    async function load() {
      try {
        const response = await fetch(`/api/applications/trash?page=${query.page}&size=${query.size}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 휴지통을 확인할 수 있습니다."
            : "휴지통을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (controller.signal.aborted || current !== generation.current) return;
        if (!isTrashedApplicationPage(data) || data.page !== query.page || data.size !== query.size) {
          throw new Error("휴지통 응답을 확인하지 못했습니다.");
        }
        setItems(data.items);
        setTotalPages(data.totalPages);
        setFailed(false);
        setRestoreConflict(false);
        setMessage(data.items.length ? "" : "휴지통에 있는 지원이 없습니다.");
      } catch (error) {
        if (controller.signal.aborted || current !== generation.current) return;
        setItems([]);
        setTotalPages(0);
        setFailed(true);
        setMessage(error instanceof Error ? error.message : "조회하지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [query, queryKey, reload]);

  useEffect(() => () => {
    restoreGeneration.current += 1;
    restoreController.current?.abort();
  }, [queryKey]);

  useEffect(() => () => {
    restoreGeneration.current += 1;
    restoreController.current?.abort();
  }, []);

  async function restore(item: TrashedApplicationSummary) {
    if (busyId) return;
    const current = ++restoreGeneration.current;
    restoreController.current?.abort();
    const abort = new AbortController();
    restoreController.current = abort;
    setBusyId(item.id);
    setRestoreFailed(false);
    setRestoreConflict(false);
    setRestoreMessageText("지원을 복구하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${item.id}/restore`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify({ revision: item.revision }),
      });
      const data = await readJson(response);
      if (current !== restoreGeneration.current) return;
      if (response.status === 409) setRestoreConflict(true);
      if (response.status !== 200 || !isApplication(data) || data.id !== item.id) {
        throw new Error(response.ok
          ? "복구 응답을 확인하지 못했습니다. 목록과 기준 버전은 유지되며 같은 내용으로 다시 시도해 주세요."
          : restoreMessage(response.status, data));
      }
      setRestoreMessageText("지원을 복구했습니다.");
      setReload(value => value + 1);
    } catch (error) {
      if (current !== restoreGeneration.current || abort.signal.aborted) return;
      setRestoreFailed(true);
      setRestoreMessageText(koreanError(error, "연결하지 못했습니다. 목록과 기준 버전은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === restoreGeneration.current) setBusyId(null);
    }
  }

  return <>
    <p role="status">{message}</p>
    {failed && <p className="nav-links">
      <button type="button" onClick={() => setReload(value => value + 1)}>다시 시도</button>
      <Link href="/applications/trash">조건 초기화</Link>
    </p>}
    {items.map(item => <article key={item.id} className="status-card">
      <h2>{item.postingTitle}</h2>
      <p>{item.companyName} · {item.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {item.submittedOn && <p>지원일: {item.submittedOn}</p>}
      <p>휴지통 이동: {item.trashedAt}</p>
      <button type="button" disabled={busyId !== null} onClick={() => restore(item)}>
        {busyId === item.id ? "복구 중" : "복구"}
      </button>
    </article>)}
    <p role={restoreFailed ? "alert" : "status"} aria-live="polite">{restoreMessageText}</p>
    {restoreConflict && <p className="nav-links">
      <button type="button" disabled={busyId !== null} onClick={() => setReload(value => value + 1)}>휴지통 다시 확인</button>
    </p>}
    {!failed && <nav aria-label="페이지" className="nav-links">
      {query.page > 0
        ? <Link href={trashHref(withTrashPage(query, query.page - 1))}>이전</Link>
        : <span>이전</span>}
      <span>{query.page + 1} 페이지</span>
      {query.page + 1 < totalPages
        ? <Link href={trashHref(withTrashPage(query, query.page + 1))}>다음</Link>
        : <span>다음</span>}
    </nav>}
  </>;
}

export function InvalidTrashList() {
  return <>
    <p role="alert">주소의 조회 조건을 확인할 수 없습니다.</p>
    <p><Link href="/applications/trash">기본 휴지통으로 돌아가기</Link></p>
  </>;
}
