"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import {
  fileDownloadPath, formatFileSize, isDocumentPage, isVersionPage, kindLabel,
  type DocumentKind, type DocumentView, type VersionView,
} from "@/lib/document-response";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  applySavedSources, clearSourceKind, confirmDiscardUnsavedSourceDraft, hiddenSelectionMustStay,
  isSourceDraftDirty, nextSourceSaveBody, selectVisibleVersion, shouldApplySourceFetch,
  shouldClearSourceEditorOnLoad,
} from "@/lib/source-draft";
import { sourceDraftFromView, sourcesSavePayload, type SourceDraft } from "@/lib/source-request";
import {
  hiddenSelectedSources, isSourceSelectionView, sourceDownloadPath, sourceForKind,
  type SourceSelectionView, type SourceView,
} from "@/lib/source-response";
import ExtractionEntryLink, { useDocumentContext } from "@/app/extraction-entry-link";

const LIBRARY_PAGE_SIZE = 20;
const VERSION_PAGE_SIZE = 20;
const KINDS: DocumentKind[] = ["RESUME", "COVER_LETTER"];

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 선택한 내용은 유지됩니다.";
  if (status === 404) return "지원 정보 또는 문서 버전을 찾지 못했습니다. 선택한 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 선택한 내용은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원의 기본 문서 선택은 바꿀 수 없습니다. 화면을 읽기 전용으로 다시 확인해 주세요.";
  }
  if (status === 400 && problem?.code === "INVALID_SOURCE_SELECTION") {
    return "기본 문서 선택을 확인해 주세요. 선택한 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

function loadedSelectionFile(
  selectedId: string,
  library: DocumentView[],
  versions: VersionView[],
): { title: string; version: VersionView } | null {
  for (const document of library) {
    if (document.latestVersion.id === selectedId) {
      return { title: document.title, version: document.latestVersion };
    }
  }
  const version = versions.find(item => item.id === selectedId);
  if (!version) return null;
  const document = library.find(item => item.id === version.documentId);
  return { title: document?.title ?? "", version };
}

function FileLinks({ fileId, versionId, kind }: { fileId: string; versionId: string; kind: DocumentKind }) {
  const href = sourceDownloadPath(fileId) ?? fileDownloadPath(fileId);
  return <p className="source-inline-links">
    {href ? <a href={href}>다운로드</a> : <span>다운로드할 수 없습니다.</span>}
    <ExtractionEntryLink kind={kind} versionId={versionId} />
  </p>;
}

function SelectedFacts({ source }: { source: SourceView }) {
  return <>
    <p className="source-filename">{source.file.originalName} · {formatFileSize(source.file.size)}</p>
    <p className="source-file-meta">
      {source.documentTitle} · <span className="source-update-no">등록본 {source.versionNo}</span>
    </p>
    <FileLinks kind={source.kind} fileId={source.file.id} versionId={source.documentVersionId} />
    {source.inLibrary ? null
      : <p className="note">목록에서 숨긴 문서입니다. 선택을 바꾸기 전까지 이 파일이 유지됩니다.</p>}
  </>;
}

export default function SourcesScreen({
  applicationId,
  loginUrl,
}: {
  applicationId: string;
  loginUrl: string;
}) {
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [view, setView] = useState<SourceSelectionView | null>(null);
  const [draft, setDraft] = useState<SourceDraft>({ RESUME: null, COVER_LETTER: null });
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [library, setLibrary] = useState<DocumentView[]>([]);
  const [libraryPage, setLibraryPage] = useState(0);
  const [libraryPages, setLibraryPages] = useState(0);
  const [libraryMessage, setLibraryMessage] = useState("기본 서류 목록을 불러오는 중입니다.");
  const [libraryFailed, setLibraryFailed] = useState(false);
  const [libraryReload, setLibraryReload] = useState(0);
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const [versions, setVersions] = useState<VersionView[]>([]);
  const [versionPage, setVersionPage] = useState(0);
  const [versionPages, setVersionPages] = useState(0);
  const [versionMessage, setVersionMessage] = useState("");
  const [versionFailed, setVersionFailed] = useState(false);
  const [versionReload, setVersionReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const saveAttempt = useRef<string | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const documentContext = useDocumentContext();
  const dirtyRef = useRef(false);
  const viewRef = useRef<SourceSelectionView | null>(null);
  const loadedApplicationId = useRef<string | null>(null);
  const explicitReload = useRef(false);
  const [reloading, setReloading] = useState(false);

  const readonly = view?.submissionStatus === "SUBMITTED";
  const dirty = view ? isSourceDraftDirty(draft, view.sources) : false;
  const signedIn = login?.kind === "signed-in";
  dirtyRef.current = dirty;
  viewRef.current = view;

  useEffect(() => {
    const abort = new AbortController();
    setLogin(null); setAuthFailed(false);
    async function check() {
      try {
        const [config, session] = await Promise.all([
          fetch("/api/auth/status", { signal: abort.signal, cache: "no-store" }),
          fetch("/api/auth/session", { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!config.ok) throw new Error("로그인 상태 확인 실패");
        const state = loginReadiness(await config.json(), session.status, session.ok ? await session.json() : null);
        if (!abort.signal.aborted) setLogin(state);
      } catch {
        if (!abort.signal.aborted) setAuthFailed(true);
      }
    }
    void check();
    return () => abort.abort();
  }, [authReload]);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++loadGeneration.current;
    const identityChanged = loadedApplicationId.current !== null && loadedApplicationId.current !== applicationId;
    const firstLoad = loadedApplicationId.current === null;
    loadedApplicationId.current = applicationId;
    if (identityChanged) {
      dirtyRef.current = false;
      saveAttempt.current = null;
      explicitReload.current = false;
    }
    const clearEditor = shouldClearSourceEditorOnLoad(viewRef.current !== null, identityChanged || firstLoad);
    if (clearEditor) {
      setView(null); setDraft({ RESUME: null, COVER_LETTER: null }); setLoadFailed(false); setNotFound(false);
      setLoadMessage("불러오는 중입니다."); setConflict(false);
    } else {
      setLoadFailed(false); setNotFound(false);
      setLoadMessage("최신 선택을 불러오는 중입니다. 선택한 내용은 유지됩니다.");
    }
    setReloading(true);
    async function load() {
      try {
        const response = await fetch(`/api/applications/${applicationId}/preparation/sources`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) {
          if (response.status === 404) {
            if (!abort.signal.aborted && current === loadGeneration.current) {
              explicitReload.current = false;
              setNotFound(true);
              setLoadFailed(true);
              setLoadMessage(clearEditor
                ? "지원 정보를 찾지 못했습니다."
                : "지원 정보를 찾지 못했습니다. 선택한 내용은 유지됩니다.");
            }
            return;
          }
          throw new Error(response.status === 401
            ? "로그인 후 기본 문서 선택을 확인할 수 있습니다."
            : "기본 문서 선택을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplySourceFetch({
          dirty: dirtyRef.current,
          explicitReload: explicitReload.current || clearEditor,
          generation: current,
          currentGeneration: loadGeneration.current,
          aborted: abort.signal.aborted,
        })) return;
        if (!isSourceSelectionView(data, applicationId)) throw new Error("기본 문서 선택 응답을 확인하지 못했습니다.");
        dirtyRef.current = false;
        explicitReload.current = false;
        setView(data);
        setDraft(sourceDraftFromView(data));
        setLoadMessage("");
        setLoadFailed(false);
        setConflict(false);
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          explicitReload.current = false;
          setLoadFailed(true);
          const text = koreanError(error, "기본 문서 선택을 불러오지 못했습니다.");
          setLoadMessage(!clearEditor && !text.includes("유지")
            ? `${text} 선택한 내용은 유지됩니다.`
            : text);
        }
      } finally {
        if (current === loadGeneration.current) setReloading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, reload]);

  useEffect(() => {
    const abort = new AbortController();
    setLibrary([]); setLibraryFailed(false); setLibraryPages(0);
    setLibraryMessage("기본 서류 목록을 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(`/api/documents?page=${libraryPage}&size=${LIBRARY_PAGE_SIZE}`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(response.status === 401 ? "로그인 후 기본 서류를 확인할 수 있습니다." : "기본 서류 목록을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isDocumentPage(data) || data.page !== libraryPage || data.size > 100) {
          throw new Error("기본 서류 응답을 확인하지 못했습니다.");
        }
        setLibrary(data.items); setLibraryPages(data.totalPages);
        setLibraryMessage(data.items.length ? "" : "목록에 있는 기본 서류가 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setLibraryFailed(true);
          setLibraryMessage(koreanError(error, "기본 서류 목록을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [libraryPage, libraryReload]);

  useEffect(() => {
    if (!openDocumentId) {
      setVersions([]); setVersionMessage(""); setVersionFailed(false);
      return;
    }
    const abort = new AbortController();
    const currentDocument = openDocumentId;
    setVersions([]); setVersionFailed(false); setVersionMessage("이전 파일을 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(`/api/documents/${currentDocument}/versions?page=${versionPage}&size=${VERSION_PAGE_SIZE}`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error(response.status === 404 ? "서류 이력을 찾지 못했습니다." : "이전 파일을 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isVersionPage(data) || data.page !== versionPage || data.size > 100
          || data.items.some(item => item.documentId !== currentDocument)) {
          throw new Error("이전 파일 응답을 확인하지 못했습니다.");
        }
        setVersions(data.items); setVersionPages(data.totalPages);
        setVersionMessage(data.items.length ? "" : "표시할 이전 파일이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setVersionFailed(true);
          setVersionMessage(koreanError(error, "이전 파일을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [openDocumentId, versionPage, versionReload]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    controller.current?.abort();
  }, [applicationId]);

  function requestReload() {
    if (!confirmDiscardUnsavedSourceDraft(dirty, message => window.confirm(message))) return;
    explicitReload.current = true;
    setReload(value => value + 1);
  }

  function changeDraft(next: SourceDraft) {
    setDraft(next);
    saveAttempt.current = null;
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  async function saveSources(event: FormEvent) {
    event.preventDefault();
    if (!view || busy || reloading) return;
    if (readonly) {
      setFailed(true); setMessage("지원 완료된 지원의 기본 문서 선택은 읽기만 할 수 있습니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 선택을 저장해 주세요. 선택한 내용은 유지됩니다.");
      return;
    }
    const payload = sourcesSavePayload(view.revision, draft);
    if (!payload) {
      setFailed(true); setMessage("역할마다 문서 버전을 하나만 고르거나 선택을 비워 주세요. 선택한 내용은 유지됩니다.");
      return;
    }
    const body = JSON.stringify(payload);
    saveAttempt.current = nextSourceSaveBody(saveAttempt.current, body);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("기본 문서 선택을 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/preparation/sources`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: saveAttempt.current,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && (problemOf(data)?.code === "REVISION_CONFLICT" || problemOf(data)?.code === "PREPARATION_CLOSED")) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "기본 문서 선택을 저장하지 못했습니다. 선택한 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "기본 문서 선택을 저장하지 못했습니다. 선택한 내용은 유지됩니다."));
      if (response.status !== 200 || !isSourceSelectionView(data, applicationId)) {
        throw new Error("기본 문서 선택 저장 응답을 확인하지 못했습니다. 선택한 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      if (data.submissionStatus !== view.submissionStatus) {
        throw new Error("저장 응답의 지원 상태가 달라 반영하지 않았습니다. 선택한 내용은 유지됩니다.");
      }
      const saved = data.sources.map(source => ({ kind: source.kind, documentVersionId: source.documentVersionId }));
      if (saved.length !== payload.sources.length
        || payload.sources.some(item => !saved.some(source => source.kind === item.kind
          && source.documentVersionId === item.documentVersionId))) {
        throw new Error("저장된 선택이 요청과 다릅니다. 선택한 내용은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      saveAttempt.current = null;
      const applied = applySavedSources(data);
      setView(applied.view);
      setDraft(applied.draft);
      setConflict(false);
      setMessage("기본 문서 선택을 저장했습니다. 지원 상태는 바꾸지 않았습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 선택한 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  function registerLink(kind: DocumentKind) {
    return <Link href={documentContext(kind)?.documentsHref ?? "/documents"}>{kindLabel(kind)} 등록하기</Link>;
  }

  return <div className="source-picker" onClickCapture={event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (!(event.target instanceof Element) || !event.target.closest('a[href^="/documents"], a[href^="/document-versions/"]')) return;
    if (busy || (dirty && !window.confirm("저장하지 않은 문서 선택이 사라집니다. 이동할까요?"))) {
      event.preventDefault();
    }
  }}>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "기본 문서 선택을 저장하려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 기본 문서 선택을 저장할 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl} onClick={event => {
        if (dirty && !window.confirm("로그인 페이지로 이동하면 선택한 내용이 사라집니다. 이동할까요?")) {
          event.preventDefault();
        }
      }}>Google 계정으로 로그인</a></p>}
    </section>

    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && !notFound && <button type="button" disabled={reloading} onClick={requestReload}>기본 문서 선택 다시 불러오기</button>}
    {conflict && <p>
      <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 선택 내용 다시 확인</button>
    </p>}

    {view && <>
      <p>{view.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"} · 준비 저장 번호 {view.revision}</p>
      {readonly && <p className="note">지원 완료된 지원의 기본 문서 선택은 읽기만 할 수 있습니다.</p>}

      {hiddenSelectedSources(view.sources).map(source => <section key={source.documentVersionId} className="status-card"
        aria-labelledby={`hidden-${source.kind}`}>
        <h2 id={`hidden-${source.kind}`}>숨긴 {kindLabel(source.kind)} 선택</h2>
        <SelectedFacts source={source} />
        <p className="note">숨긴 문서는 목록에서 찾을 수 없습니다. 다른 파일을 고르거나 해제하기 전까지 현재 선택을 유지합니다.</p>
        {!readonly && <p className="actions">
          <button type="button" disabled={busy || reloading} onClick={() => changeDraft({
            ...draft, [source.kind]: source.documentVersionId,
          })}>현재 선택 유지</button>
          <button type="button" className="source-clear" disabled={busy || reloading} onClick={() => changeDraft(clearSourceKind(draft, source.kind))}>선택 해제</button>
        </p>}
        {hiddenSelectionMustStay(view.sources, draft, source.kind) && <p>현재 숨긴 파일을 유지합니다.</p>}
      </section>)}

      <form onSubmit={saveSources}>
        {KINDS.map(kind => {
          const selected = sourceForKind(view.sources, kind);
          const selectedId = draft[kind];
          const documents = library.filter(item => item.kind === kind);
          const savedMatch = selectedId === (selected?.documentVersionId ?? null);
          const unsavedFile = selectedId && !savedMatch ? loadedSelectionFile(selectedId, library, versions) : null;
          return <section key={kind} className="status-card" aria-labelledby={`kind-${kind}`}>
            <div className="source-kind-head">
              <h2 id={`kind-${kind}`}>{kindLabel(kind)}</h2>
              <p className="source-save-state">{savedMatch ? "저장됨" : "저장 전"}</p>
            </div>
            {selectedId === null ? <p>선택한 {kindLabel(kind)}가 없습니다.</p>
              : selected && selected.documentVersionId === selectedId ? <SelectedFacts source={selected} />
              : unsavedFile ? <>
                <p className="source-filename">{unsavedFile.version.file.originalName} · {formatFileSize(unsavedFile.version.file.size)}</p>
                <p className="source-file-meta">
                  {unsavedFile.title ? `${unsavedFile.title} · ` : ""}<span className="source-update-no">등록본 {unsavedFile.version.versionNo}</span>
                </p>
                <FileLinks kind={kind} fileId={unsavedFile.version.file.id} versionId={unsavedFile.version.id} />
              </>
              : <p>저장하지 않은 {kindLabel(kind)} 파일을 선택했습니다. 목록에서 해당 파일을 확인하면 이름과 크기를 표시합니다.</p>}
            {!readonly && selectedId && <p>
              <button type="button" className="source-clear" disabled={busy || reloading} onClick={() => changeDraft(clearSourceKind(draft, kind))}>
                선택 해제
              </button>
            </p>}
            {documents.length === 0 && library.length > 0 && <p>이 목록에 {kindLabel(kind)} 파일이 없습니다. {registerLink(kind)}</p>}
            {documents.map(document => {
              const latest = document.latestVersion;
              const latestChosen = selectedId === latest.id;
              const latestHref = fileDownloadPath(latest.file.id);
              return <article key={document.id} className="source-file-row">
                <div className="source-file-copy">
                  <h3>{document.title}</h3>
                  <p className="source-file-meta">
                    {latest.file.originalName} · {formatFileSize(latest.file.size)}
                    {" · "}<span className="source-update-no">등록본 {latest.versionNo}</span>
                    {latestHref ? <> · <a href={latestHref}>다운로드</a></> : " · 다운로드할 수 없습니다."}
                    {" · "}<ExtractionEntryLink kind={kind} versionId={latest.id} />
                  </p>
                </div>
                <p className="source-file-actions">
                  {!readonly && <button type="button" aria-pressed={latestChosen}
                    disabled={busy || reloading || latestChosen} onClick={() => {
                      const next = selectVisibleVersion(draft, kind, document, document.latestVersion);
                      if (!next) {
                        setFailed(true);
                        setMessage("같은 분류의 목록 문서 버전만 고를 수 있습니다. 선택한 내용은 유지됩니다.");
                        return;
                      }
                      changeDraft(next);
                    }}>{latestChosen ? "선택됨" : "이 파일 선택"}</button>}
                  {readonly && latestChosen && <span>선택됨</span>}
                  <button type="button" disabled={busy || reloading} onClick={() => {
                    setOpenDocumentId(current => current === document.id ? null : document.id);
                    setVersionPage(0);
                  }}>{openDocumentId === document.id ? "이전 파일 닫기" : "이전 파일 보기"}</button>
                </p>
                {openDocumentId === document.id && <section className="source-history" aria-label={`${document.title} 이전 파일`}>
                  <p role={versionFailed ? "alert" : "status"}>{versionMessage}</p>
                  {versionFailed && <button type="button" onClick={() => setVersionReload(value => value + 1)}>이전 파일 다시 불러오기</button>}
                  {versions.map(version => {
                    const href = fileDownloadPath(version.file.id);
                    const chosen = selectedId === version.id;
                    return <div key={version.id} className="source-history-item">
                      <p className="source-filename">{version.file.originalName} · {formatFileSize(version.file.size)}</p>
                      <p className="source-file-meta">
                        <span className="source-update-no">등록본 {version.versionNo}</span>
                        {href ? <> · <a href={href}>다운로드</a></> : " · 다운로드할 수 없습니다."}
                        {" · "}<ExtractionEntryLink kind={kind} versionId={version.id} />
                        {chosen ? " · 선택됨" : ""}
                      </p>
                      {!readonly && <p>
                        <button type="button" disabled={busy || reloading || chosen} onClick={() => {
                          const next = selectVisibleVersion(draft, kind, document, version);
                          if (!next) {
                            setFailed(true);
                            setMessage("같은 분류의 목록 문서 버전만 고를 수 있습니다. 선택한 내용은 유지됩니다.");
                            return;
                          }
                          changeDraft(next);
                        }}>{chosen ? "선택됨" : "이 파일 선택"}</button>
                      </p>}
                    </div>;
                  })}
                  <nav aria-label={`${document.title} 버전 페이지`}>
                    <button type="button" disabled={versionPage === 0} onClick={() => setVersionPage(versionPage - 1)}>이전 버전</button>
                    <span> {versionPage + 1} 페이지 </span>
                    <button type="button" disabled={versionPage + 1 >= versionPages} onClick={() => setVersionPage(versionPage + 1)}>다음 버전</button>
                  </nav>
                </section>}
              </article>;
            })}
          </section>;
        })}
        {library.length === 0 && !libraryFailed && libraryMessage === "목록에 있는 기본 서류가 없습니다." && <p>
          등록된 기본 서류가 없습니다. {registerLink("RESUME")} · {registerLink("COVER_LETTER")}
        </p>}
        <p role={libraryFailed ? "alert" : "status"}>{libraryMessage}</p>
        {libraryFailed && <button type="button" onClick={() => setLibraryReload(value => value + 1)}>기본 서류 목록 다시 불러오기</button>}
        <nav aria-label="기본 서류 페이지">
          <button type="button" disabled={libraryPage === 0} onClick={() => setLibraryPage(libraryPage - 1)}>이전</button>
          <span> {libraryPage + 1} 페이지 </span>
          <button type="button" disabled={libraryPage + 1 >= libraryPages} onClick={() => setLibraryPage(libraryPage + 1)}>다음</button>
        </nav>
        {!readonly && <p>
          <button type="submit" disabled={busy || reloading || !signedIn}>{busy ? "저장 중" : "선택 저장"}</button>
        </p>}
        <p className="note">선택을 바꾼 뒤 저장해 주세요. 새 파일이 등록돼도 저장한 선택은 자동으로 바뀌지 않습니다.</p>
      </form>
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    </>}
  </div>;
}
