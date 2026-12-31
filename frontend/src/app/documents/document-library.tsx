"use client";

import Link from "next/link";
import type { parseDocumentReturn } from "@/lib/document-return";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isUuid } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import {
  fileDownloadPath, formatFileSize, isDocumentPage, isDocumentView, isVersionCreated, isVersionPage,
  kindLabel, type DocumentKind, type DocumentView, type FileInfo, type VersionView,
} from "@/lib/document-response";
import { addVersionPayload, createDocumentPayload, normalizeTitle } from "@/lib/document-request";
import { FILE_ACCEPT, nextUploadAttempt, validateSelectedFile, type UploadAttempt } from "@/lib/file-selection";
import { uploadBrowserFile } from "@/lib/upload-file";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import ExtractionEntryLink from "../extraction-entry-link";

function FileFacts({ file, versionNo, versionId }: { file: FileInfo; versionNo?: number; versionId?: string }) {
  const href = fileDownloadPath(file.id);
  return <p>
    {versionNo ? `버전 ${versionNo} · ` : ""}
    {file.originalName} · {formatFileSize(file.size)}
    {href ? <> · <a href={href}>다운로드</a></> : " · 다운로드할 수 없습니다."}
    {versionId ? <> · <ExtractionEntryLink versionId={versionId} /></> : null}
  </p>;
}

