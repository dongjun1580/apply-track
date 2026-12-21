"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { kstMinuteFromStartsAt } from "@/lib/planning-request";
import { apiUpcomingPath, UPCOMING_DEFAULTS } from "@/lib/planning-query";
import { isUpcomingResult, type UpcomingScheduleView } from "@/lib/planning-response";

function formatKst(startsAt: string): string {
  const minute = kstMinuteFromStartsAt(startsAt);
  return minute ? `${minute.replace("T", " ")} 한국 시간` : startsAt;
}

export default function UpcomingSchedules() {
  const [items, setItems] = useState<UpcomingScheduleView[]>([]);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [message, setMessage] = useState("다가오는 일정을 불러오는 중입니다.");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const current = ++generation.current;
    setFailed(false);
    setMessage("다가오는 일정을 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(apiUpcomingPath(UPCOMING_DEFAULTS), {
          signal: controller.signal,
          cache: "no-store",
        });
        if (controller.signal.aborted || current !== generation.current) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 다가오는 일정을 확인할 수 있습니다."
            : "다가오는 일정을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (controller.signal.aborted || current !== generation.current) return;
        if (!isUpcomingResult(data, UPCOMING_DEFAULTS.size)) {
          throw new Error("다가오는 일정 응답을 확인하지 못했습니다.");
        }
        setItems(data.items);
        setAsOf(data.asOf);
        setFailed(false);
        setMessage(data.items.length ? "" : "다가오는 일정이 없습니다.");
      } catch (error) {
        if (controller.signal.aborted || current !== generation.current) return;
        setItems([]);
        setAsOf(null);
        setFailed(true);
        setMessage(error instanceof Error ? error.message : "다가오는 일정을 불러오지 못했습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  return <section className="status-card" aria-label="다가오는 일정">
    <h2>다가오는 일정</h2>
    <p className="note">예정된 면접·시험 일정을 가까운 순으로 보여줍니다.</p>
    <p role="status">{message}</p>
    {asOf && !failed && kstMinuteFromStartsAt(asOf) && <p className="note">기준 시각 {formatKst(asOf)}</p>}
    {failed && <p className="nav-links">
      <button type="button" onClick={() => setReload(value => value + 1)}>다가오는 일정 다시 시도</button>
    </p>}
    {!failed && items.map(item => <article key={item.id} className="status-card">
      <h3>{item.title}</h3>
      <p>{item.companyName} · {item.jobTitle}</p>
      <p>{item.stageTitle ? `${item.stageTitle}${item.stageHidden ? " (숨긴 전형)" : ""}` : "연결 전형 없음"}</p>
      <p>{formatKst(item.startsAt)}</p>
      <p className="nav-links">
        <Link href={`/applications/${item.applicationId}`}>지원 상세</Link>
        <Link href={`/applications/${item.applicationId}/planning`}>일정·할 일</Link>
      </p>
    </article>)}
  </section>;
}
