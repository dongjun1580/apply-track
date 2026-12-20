"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import DeadlineLabel from "./deadline-label";
import SubmissionForm from "./submission-form";
import SubmittedDocuments from "./submitted-documents";

function snapshotText(value: string | null): string {
  return value && value.trim() ? value : "확인할 수 없습니다.";
}

export default function ApplicationView({ id }: { id: string }) {
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [reload, setReload] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);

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
    setDetail(null);
    setMessage("불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(`/api/applications/${id}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인 후 지원 목록을 확인할 수 있습니다." : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "지원 정보를 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (!isApplication(data) || data.id !== id) throw new Error("지원 응답을 확인하지 못했습니다.");
        setDetail(data);
        setMessage("");
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "조회하지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [id, reload]);

  return <>
    <p role="status">{message}</p>
    {detail && <article className="status-card">
      <h2>{detail.postingTitle}</h2>
      <p>{detail.companyName} · {detail.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {detail.submittedOn && <p>지원일: {detail.submittedOn}</p>}
      <DeadlineLabel deadline={detail.deadline} nowMs={nowMs} />
      <p>{detail.sourceUrl}</p>
      <h3>상세 업무</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.jobDescription || "미입력"}</p>
      <h3>자격 요건</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.qualifications || "미입력"}</p>
      <h3>메모</h3><p style={{ whiteSpace: "pre-wrap" }}>{detail.memo || "미입력"}</p>
      {detail.submissionStatus === "PREPARING" && <SubmissionForm applicationId={detail.id} revision={detail.revision}
        onSubmitted={next => { setDetail(next); setMessage("지원 완료로 기록했습니다."); }}
        onReload={() => setReload(value => value + 1)} />}
      {detail.submissionStatus === "SUBMITTED" && <>
        <h3>기록된 지원일</h3>
        <p>{detail.submittedOn}</p>
        <h3>제출 당시 공고</h3>
        {detail.submittedPosting ? <>
          <p>{detail.submittedPosting.companyName} · {detail.submittedPosting.postingTitle}</p>
          <p>{snapshotText(detail.submittedPosting.sourceUrl)}</p>
          <h4>상세 업무</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(detail.submittedPosting.jobDescription)}</p>
          <h4>자격 요건</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(detail.submittedPosting.qualifications)}</p>
        </> : <p>제출 당시 공고 정보를 확인할 수 없습니다.</p>}
      </>}
      <p className="nav-links">
        <Link href={`/applications/${detail.id}/preparation`}>지원 준비</Link>
        <Link href={`/applications/${detail.id}/preparation/sources`}>기본 문서 선택</Link>
        <Link href={`/applications/${detail.id}/letters`}>자기소개서 초안</Link>
      </p>
      <SubmittedDocuments applicationId={detail.id} submissionStatus={detail.submissionStatus} />
    </article>}
  </>;
}
