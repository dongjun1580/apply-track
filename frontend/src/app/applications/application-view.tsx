"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deadlineDate, isApplication, isApplicationPage, type ApplicationDetail, type ApplicationSummary } from "@/lib/application-response";
import SubmissionForm from "./submission-form";
import SubmittedDocuments from "./submitted-documents";

function snapshotText(value: string | null): string {
  return value && value.trim() ? value : "확인할 수 없습니다.";
}

export default function ApplicationView({ id }: { id?: string }) {
  const [items, setItems] = useState<ApplicationSummary[]>([]);
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [reload, setReload] = useState(0);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

  useEffect(() => {
    const controller = new AbortController();
    setItems([]); setDetail(null); setMessage("불러오는 중입니다."); setTotalPages(0);
    async function load() {
      try {
        const path = id ? `/api/applications/${id}` : `/api/applications?page=${page}&size=20`;
        const response = await fetch(path, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인 후 지원 목록을 확인할 수 있습니다." : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "지원 정보를 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (id) {
          if (!isApplication(data) || data.id !== id) throw new Error("지원 응답을 확인하지 못했습니다.");
          setDetail(data); setMessage("");
          return;
        }
        if (!isApplicationPage(data)) throw new Error("지원 응답을 확인하지 못했습니다.");
        setItems(data.items); setTotalPages(data.totalPages); setMessage(data.items.length ? "" : "저장한 지원이 없습니다.");
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "조회하지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [id, page, reload]);

  const rows = id ? (detail ? [detail] : []) : items;

  return <>
    <p role="status">{message}</p>
    {rows.map(item => {
      const todayDeadline = deadlineDate(item.deadline) === today;
      const deadline = item.deadline.date ?? item.deadline.closesAt ?? (item.deadline.kind === "OPEN" ? "상시 채용" : "미확인");
      return <article key={item.id} className="status-card">
        <h2>{id ? item.postingTitle : <Link href={`/applications/${item.id}`}>{item.postingTitle}</Link>}</h2>
        <p>{item.companyName} · {item.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
        {item.submittedOn && <p>지원일: {item.submittedOn}</p>}
        <p style={todayDeadline ? { color: "#b42318", fontWeight: 700 } : undefined}>마감: {deadline}{todayDeadline ? " · 오늘 마감" : ""}</p>
        {id && isApplication(item) && <>
          <p>{item.sourceUrl}</p>
          <h3>상세 업무</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.jobDescription || "미입력"}</p>
          <h3>자격 요건</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.qualifications || "미입력"}</p>
          <h3>메모</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.memo || "미입력"}</p>
          {item.submissionStatus === "PREPARING" && <SubmissionForm applicationId={item.id} revision={item.revision}
            onSubmitted={next => { setDetail(next); setMessage("지원 완료로 기록했습니다."); }}
            onReload={() => setReload(value => value + 1)} />}
          {item.submissionStatus === "SUBMITTED" && <>
            <h3>기록된 지원일</h3>
            <p>{item.submittedOn}</p>
            <h3>제출 당시 공고</h3>
            {item.submittedPosting ? <>
              <p>{item.submittedPosting.companyName} · {item.submittedPosting.postingTitle}</p>
              <p>{snapshotText(item.submittedPosting.sourceUrl)}</p>
              <h4>상세 업무</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(item.submittedPosting.jobDescription)}</p>
              <h4>자격 요건</h4><p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(item.submittedPosting.qualifications)}</p>
            </> : <p>제출 당시 공고 정보를 확인할 수 없습니다.</p>}
          </>}
          <p className="nav-links">
            <Link href={`/applications/${item.id}/preparation`}>지원 준비</Link>
            <Link href={`/applications/${item.id}/preparation/sources`}>기본 문서 선택</Link>
            <Link href={`/applications/${item.id}/letters`}>자기소개서 초안</Link>
          </p>
          <SubmittedDocuments applicationId={item.id} submissionStatus={item.submissionStatus} />
        </>}
      </article>;
    })}
    {!id && <nav aria-label="페이지"><button disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span> {page + 1} 페이지 </span><button disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>다음</button></nav>}
  </>;
}
