"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { deadlineDate, isApplication, isApplicationPage, type ApplicationSummary } from "@/lib/application-response";

export default function ApplicationView({ id }: { id?: string }) {
  const [items, setItems] = useState<ApplicationSummary[]>([]);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

  useEffect(() => {
    const controller = new AbortController();
    setItems([]); setMessage("불러오는 중입니다."); setTotalPages(0);
    async function load() {
      try {
        const path = id ? `/api/applications/${id}` : `/api/applications?page=${page}&size=20`;
        const response = await fetch(path, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(response.status === 401 ? "로그인 후 지원 목록을 확인할 수 있습니다." : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "지원 정보를 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (controller.signal.aborted) return;
        let rows: ApplicationSummary[];
        let pages: number;
        if (id) {
          if (!isApplication(data)) throw new Error("지원 응답을 확인하지 못했습니다.");
          rows = [data]; pages = 1;
        } else {
          if (!isApplicationPage(data)) throw new Error("지원 응답을 확인하지 못했습니다.");
          rows = data.items; pages = data.totalPages;
        }
        setItems(rows); setTotalPages(pages); setMessage(rows.length ? "" : "저장한 지원이 없습니다.");
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "조회하지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [id, page]);

  return <>
    <p role="status">{message}</p>
    {items.map(item => {
      const todayDeadline = deadlineDate(item.deadline) === today;
      const deadline = item.deadline.date ?? item.deadline.closesAt ?? (item.deadline.kind === "OPEN" ? "상시 채용" : "미확인");
      return <article key={item.id} className="status-card">
        <h2>{id ? item.postingTitle : <Link href={`/applications/${item.id}`}>{item.postingTitle}</Link>}</h2>
        <p>{item.companyName} · {item.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
        <p style={todayDeadline ? { color: "#b42318", fontWeight: 700 } : undefined}>마감: {deadline}{todayDeadline ? " · 오늘 마감" : ""}</p>
        {id && isApplication(item) && <><p>{item.sourceUrl}</p><h3>상세 업무</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.jobDescription || "미입력"}</p><h3>자격 요건</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.qualifications || "미입력"}</p><h3>메모</h3><p style={{ whiteSpace: "pre-wrap" }}>{item.memo || "미입력"}</p></>}
      </article>;
    })}
    {!id && <nav aria-label="페이지"><button disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span> {page + 1} 페이지 </span><button disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>다음</button></nav>}
  </>;
}
