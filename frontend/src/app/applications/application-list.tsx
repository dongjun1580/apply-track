"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  applicationDetailHref,
  applicationsHref,
  apiListSearch,
  validListSearch,
  UI_LIST_DEFAULTS,
  withListFilters,
  withListPage,
  type ApplicationListQuery,
  type DeadlineFilter,
  type ListSort,
  type SubmissionStatusFilter,
} from "@/lib/application-list-query";
import { isApplicationPage, type ApplicationSummary } from "@/lib/application-response";
import DeadlineLabel from "./deadline-label";
import styles from "./application-list.module.css";

const STATUS_OPTIONS: { value: SubmissionStatusFilter; label: string }[] = [
  { value: "ALL", label: "전체" },
  { value: "PREPARING", label: "준비 중" },
  { value: "SUBMITTED", label: "지원 완료" },
];
const DEADLINE_OPTIONS: { value: DeadlineFilter; label: string }[] = [
  { value: "ALL", label: "전체" },
  { value: "TODAY", label: "오늘 마감" },
  { value: "SOON", label: "마감 임박" },
  { value: "CLOSED", label: "마감됨" },
  { value: "OPEN", label: "상시 채용" },
  { value: "UNKNOWN", label: "마감일 확인 필요" },
];
const SORT_OPTIONS: { value: ListSort; label: string }[] = [
  { value: "DEADLINE", label: "마감 가까운 순" },
  { value: "NEWEST", label: "최근 등록 순" },
];
const SEARCH_EMPTY_MESSAGE = "검색 결과가 없습니다. 지원 상태와 마감 조건을 확인하거나 다른 검색어를 입력해 주세요.";

function ListSearch({ query }: { query: ApplicationListQuery }) {
  const router = useRouter();
  const [draft, setDraft] = useState(query.q ?? "");
  const [searchError, setSearchError] = useState("");

  function apply(value: string) {
    if (!validListSearch(value)) {
      setSearchError("제어문자 없이 100자 이내로 입력해 주세요.");
      return;
    }
    const q = value.trim();
    setDraft(q);
    setSearchError("");
    router.push(applicationsHref(withListFilters(query, { q: q || undefined })));
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply(draft);
  }

  return <form className={styles.search} role="search" onSubmit={submitSearch}>
      <label htmlFor="application-list-q">회사명 또는 공고 제목
        <input
          id="application-list-q"
          name="q"
          type="search"
          placeholder="예: 백엔드, 기업명"
          value={draft}
          autoComplete="off"
          aria-invalid={searchError ? true : undefined}
          aria-describedby={searchError ? "application-list-q-error" : undefined}
          onChange={event => {
            setDraft(event.target.value);
            if (searchError) setSearchError("");
          }}
        />
      </label>
      <button type="submit">검색</button>
      {query.q && <button type="button" className={styles.clear} onClick={() => apply("")}>검색 지우기</button>}
      {searchError && <p id="application-list-q-error" className={styles.error} role="alert">{searchError}</p>}
    </form>;
}

export default function ApplicationList({ query }: { query: ApplicationListQuery }) {
  const router = useRouter();
  const appliedQ = query.q ?? "";
  const [items, setItems] = useState<ApplicationSummary[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [message, setMessage] = useState("불러오는 중입니다.");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const generation = useRef(0);
  const loadedKey = useRef("");
  const queryKey = apiListSearch(query);

  useEffect(() => {
    setNowMs(Date.now());
    const refresh = () => {
      setNowMs(Date.now());
      setReload(value => value + 1);
    };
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
    const current = ++generation.current;
    const queryChanged = loadedKey.current !== queryKey;
    loadedKey.current = queryKey;
    if (queryChanged) {
      setItems([]);
      setTotalPages(0);
      setFailed(false);
      setMessage("불러오는 중입니다.");
    }
    async function load() {
      try {
        const response = await fetch(`/api/applications?${apiListSearch(query)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 지원 목록을 확인할 수 있습니다."
            : "지원 목록을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (controller.signal.aborted || current !== generation.current) return;
        if (!isApplicationPage(data) || data.page !== query.page || data.size !== query.size) {
          throw new Error("지원 응답을 확인하지 못했습니다.");
        }
        // The last item on the previous page may have been moved to trash.
        if (!data.items.length && query.page > 0 && query.page >= data.totalPages) {
          router.replace(applicationsHref(withListPage(query, Math.max(0, data.totalPages - 1))));
          return;
        }
        setItems(data.items);
        setTotalPages(data.totalPages);
        setFailed(false);
        if (data.items.length) {
          setMessage(appliedQ ? `검색 결과 ${data.totalElements}건` : "");
        } else {
          setMessage(appliedQ ? SEARCH_EMPTY_MESSAGE : "이 조건에 맞는 지원이 없습니다.");
        }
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
  }, [query, queryKey, reload, appliedQ, router]);

  function changeFilters(next: Partial<Pick<ApplicationListQuery, "submissionStatus" | "sort" | "deadline">>) {
    router.push(applicationsHref(withListFilters(query, next)));
  }

  return <>
    <ListSearch key={appliedQ} query={query} />
    <form className="list-filters" onSubmit={event => event.preventDefault()}>
      <label>지원 상태
        <select value={query.submissionStatus} onChange={event => changeFilters({ submissionStatus: event.target.value as SubmissionStatusFilter })}>
          {STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label>마감
        <select value={query.deadline} onChange={event => changeFilters({ deadline: event.target.value as DeadlineFilter })}>
          {DEADLINE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label>정렬
        <select value={query.sort} onChange={event => changeFilters({ sort: event.target.value as ListSort })}>
          {SORT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
    </form>
    <p role="status">{message}</p>
    {failed && <p className="nav-links">
      <button type="button" onClick={() => setReload(value => value + 1)}>다시 시도</button>
      <Link href="/applications">조건 초기화</Link>
    </p>}
    {items.map(item => <article key={item.id} className="status-card">
      <h2><Link href={applicationDetailHref(item.id, query)}>{item.postingTitle}</Link></h2>
      <p>{item.companyName} · {item.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {item.submittedOn && <p>지원일: {item.submittedOn}</p>}
      <DeadlineLabel deadline={item.deadline} nowMs={nowMs} />
    </article>)}
    {!failed && <nav aria-label="페이지" className="nav-links">
      {query.page > 0
        ? <Link href={applicationsHref(withListPage(query, query.page - 1))}>이전</Link>
        : <span>이전</span>}
      <span>{query.page + 1} 페이지</span>
      {query.page + 1 < totalPages
        ? <Link href={applicationsHref(withListPage(query, query.page + 1))}>다음</Link>
        : <span>다음</span>}
    </nav>}
  </>;
}

export function InvalidApplicationList() {
  return <>
    <p role="alert">주소의 조회 조건을 확인할 수 없습니다.</p>
    <p><Link href={applicationsHref(UI_LIST_DEFAULTS)}>기본 목록으로 돌아가기</Link></p>
  </>;
}
