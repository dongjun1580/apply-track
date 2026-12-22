"use client";

import { useEffect, useRef, useState } from "react";
import { captureHistoryPath } from "@/lib/capture-history-query";
import { isCaptureHistoryPage, type CaptureHistoryPage, type CaptureHistoryItem } from "@/lib/capture-history-response";
import { captureDownloadPath } from "@/lib/preparation-response";
import CaptureOcrPanel from "../capture-ocr-panel";

export default function HistoryScreen({ applicationId }: { applicationId: string }) {
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<CaptureHistoryPage | null>(null);
  const [selected, setSelected] = useState<CaptureHistoryItem | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++generation.current;
    setData(null);
    setSelected(null);
    setAuthorized(false);
    setLoading(true);
    setFailed(false);
    setMessage("판독 이력을 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(captureHistoryPath(applicationId, { page, size: 20 }), {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error(response.status === 401
          ? "로그인 후 이력을 확인할 수 있습니다. 지원 준비 화면으로 돌아가 로그인해 주세요."
          : response.status === 404 ? "지원 정보를 찾지 못했습니다."
          : "판독 이력을 불러오지 못했습니다.");
        const value: unknown = await response.json();
        if (abort.signal.aborted || current !== generation.current) return;
        if (!isCaptureHistoryPage(value, { page, size: 20 })) throw new Error("판독 이력 응답을 확인하지 못했습니다.");
        setData(value);
        setAuthorized(true);
        setMessage(value.items.length ? "확인할 캡처를 선택해 주세요." : "이 페이지에 판독 이력이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted && current === generation.current) {
          setFailed(true);
          setMessage(error instanceof Error ? error.message : "판독 이력을 불러오지 못했습니다.");
        }
      } finally {
        if (!abort.signal.aborted && current === generation.current) setLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, page, reload]);

  return <>
    <p className="note">판독 작업이 있는 캡처만 표시합니다. 목록에서 제거한 캡처도 원본과 판독 결과는 보관됩니다. 이 화면은 읽기 전용입니다.</p>
    <p role={failed ? "alert" : "status"}>{message}</p>
    <button type="button" disabled={loading} onClick={() => setReload(value => value + 1)}>이력 다시 불러오기</button>
    {data?.items.map(item => {
      const download = captureDownloadPath(item.file.id);
      return <article key={item.captureId} className="status-card">
        <h2>{item.position}. {item.file.originalName}</h2>
        <p>{item.sourceHidden ? "목록에서 제거한 캡처" : "목록에 보관 중인 캡처"}</p>
        <p>보관 시각: {new Date(item.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</p>
        {download && <a href={download}>원본 다운로드</a>}{" "}
        <button type="button" aria-pressed={selected?.captureId === item.captureId} onClick={() => setSelected(item)}>판독 결과 보기</button>
      </article>;
    })}
    <nav aria-label="판독 이력 페이지" className="actions">
      <button type="button" disabled={loading || page === 0} onClick={() => setPage(value => value - 1)}>이전</button>
      <span>{page + 1}페이지</span>
      <button type="button" disabled={loading || !data || page + 1 >= data.totalPages} onClick={() => setPage(value => value + 1)}>다음</button>
    </nav>
    {selected && <CaptureOcrPanel key={`${applicationId}:${selected.captureId}`} historyOnly
      applicationId={applicationId} capture={{ id: selected.captureId, position: selected.position,
        file: selected.file, createdAt: selected.createdAt }} preparing={false} available={false}
      signedIn={authorized} canEditQuestions={false} questionCount={0}
      onAddQuestion={() => ({ ok: false, message: "이력 화면에서는 문항을 바꾸지 않습니다." })} />}
  </>;
}
