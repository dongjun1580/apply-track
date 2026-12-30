"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import {
  fileDownloadPath, formatFileSize, isDocumentPage, isFileSubmittedDocumentView, isLetterSubmittedDocumentView,
  isSubmittedDocumentList, isSubmittedDocumentView, isVersionPage, kindLabel,
  type DocumentKind, type DocumentView, type FileInfo, type SubmittedDocumentView, type VersionView,
} from "@/lib/document-response";
import { submittedDocumentPayload } from "@/lib/document-request";
import { FILE_ACCEPT, nextUploadAttempt, validateSelectedFile, type UploadAttempt } from "@/lib/file-selection";
import { isLetterSummaryPage, confirmedLetterDetailPath, type LetterSummary } from "@/lib/letter-response";
import { uploadBrowserFile } from "@/lib/upload-file";
import ExtractionEntryLink from "@/app/extraction-entry-link";

function SubmittedFacts({ item }: { item: SubmittedDocumentView }) {
  if (isLetterSubmittedDocumentView(item)) {
    const href = confirmedLetterDetailPath(item.applicationId, item.letterVersionId);
    return <article className="interview-document">
      <h4>{kindLabel(item.kind)}</h4>
      <p>확정한 자기소개서 버전을 실제 제출본으로 보관했습니다.</p>
      {href ? <p><Link href={href}>확정본 상세</Link></p> : <p>확정본을 열 수 없습니다.</p>}
      <p className="note">보관한 실제 제출 확정본은 바꾸거나 지울 수 없습니다.</p>
    </article>;
  }
  if (!isFileSubmittedDocumentView(item)) return null;
  const href = fileDownloadPath(item.file.id);
  return <article className="interview-document">
    <h4>{kindLabel(item.kind)}</h4>
    <p>{item.documentTitle} · 버전 {item.versionNo}</p>
    <p>{item.file.originalName} · {formatFileSize(item.file.size)}</p>
    {href ? <p><a href={href}>다운로드</a></p> : <p>다운로드할 수 없습니다.</p>}
    {item.documentVersionId ? <p><ExtractionEntryLink versionId={item.documentVersionId} /></p> : null}
    <p className="note">보관한 실제 제출 파일은 바꾸거나 지울 수 없습니다.</p>
  </article>;
}

