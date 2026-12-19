"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Application = {id:string; companyName:string; postingTitle:string; sourceUrl:string|null; jobDescription:string|null;qualifications:string|null;memo:string|null;deadline:{kind:string;date?:string;closesAt?:string};submissionStatus:string};

export default function ApplicationView({id}:{id?:string}) {
  const [items,setItems] = useState<Application[]>([]);
  const [message,setMessage] = useState("불러오는 중입니다.");
  const [page,setPage] = useState(0);
  const [totalPages,setTotalPages] = useState(0);
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date());
  useEffect(()=>{
    const controller = new AbortController();
    fetch(id ? `/api/applications/${id}` : `/api/applications?page=${page}&size=20`,{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        if (!response.ok) throw new Error(response.status === 401 ? "로그인 후 지원 목록을 확인할 수 있습니다." : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "지원 정보를 불러오지 못했습니다.");
        const data = await response.json();
        const rows = id ? [data] : data.items;
        if (!Array.isArray(rows) || rows.some(row=>typeof row.id !== "string" || typeof row.companyName !== "string" || typeof row.postingTitle !== "string")) throw new Error("지원 응답을 확인하지 못했습니다.");
        setItems(rows);setTotalPages(id ? 1 : data.totalPages);setMessage(rows.length ? "" : "저장한 지원이 없습니다.");
      }).catch(error=>{if(!controller.signal.aborted){setItems([]);setMessage(error.message);}});
    return ()=>controller.abort();
  },[id,page]);
  return <><p role="status">{message}</p>{items.map(item=><article key={item.id} className="status-card">
    <h2>{id ? item.postingTitle : <Link href={`/applications/${item.id}`}>{item.postingTitle}</Link>}</h2>
    <p>{item.companyName} · {item.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
    <p style={{color:(item.deadline?.date ?? (item.deadline?.closesAt ? new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date(item.deadline.closesAt)) : undefined)) === today ? "#b42318" : undefined,fontWeight:(item.deadline?.date ?? (item.deadline?.closesAt ? new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date(item.deadline.closesAt)) : undefined)) === today ? 700 : undefined}}>마감: {item.deadline?.date ?? item.deadline?.closesAt ?? (item.deadline?.kind === "OPEN" ? "상시 채용" : "미확인")}{(item.deadline?.date ?? (item.deadline?.closesAt ? new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul"}).format(new Date(item.deadline.closesAt)) : undefined)) === today ? " · 오늘 마감" : ""}</p>
    {id && <><p>{item.sourceUrl}</p><h3>상세 업무</h3><p style={{whiteSpace:"pre-wrap"}}>{item.jobDescription || "미입력"}</p><h3>자격 요건</h3><p style={{whiteSpace:"pre-wrap"}}>{item.qualifications || "미입력"}</p><h3>메모</h3><p>{item.memo || "미입력"}</p></>}
  </article>)}{!id && <nav aria-label="페이지"><button disabled={page===0} onClick={()=>setPage(page-1)}>이전</button><span> {page+1} 페이지 </span><button disabled={page+1>=totalPages} onClick={()=>setPage(page+1)}>다음</button></nav>}</>;
}