export default function DocumentLibrary({ loginUrl, returnTo }: {
  loginUrl: string;
  returnTo: ReturnType<typeof parseDocumentReturn>;
}) {
  const initialKind = returnTo?.kind ?? "RESUME";
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [items, setItems] = useState<DocumentView[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [reload, setReload] = useState(0);
  const [listMessage, setListMessage] = useState("불러오는 중입니다.");
  const [listFailed, setListFailed] = useState(false);
  const [kind, setKind] = useState<DocumentKind>(initialKind);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<FileInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const uploadAttempt = useRef<UploadAttempt | null>(null);
  const createAttempt = useRef<{ body: string; id: string } | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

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
    setItems([]); setListMessage("불러오는 중입니다."); setListFailed(false); setTotalPages(0);
    async function load() {
      try {
        const response = await fetch(`/api/documents?page=${page}&size=20`, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) {
          throw new Error(response.status === 401 ? "로그인 후 기본 서류를 확인할 수 있습니다." : "기본 서류 목록을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isDocumentPage(data) || data.page !== page) throw new Error("기본 서류 응답을 확인하지 못했습니다.");
        setItems(data.items); setTotalPages(data.totalPages);
        setListMessage(data.items.length ? "" : "목록에 있는 기본 서류가 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setListFailed(true);
          setListMessage(koreanError(error, "기본 서류 목록을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [page, reload]);

  useEffect(() => () => {
    generation.current += 1;
    controller.current?.abort();
  }, []);

  function changeFile(next: File | null) {
    generation.current += 1;
    controller.current?.abort();
    setBusy(false);
    setFile(next);
    setUploaded(null);
    setFailed(false);
    setMessage("");
    uploadAttempt.current = next ? nextUploadAttempt(null, next, () => crypto.randomUUID()) : null;
    createAttempt.current = null;
  }

  async function createDocument(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (login?.kind !== "signed-in") {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 서류를 저장해 주세요. 선택한 내용은 유지됩니다.");
      return;
    }
    const invalidFile = validateSelectedFile(file);
    const normalized = normalizeTitle(title);
    if (invalidFile || !file) {
      setFailed(true); setMessage(invalidFile ?? "PDF 또는 DOCX 파일을 선택해 주세요.");
      return;
    }
    if (!normalized) {
      setFailed(true); setMessage("표시 이름은 1자 이상 200자 이하로 입력해 주세요.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("기본 서류를 저장하는 중입니다.");
    try {
      const attempt = nextUploadAttempt(uploadAttempt.current, file, () => crypto.randomUUID());
      uploadAttempt.current = attempt;
      const uploadedResult = await uploadBrowserFile(file, attempt, abort.signal);
      if (current !== generation.current) return;
      uploadAttempt.current = uploadedResult.attempt;
      if (!uploadedResult.ok) {
        if (!uploadedResult.message) return;
        setFailed(true); setMessage(uploadedResult.message);
        return;
      }
      setUploaded(uploadedResult.file);
      const draft = createDocumentPayload(crypto.randomUUID(), kind, normalized, uploadedResult.file.id);
      if (!draft) throw new Error("입력 내용을 확인해 주세요. 선택한 파일은 유지됩니다.");
      const body = JSON.stringify({ kind: draft.kind, title: draft.title, fileId: draft.fileId });
      createAttempt.current = createAttempt.current?.body === body
        ? createAttempt.current
        : { body, id: draft.requestId };
      const csrf = await readCsrf(abort.signal);
      const response = await fetch("/api/documents", {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify({ ...draft, requestId: createAttempt.current.id }),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      const problem = problemOf(data);
      if (response.status === 401) throw new Error("로그인이 필요합니다. 입력한 이름과 올린 파일은 유지됩니다.");
      if (response.status === 409 && problem?.code === "REQUEST_CONFLICT") {
        throw new Error("같은 요청으로 다른 내용이 이미 처리되었습니다. 입력은 유지됩니다. 내용을 확인한 뒤 다시 시도해 주세요.");
      }
      if (!response.ok) throw new Error(typeof problem?.detail === "string" ? problem.detail : "기본 서류를 저장하지 못했습니다. 올린 파일은 유지됩니다.");
      if (response.status !== 201 || !isDocumentView(data) || data.kind !== kind || data.title !== normalized
        || data.inLibrary !== true) {
        throw new Error("저장 응답을 확인하지 못했습니다. 올린 파일은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      createAttempt.current = null;
      uploadAttempt.current = null;
      setFile(null); setUploaded(null); setTitle(""); setKind(initialKind); setFileInputKey(value => value + 1);
      setMessage("기본 서류를 목록에 저장했습니다.");
      setReload(value => value + 1);
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 입력과 올린 파일은 유지됩니다. 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  function guardReturn(event: { preventDefault(): void }) {
    if (!returnTo) return;
    if (busy || ((file || title.trim()) && !window.confirm("저장하지 않은 파일 선택과 표시 이름이 사라집니다. 이동할까요?"))) {
      event.preventDefault();
    }
  }

  return <>
    <p className="nav-links">
      <Link href={returnTo?.listHref ?? "/applications"} onNavigate={guardReturn}>지원 목록</Link>
      <Link href="/applications/new" onNavigate={guardReturn}>새 지원 등록</Link>
    </p>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "기본 서류를 저장하려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 서류를 저장할 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl} onClick={event => {
        if ((file || title.trim()) && !window.confirm("로그인 페이지로 이동하면 선택한 파일과 작성 내용이 사라집니다. 이동할까요?")) event.preventDefault();
      }}>Google 계정으로 로그인</a></p>}
    </section>
    <form onSubmit={createDocument} className="status-card" aria-labelledby="new-document-heading">
      <h2 id="new-document-heading">기본 서류 등록</h2>
      {returnTo && <p className="note">등록 후 기본 문서 선택으로 돌아가 이 지원에 쓸 파일을 직접 선택하고 저장해 주세요.</p>}
      <p>PDF 또는 DOCX, 파일당 10MB까지 올릴 수 있습니다. 파일을 올린 뒤 이력서 또는 자기소개서와 표시 이름을 저장합니다.</p>
      <p>
        <label htmlFor="document-file">파일</label>
        <input key={fileInputKey} id="document-file" type="file" accept={FILE_ACCEPT} disabled={busy}
          onChange={event => changeFile(event.target.files?.[0] ?? null)} />
      </p>
      {file && <p>선택한 파일: {file.name} · {formatFileSize(file.size)}</p>}
      {uploaded && <p>올린 파일: {uploaded.originalName} · {formatFileSize(uploaded.size)}</p>}
      <p>
        <label htmlFor="document-kind">분류</label>
        <select id="document-kind" value={kind} disabled={busy} onChange={event => {
          generation.current += 1; controller.current?.abort(); setBusy(false);
          setKind(event.target.value as DocumentKind); createAttempt.current = null; setFailed(false); setMessage("");
        }}>
          <option value="RESUME">이력서</option>
          <option value="COVER_LETTER">자기소개서</option>
        </select>
      </p>
      <p>
        <label htmlFor="document-title">표시 이름</label>
        <input id="document-title" value={title} maxLength={200} disabled={busy} style={{ width: "100%" }}
          onChange={event => { setTitle(event.target.value); createAttempt.current = null; setFailed(false); setMessage(""); }} />
      </p>
      <button type="submit" disabled={busy || login?.kind !== "signed-in"}>{busy ? "저장 중" : "기본 서류 저장"}</button>
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
      {returnTo && <p className="nav-links">
        <Link href={returnTo.sourcesHref} onNavigate={guardReturn} aria-disabled={busy}>
          기본 문서 선택으로 돌아가기
        </Link>
      </p>}
    </form>

    <section aria-labelledby="library-heading">
      <h2 id="library-heading">기본 서류 목록</h2>
      <p role={listFailed ? "alert" : "status"}>{listMessage}</p>
      {listFailed && <button type="button" onClick={() => setReload(value => value + 1)}>목록 다시 불러오기</button>}
      {items.map(item => <DocumentCard key={`${item.id}-${item.revision}`} document={item} onChanged={() => setReload(value => value + 1)} />)}
      <nav aria-label="페이지">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button>
        <span> {page + 1} 페이지 </span>
        <button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>다음</button>
      </nav>
    </section>
  </>;
}

function DocumentCard({ document, onChanged }: { document: DocumentView; onChanged: () => void }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<VersionView[]>([]);
  const [versionPage, setVersionPage] = useState(0);
  const [versionPages, setVersionPages] = useState(0);
  const [historyMessage, setHistoryMessage] = useState("");
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyReload, setHistoryReload] = useState(0);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replaceUploaded, setReplaceUploaded] = useState<FileInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const uploadAttempt = useRef<UploadAttempt | null>(null);
  const versionAttempt = useRef<{ body: string; id: string } | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!historyOpen) return;
    const abort = new AbortController();
    const currentDocument = document.id;
    setVersions([]); setHistoryFailed(false); setHistoryMessage("버전 이력을 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(`/api/documents/${currentDocument}/versions?page=${versionPage}&size=20`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error(response.status === 404 ? "서류 이력을 찾지 못했습니다." : "버전 이력을 불러오지 못했습니다.");
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isVersionPage(data) || data.page !== versionPage || data.items.some(item => item.documentId !== currentDocument)) {
          throw new Error("버전 이력 응답을 확인하지 못했습니다.");
        }
        setVersions(data.items); setVersionPages(data.totalPages);
        setHistoryMessage(data.items.length ? "" : "표시할 버전이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setHistoryFailed(true);
          setHistoryMessage(koreanError(error, "버전 이력을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [document.id, document.revision, historyOpen, versionPage, historyReload]);

  useEffect(() => () => {
    generation.current += 1;
    controller.current?.abort();
  }, [document.id, document.revision]);

  function changeReplaceFile(next: File | null) {
    generation.current += 1;
    controller.current?.abort();
    setBusy(false);
    setReplaceFile(next);
    setReplaceUploaded(null);
    setFailed(false);
    setMessage("");
    uploadAttempt.current = next ? nextUploadAttempt(null, next, () => crypto.randomUUID()) : null;
    versionAttempt.current = null;
  }

  async function replace(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = validateSelectedFile(replaceFile);
    if (invalid || !replaceFile) {
      setFailed(true); setMessage(invalid ?? "교체할 PDF 또는 DOCX 파일을 선택해 주세요.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("새 버전을 저장하는 중입니다.");
    try {
      const attempt = nextUploadAttempt(uploadAttempt.current, replaceFile, () => crypto.randomUUID());
      uploadAttempt.current = attempt;
      const uploadedResult = await uploadBrowserFile(replaceFile, attempt, abort.signal);
      if (current !== generation.current) return;
      uploadAttempt.current = uploadedResult.attempt;
      if (!uploadedResult.ok) {
        if (!uploadedResult.message) return;
        setFailed(true); setMessage(uploadedResult.message);
        return;
      }
      setReplaceUploaded(uploadedResult.file);
      const body = JSON.stringify({ fileId: uploadedResult.file.id, revision: document.revision });
      versionAttempt.current = versionAttempt.current?.body === body
        ? versionAttempt.current
        : { body, id: crypto.randomUUID() };
      const payload = addVersionPayload(versionAttempt.current.id, uploadedResult.file.id, document.revision);
      if (!payload) throw new Error("교체 요청을 준비하지 못했습니다. 올린 파일은 유지됩니다.");
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/documents/${document.id}/versions`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      const problem = problemOf(data);
      if (response.status === 409 && problem?.code === "REVISION_CONFLICT") {
        throw new Error("다른 변경이 있어 새 버전을 저장하지 못했습니다. 올린 파일은 유지됩니다. 목록을 다시 확인한 뒤 시도해 주세요.");
      }
      if (!response.ok) throw new Error(typeof problem?.detail === "string" ? problem.detail : "새 버전을 저장하지 못했습니다. 올린 파일은 유지됩니다.");
      if (response.status !== 201 || !isVersionCreated(data, document.id) || data.version.file.id !== uploadedResult.file.id) {
        throw new Error("새 버전 응답을 확인하지 못했습니다. 올린 파일은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      versionAttempt.current = null;
      uploadAttempt.current = null;
      setReplaceFile(null); setReplaceUploaded(null); setFileInputKey(value => value + 1);
      setMessage(`버전 ${data.version.versionNo}을 저장했습니다.`);
      onChanged();
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 선택한 교체 파일은 유지됩니다."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function hide() {
    if (busy) return;
    if (!window.confirm("목록에서 제거할까요? 목록에서만 숨기며, 과거 제출본과 파일은 보존됩니다.")) return;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("목록에서 제거하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/documents/${document.id}`, {
        method: "DELETE",
        signal: abort.signal,
        headers: { [csrf.headerName]: csrf.token },
      });
      if (current !== generation.current) return;
      if (response.status === 401) throw new Error("로그인이 필요합니다. 목록은 그대로입니다.");
      if (response.status !== 204) {
        const data = await readJson(response);
        const problem = problemOf(data);
        throw new Error(typeof problem?.detail === "string" ? problem.detail : "목록에서 제거하지 못했습니다.");
      }
      setMessage("목록에서 제거했습니다. 과거 제출본은 보존됩니다.");
      onChanged();
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 목록은 그대로입니다."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  if (!isUuid(document.id)) return null;

  return <article className="status-card">
    <h3>{document.title}</h3>
    <p>{kindLabel(document.kind)} · 현재 버전 {document.latestVersion.versionNo}</p>
    <FileFacts file={document.latestVersion.file} versionNo={document.latestVersion.versionNo} versionId={document.latestVersion.id} />
    <form onSubmit={replace}>
      <p>
        <label htmlFor={`replace-${document.id}`}>새 파일로 교체</label>
        <input key={fileInputKey} id={`replace-${document.id}`} type="file" accept={FILE_ACCEPT} disabled={busy}
          onChange={event => changeReplaceFile(event.target.files?.[0] ?? null)} />
      </p>
      {replaceFile && <p>선택한 교체 파일: {replaceFile.name} · {formatFileSize(replaceFile.size)}</p>}
      {replaceUploaded && <p>올린 교체 파일: {replaceUploaded.originalName} · {formatFileSize(replaceUploaded.size)}</p>}
      <p className="note">교체하면 이전 파일을 덮어쓰지 않고 새 버전을 만듭니다. 이미 보관한 제출본은 그대로입니다.</p>
      <button type="submit" disabled={busy}>{busy ? "처리 중" : "새 버전 저장"}</button>
    </form>
    <p className="actions">
      <button type="button" disabled={busy} onClick={() => { setHistoryOpen(value => !value); setVersionPage(0); }}>
        {historyOpen ? "버전 이력 닫기" : "버전 이력"}
      </button>
      <button type="button" disabled={busy} onClick={hide}>목록에서 제거</button>
    </p>
    <p className="note">목록에서 제거해도 과거 제출본은 보존됩니다.</p>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    {historyOpen && <section aria-label={`${document.title} 버전 이력`}>
      <p role={historyFailed ? "alert" : "status"}>{historyMessage}</p>
      {historyFailed && <button type="button" onClick={() => setHistoryReload(value => value + 1)}>이력 다시 불러오기</button>}
      {versions.map(version => <div key={version.id}>
        <FileFacts file={version.file} versionNo={version.versionNo} versionId={version.id} />
      </div>)}
      <nav aria-label="버전 페이지">
        <button type="button" disabled={versionPage === 0} onClick={() => setVersionPage(versionPage - 1)}>이전 버전</button>
        <span> {versionPage + 1} 페이지 </span>
        <button type="button" disabled={versionPage + 1 >= versionPages} onClick={() => setVersionPage(versionPage + 1)}>다음 버전</button>
      </nav>
    </section>}
  </article>;
}