export default function SubmittedDocuments({
  applicationId,
  submissionStatus,
}: {
  applicationId: string;
  submissionStatus: "PREPARING" | "SUBMITTED";
}) {
  const [items, setItems] = useState<SubmittedDocumentView[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [message, setMessage] = useState("실제 제출 서류를 불러오는 중입니다.");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (submissionStatus !== "SUBMITTED") return;
    const abort = new AbortController();
    setFailed(false); setMessage("실제 제출 서류를 불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(`/api/applications/${applicationId}/submitted-documents`, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) {
          throw new Error(response.status === 401 ? "로그인 후 실제 제출 서류를 확인할 수 있습니다."
            : response.status === 404 ? "지원 정보를 찾지 못했습니다." : "실제 제출 서류를 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isSubmittedDocumentList(data, applicationId)) throw new Error("실제 제출 서류 응답을 확인하지 못했습니다.");
        setItems(data.items);
        setLoadedFor(applicationId);
        setMessage(data.items.length ? "" : "아직 보관한 실제 제출 서류가 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setFailed(true);
          setMessage(koreanError(error, "실제 제출 서류를 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, submissionStatus, reload]);

  if (submissionStatus !== "SUBMITTED") {
    return <section aria-labelledby="submitted-docs-heading">
      <h3 id="submitted-docs-heading">실제 제출 서류</h3>
      <p>실제 제출 서류를 보관하려면 먼저 지원 완료 기록에서 실제 제출을 확인해 주세요. 서류 보관은 지원 상태를 바꾸지 않습니다.</p>
    </section>;
  }

  const stored = new Set(items.map(item => item.kind));

  return <section aria-labelledby="submitted-docs-heading">
    <h3 id="submitted-docs-heading">실제 제출 서류</h3>
    {loadedFor === applicationId && stored.size < 2 && <p className="note">실제로 제출한 파일이나 확정본을 선택하세요. 보관 후에는 교체할 수 없습니다.</p>}
    <p role={failed ? "alert" : "status"}>{message}</p>
    {failed && <button type="button" onClick={() => setReload(value => value + 1)}>실제 제출 서류 다시 불러오기</button>}
    {loadedFor === applicationId && items.length > 0 && <div className="interview-documents">
      {[...items].sort((a, b) => Number(a.kind !== "RESUME") - Number(b.kind !== "RESUME"))
        .map(item => <SubmittedFacts key={item.id} item={item} />)}
    </div>}
    {loadedFor === applicationId && (["RESUME", "COVER_LETTER"] as DocumentKind[]).filter(kind => !stored.has(kind)).map(kind =>
      <SubmittedDocumentForm key={`${applicationId}-${kind}`} applicationId={applicationId} kind={kind} onStored={saved => {
        setItems(current => [...current.filter(item => item.kind !== saved.kind), saved]);
        setReload(value => value + 1);
      }} />)}
  </section>;
}

function SubmittedDocumentForm({
  applicationId,
  kind,
  onStored,
}: {
  applicationId: string;
  kind: DocumentKind;
  onStored: (saved: SubmittedDocumentView) => void;
}) {
  const [source, setSource] = useState<"version" | "upload" | "letter">("version");
  const [documents, setDocuments] = useState<DocumentView[]>([]);
  const [documentId, setDocumentId] = useState("");
  const [versions, setVersions] = useState<VersionView[]>([]);
  const [versionId, setVersionId] = useState("");
  const [letters, setLetters] = useState<LetterSummary[]>([]);
  const [letterVersionId, setLetterVersionId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<FileInfo | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [pickerMessage, setPickerMessage] = useState("");
  const [pickerFailed, setPickerFailed] = useState(false);
  const [pickerReload, setPickerReload] = useState(0);
  const [fileInputKey, setFileInputKey] = useState(0);
  const uploadAttempt = useRef<UploadAttempt | null>(null);
  const saveAttempt = useRef<{ body: string; id: string } | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (source !== "version") return;
    const abort = new AbortController();
    setDocuments([]); setPickerFailed(false); setPickerMessage("기본 서류 목록을 불러오는 중입니다.");
    async function load() {
      try {
        const collected: DocumentView[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages) {
          const response = await fetch(`/api/documents?page=${page}&size=100`, { signal: abort.signal, cache: "no-store" });
          if (!response.ok) throw new Error("기본 서류 목록을 불러오지 못했습니다.");
          const data: unknown = await response.json();
          if (abort.signal.aborted) return;
          if (!isDocumentPage(data) || data.page !== page) throw new Error("기본 서류 응답을 확인하지 못했습니다.");
          collected.push(...data.items);
          totalPages = data.totalPages;
          page += 1;
          if (page > 50) throw new Error("기본 서류 목록을 불러오지 못했습니다.");
        }
        const matching = collected.filter(item => item.kind === kind);
        setDocuments(matching);
        setPickerMessage(matching.length ? "" : "선택할 기본 서류가 없습니다. 최종 파일을 직접 올릴 수 있습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setPickerFailed(true);
          setPickerMessage(koreanError(error, "기본 서류 목록을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [kind, source, pickerReload]);

  useEffect(() => {
    if (source !== "version" || !documentId) {
      setVersions([]); setVersionId("");
      return;
    }
    const abort = new AbortController();
    const selected = documentId;
    setVersions([]); setVersionId(""); setPickerFailed(false); setPickerMessage("버전을 불러오는 중입니다.");
    async function load() {
      try {
        const collected: VersionView[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages) {
          const response = await fetch(`/api/documents/${selected}/versions?page=${page}&size=100`, { signal: abort.signal, cache: "no-store" });
          if (!response.ok) throw new Error("서류 버전을 불러오지 못했습니다.");
          const data: unknown = await response.json();
          if (abort.signal.aborted) return;
          if (!isVersionPage(data) || data.page !== page || data.items.some(item => item.documentId !== selected)) {
            throw new Error("서류 버전 응답을 확인하지 못했습니다.");
          }
          collected.push(...data.items);
          totalPages = data.totalPages;
          page += 1;
          if (page > 50) throw new Error("서류 버전을 불러오지 못했습니다.");
        }
        setVersions(collected);
        setPickerMessage(collected.length ? "제출한 특정 버전을 선택해 주세요. 최신 버전만 자동으로 고르지 않습니다." : "선택할 버전이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setPickerFailed(true);
          setPickerMessage(koreanError(error, "서류 버전을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [documentId, source, pickerReload]);

  useEffect(() => {
    if (source !== "letter" || kind !== "COVER_LETTER") {
      setLetters([]); setLetterVersionId("");
      return;
    }
    const abort = new AbortController();
    setLetters([]); setLetterVersionId(""); setPickerFailed(false); setPickerMessage("확정본 목록을 불러오는 중입니다.");
    async function load() {
      try {
        const collected: LetterSummary[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages) {
          const response = await fetch(`/api/applications/${applicationId}/letters?page=${page}&size=100`, {
            signal: abort.signal, cache: "no-store",
          });
          if (!response.ok) throw new Error("자기소개서 목록을 불러오지 못했습니다.");
          const data: unknown = await response.json();
          if (abort.signal.aborted) return;
          if (!isLetterSummaryPage(data, applicationId) || data.page !== page) {
            throw new Error("자기소개서 목록 응답을 확인하지 못했습니다.");
          }
          collected.push(...data.items.filter(item => item.status === "CONFIRMED"));
          totalPages = data.totalPages;
          page += 1;
          if (page > 50) throw new Error("자기소개서 목록을 불러오지 못했습니다.");
        }
        setLetters(collected);
        setPickerMessage(collected.length
          ? "실제로 사용한 확정본을 선택해 주세요. 작성 중 초안은 고를 수 없습니다."
          : "선택할 확정본이 없습니다. 먼저 자기소개서를 확정해 주세요.");
      } catch (error) {
        if (!abort.signal.aborted) {
          setPickerFailed(true);
          setPickerMessage(koreanError(error, "확정본 목록을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, kind, source, pickerReload]);

  useEffect(() => () => {
    generation.current += 1;
    controller.current?.abort();
  }, [applicationId, kind]);

  function resetSave() {
    saveAttempt.current = null;
    setConfirmed(false);
    setFailed(false);
    setMessage("");
  }

  function changeSource(next: "version" | "upload" | "letter") {
    generation.current += 1;
    controller.current?.abort();
    setBusy(false);
    setSource(next);
    setDocumentId("");
    setVersionId("");
    setLetterVersionId("");
    setFile(null);
    setUploaded(null);
    uploadAttempt.current = null;
    resetSave();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!confirmed) {
      setFailed(true); setMessage(source === "letter"
        ? "이 확정본을 실제로 사용했는지 확인해 주세요."
        : "실제로 제출한 파일인지 확인해 주세요.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("실제 제출 서류를 보관하는 중입니다.");
    try {
      let fileId: string | null = null;
      let documentVersionId: string | null = null;
      let selectedLetterVersionId: string | null = null;
      if (source === "upload") {
        const invalid = validateSelectedFile(file);
        if (invalid || !file) throw new Error(invalid ?? "최종 PDF 또는 DOCX 파일을 선택해 주세요.");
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
        fileId = uploadedResult.file.id;
      } else if (source === "letter") {
        if (kind !== "COVER_LETTER" || !letterVersionId) throw new Error("실제로 사용한 확정본을 선택해 주세요.");
        selectedLetterVersionId = letterVersionId;
      } else {
        if (!versionId) throw new Error("제출한 특정 문서 버전을 선택해 주세요.");
        documentVersionId = versionId;
      }
      const draftBody = JSON.stringify({ kind, documentVersionId, fileId, letterVersionId: selectedLetterVersionId });
      saveAttempt.current = saveAttempt.current?.body === draftBody
        ? saveAttempt.current
        : { body: draftBody, id: crypto.randomUUID() };
      const payload = submittedDocumentPayload(
        saveAttempt.current.id, kind,
        { documentVersionId, fileId, letterVersionId: selectedLetterVersionId },
        confirmed,
      );
      if (!payload) throw new Error("제출 서류 입력을 확인해 주세요. 선택한 내용은 유지됩니다.");
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/submitted-documents`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      const problem = problemOf(data);
      if (response.status === 401) throw new Error("로그인이 필요합니다. 선택한 내용은 유지됩니다.");
      if (response.status === 409 && problem?.code === "APPLICATION_NOT_SUBMITTED") {
        throw new Error("실제 제출을 확인한 지원에만 서류를 보관할 수 있습니다. 지원 상태는 바꾸지 않았습니다.");
      }
      if (response.status === 409 && problem?.code === "SUBMITTED_DOCUMENT_EXISTS") {
        throw new Error("이 분류의 실제 제출 서류가 이미 보관되어 있습니다. 기존 파일은 바꾸지 않았습니다.");
      }
      if (response.status === 409 && problem?.code === "REQUEST_CONFLICT") {
        throw new Error("같은 요청으로 다른 내용이 이미 처리되었습니다. 선택한 내용은 유지됩니다.");
      }
      if (!response.ok) throw new Error(typeof problem?.detail === "string" ? problem.detail : "실제 제출 서류를 보관하지 못했습니다. 선택한 내용은 유지됩니다.");
      const matched = selectedLetterVersionId
        ? isLetterSubmittedDocumentView(data) && data.letterVersionId === selectedLetterVersionId
        : isFileSubmittedDocumentView(data)
          && (!documentVersionId || data.documentVersionId === documentVersionId)
          && (!fileId || data.file.id === fileId);
      if (response.status !== 201 || !isSubmittedDocumentView(data) || data.applicationId !== applicationId || data.kind !== kind
        || !matched) {
        throw new Error("보관 응답을 확인하지 못했습니다. 선택한 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      saveAttempt.current = null;
      uploadAttempt.current = null;
      setMessage("실제 제출 서류를 보관했습니다.");
      setFileInputKey(value => value + 1);
      onStored(data);
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 선택한 내용은 유지됩니다. 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <form onSubmit={submit} className="status-card" aria-labelledby={`submitted-${kind}`}>
    <h4 id={`submitted-${kind}`}>{kindLabel(kind)} 보관</h4>
    <p>
      <label>
        <input type="radio" name={`source-${kind}`} checked={source === "version"} disabled={busy}
          onChange={() => changeSource("version")} />
        {" "}기존 기본 서류의 특정 버전
      </label>
    </p>
    <p>
      <label>
        <input type="radio" name={`source-${kind}`} checked={source === "upload"} disabled={busy}
          onChange={() => changeSource("upload")} />
        {" "}최종 파일 직접 올리기
      </label>
    </p>
    {kind === "COVER_LETTER" && <p>
      <label>
        <input type="radio" name={`source-${kind}`} checked={source === "letter"} disabled={busy}
          onChange={() => changeSource("letter")} />
        {" "}확정한 자기소개서
      </label>
    </p>}
    {source === "version" && <>
      <p role={pickerFailed ? "alert" : "status"}>{pickerMessage}</p>
      {pickerFailed && <button type="button" disabled={busy} onClick={() => setPickerReload(value => value + 1)}>다시 불러오기</button>}
      <p>
        <label htmlFor={`document-${kind}`}>기본 서류</label>
        <select id={`document-${kind}`} value={documentId} disabled={busy} onChange={event => {
          generation.current += 1; controller.current?.abort(); setBusy(false);
          setDocumentId(event.target.value); setVersionId(""); resetSave();
        }}>
          <option value="">선택해 주세요</option>
          {documents.map(item => <option key={item.id} value={item.id}>{item.title} · 최신 버전 {item.latestVersion.versionNo}</option>)}
        </select>
      </p>
      <p>
        <label htmlFor={`version-${kind}`}>제출한 버전</label>
        <select id={`version-${kind}`} value={versionId} disabled={busy || !documentId} onChange={event => {
          generation.current += 1; controller.current?.abort(); setBusy(false);
          setVersionId(event.target.value); resetSave();
        }}>
          <option value="">특정 버전을 선택해 주세요</option>
          {versions.map(item => <option key={item.id} value={item.id}>
            버전 {item.versionNo} · {item.file.originalName} · {formatFileSize(item.file.size)}
          </option>)}
        </select>
      </p>
    </>}
    {source === "upload" && <>
      <p>
        <label htmlFor={`final-file-${kind}`}>최종 파일</label>
        <input key={fileInputKey} id={`final-file-${kind}`} type="file" accept={FILE_ACCEPT} disabled={busy} onChange={event => {
          const next = event.target.files?.[0] ?? null;
          generation.current += 1; controller.current?.abort(); setBusy(false);
          setFile(next); setUploaded(null);
          uploadAttempt.current = next ? nextUploadAttempt(null, next, () => crypto.randomUUID()) : null;
          resetSave();
        }} />
      </p>
      {file && <p>선택한 파일: {file.name} · {formatFileSize(file.size)}</p>}
      {uploaded && <p>올린 파일: {uploaded.originalName} · {formatFileSize(uploaded.size)}</p>}
      <p className="note">직접 올린 최종 파일은 기본 서류 목록에 자동으로 추가되지 않습니다.</p>
    </>}
    {source === "letter" && <>
      <p role={pickerFailed ? "alert" : "status"}>{pickerMessage}</p>
      {pickerFailed && <button type="button" disabled={busy} onClick={() => setPickerReload(value => value + 1)}>다시 불러오기</button>}
      <p>
        <label htmlFor={`letter-${kind}`}>사용한 확정본</label>
        <select id={`letter-${kind}`} value={letterVersionId} disabled={busy} onChange={event => {
          generation.current += 1; controller.current?.abort(); setBusy(false);
          setLetterVersionId(event.target.value); resetSave();
        }}>
          <option value="">확정본을 선택해 주세요</option>
          {letters.map(item => <option key={item.id} value={item.id}>
            확정본 · 문항 {item.questionCount}개 · 저장 번호 {item.revision}
          </option>)}
        </select>
      </p>
      <p className="note">준비 중 초안을 보관했다고 실제 제출로 표시하지 않습니다. 지원 완료 기록 뒤에만 연결합니다.</p>
    </>}
    <p>
      <label htmlFor={`submitted-file-${kind}`}>
        <input id={`submitted-file-${kind}`} type="checkbox" checked={confirmed} disabled={busy}
          onChange={event => { setConfirmed(event.target.checked); setFailed(false); setMessage(""); }} />
        {source === "letter"
          ? " 이 확정본이 채용 사이트에 실제로 사용한 자기소개서입니다."
          : ` 이 파일이 채용 사이트에 실제로 제출한 ${kindLabel(kind)}입니다.`}
      </label>
    </p>
    <button type="submit" disabled={busy}>{busy ? "보관 중" : "실제 제출 서류 보관"}</button>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
  </form>;
}
