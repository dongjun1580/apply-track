"use client";

import Link from "@/app/applications/application-link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import DeadlineLabel from "./deadline-label";
import SubmissionForm from "./submission-form";
import SubmittedDocuments from "./submitted-documents";

function snapshotText(value: string | null): string {
  return value && value.trim() ? value : "확인할 수 없습니다.";
}

function trashMessage(status: number, data: unknown): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 기준 버전은 유지됩니다.";
  if (status === 404) return "지원 정보를 찾지 못했습니다. 기준 버전은 유지됩니다.";
  if (status === 409) return "다른 변경이 있어 휴지통으로 옮기지 못했습니다. 기준 버전은 유지됩니다. 최신 상세를 다시 확인해 주세요.";
  if (status === 400) return "휴지통 이동 요청을 확인해 주세요. 기준 버전은 유지됩니다.";
  return typeof problem?.detail === "string" ? problem.detail : "휴지통으로 옮기지 못했습니다. 기준 버전은 유지됩니다.";
}

export default function ApplicationView({ id, listHref }: { id: string; listHref: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [reload, setReload] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [trashing, setTrashing] = useState(false);
  const [trashFailed, setTrashFailed] = useState(false);
  const [trashConflict, setTrashConflict] = useState(false);
  const [trashStatus, setTrashStatus] = useState("");
  const trashRevision = useRef<number | null>(null);
  const trashGeneration = useRef(0);
  const trashController = useRef<AbortController | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const refresh = () => setNowMs(Date.now());
    const timer = window.setInterval(refresh, 60000);
    const onFocus = () => refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    trashGeneration.current += 1;
    trashController.current?.abort();
    trashRevision.current = null;
    setDetail(null);
    setMessage("불러오는 중입니다.");
    setTrashing(false);
    setTrashFailed(false);
    setTrashConflict(false);
    setTrashStatus("");
    async function load() {
      try {
        const response = await fetch(`/api/applications/${id}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인 후 지원 목록을 확인할 수 있습니다." : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "지원 정보를 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (!isApplication(data) || data.id !== id) throw new Error("지원 응답을 확인하지 못했습니다.");
        trashRevision.current = data.revision;
        setDetail(data);
        setMessage("");
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "조회하지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [id, reload]);

  useEffect(() => () => {
    trashGeneration.current += 1;
    trashController.current?.abort();
  }, [id]);

  async function moveToTrash() {
    if (!detail || trashing) return;
    if (!window.confirm("이 지원을 휴지통으로 옮길까요? 목록과 상세에서 숨겨지며 휴지통에서 복구할 수 있습니다.")) return;
    const revision = trashRevision.current ?? detail.revision;
    const current = ++trashGeneration.current;
    trashController.current?.abort();
    const abort = new AbortController();
    trashController.current = abort;
    setTrashing(true);
    setTrashFailed(false);
    setTrashConflict(false);
    setTrashStatus("휴지통으로 옮기는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${detail.id}?revision=${revision}`, {
        method: "DELETE",
        signal: abort.signal,
        headers: { [csrf.headerName]: csrf.token },
      });
      if (current !== trashGeneration.current) return;
      if (response.status === 204) {
        setTrashStatus("휴지통으로 옮겼습니다.");
        router.replace(listHref);
        return;
      }
      const data = await readJson(response);
      if (response.status === 409) setTrashConflict(true);
      throw new Error(trashMessage(response.status, data));
    } catch (error) {
      if (current !== trashGeneration.current || abort.signal.aborted) return;
      setTrashFailed(true);
      setTrashStatus(koreanError(error, "연결하지 못했습니다. 기준 버전은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === trashGeneration.current) setTrashing(false);
    }
  }

  return <>
    <p role="status">{message}</p>
    {detail && <article className="status-card">
      <h2>{detail.postingTitle}</h2>
      <p>{detail.companyName} · {detail.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {detail.submissionStatus === "SUBMITTED" && <section id="interview-review" aria-labelledby="interview-heading">
        <header>
          <h2 id="interview-heading">면접 준비</h2>
          <span>기록된 지원일 · {detail.submittedOn}</span>
        </header>
        <SubmittedDocuments applicationId={detail.id} submissionStatus={detail.submissionStatus} />
        <div className="interview-posting">
          <h3>제출 당시 공고</h3>
          {detail.submittedPosting ? <>
            <p>{detail.submittedPosting.companyName} · {detail.submittedPosting.postingTitle}</p>
            <p>{snapshotText(detail.submittedPosting.sourceUrl)}</p>
            <h4>상세 업무</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(detail.submittedPosting.jobDescription)}</p>
            <h4>자격 요건</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(detail.submittedPosting.qualifications)}</p>
          </> : <p>제출 당시 공고 정보를 확인할 수 없습니다.</p>}
        </div>
        <p className="nav-links">
          <Link href={`/applications/${detail.id}/planning`}>면접 일정·할 일</Link>
          <Link href={`/applications/${detail.id}/progress`}>전형 기록 보기</Link>
        </p>
      </section>}
      {detail.submissionStatus === "SUBMITTED" && <h3>현재 공고</h3>}
      <DeadlineLabel deadline={detail.deadline} nowMs={nowMs} />
      <p>{detail.sourceUrl}</p>
      <h3>상세 업무</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.jobDescription || "미입력"}</p>
      <h3>자격 요건</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.qualifications || "미입력"}</p>
      <h3>메모</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.memo || "미입력"}</p>
      {detail.submissionStatus === "PREPARING" && <SubmissionForm applicationId={detail.id} revision={detail.revision}
        onSubmitted={next => { trashRevision.current = next.revision; setDetail(next); setMessage("지원 완료로 기록했습니다."); }}
        onReload={() => setReload(value => value + 1)} />}
      <p className="nav-links">
        <Link href={`/applications/${detail.id}/edit`}>지원 내용 수정</Link>
        <Link href={`/applications/${detail.id}/preparation`}>지원 준비</Link>
        <Link href={`/applications/${detail.id}/preparation/capture-history`}>캡처 판독 이력</Link>
      <Link href={`/applications/${detail.id}/preparation/sources`}>기본 문서 선택</Link>
        <Link href={`/applications/${detail.id}/letters`}>자기소개서 초안</Link>
        <Link href={`/applications/${detail.id}/progress`}>전형·결과 관리</Link>
        <Link href={`/applications/${detail.id}/planning`}>일정·할 일</Link>
      </p>
      <p>
        <button type="button" disabled={trashing} onClick={moveToTrash}>{trashing ? "이동 중" : "휴지통으로 이동"}</button>
      </p>
      <p role={trashFailed ? "alert" : "status"} aria-live="polite">{trashStatus}</p>
      {trashConflict && <button type="button" disabled={trashing} onClick={() => setReload(value => value + 1)}>최신 상세 다시 확인</button>}
      {detail.submissionStatus === "PREPARING" && <SubmittedDocuments applicationId={detail.id} submissionStatus={detail.submissionStatus} />}
    </article>}
  </>;
}
