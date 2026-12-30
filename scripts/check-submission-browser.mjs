#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, clickId, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome,
  waitFor, waitForSelector,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "submission-browser-";
const options = parseArgs(process.argv.slice(2));
const aiLetter = options.ai ? (await import("./ai-letter-fixture.mjs")).AI_LETTER : null;
const APP_ID = aiLetter?.applicationId ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DOC_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const V1_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const V2_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const FILE_V1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const FILE_V2 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const CONFIRMED_ID = aiLetter?.id ?? "11111111-1111-4111-8111-111111111111";
const DRAFT_ID = "22222222-2222-4222-8222-222222222222";
const QUESTION_ID = aiLetter?.answers[0].questionId ?? "33333333-3333-4333-8333-333333333333";
const RESUME_SUB_ID = "44444444-4444-4444-8444-444444444444";
const LETTER_SUB_ID = "55555555-5555-4555-8555-555555555555";
const FROZEN = "2026-12-28T03:00:00Z";
const TODAY = "2026-12-28";
const PAST = aiLetter ? "2026-12-24" : "2026-12-20";
const FUTURE = "2026-12-29";
const STAMP = "2026-12-28T01:00:00Z";
const CONFIRMED_AT = "2026-12-28T02:00:00Z";
const PROMPT = aiLetter?.answers[0].prompt ?? "지원 동기를 작성해 주세요.";
const ANSWER = aiLetter?.answers[0].text ?? "합성 확정 답변입니다.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSTING = {
  // The submission snapshot also contains the source link and qualifications.
  companyName: aiLetter?.posting.companyName ?? "제출합성회사", postingTitle: aiLetter?.posting.postingTitle ?? "제출합성모집명",
  sourceUrl: "https://jobs.example.test/posting/submission-browser",
  jobDescription: aiLetter?.posting.jobDescription ?? "제출합성업무본문", qualifications: "제출합성자격요건",
};
const CURRENT_POSTING = {
  companyName: "변경된현재회사", postingTitle: "변경된현재공고",
  sourceUrl: "https://jobs.example.test/current",
  jobDescription: "변경된현재업무", qualifications: "변경된현재요건",
};
const DATE_FREEZE = `(() => {
  const RealDate = Date; const frozen = RealDate.parse(${JSON.stringify(FROZEN)});
  function FrozenDate(...args) {
    if (new.target === undefined) return new RealDate(frozen).toString();
    return args.length === 0 ? new RealDate(frozen) : new RealDate(...args);
  }
  FrozenDate.now = () => frozen; FrozenDate.parse = RealDate.parse.bind(RealDate);
  FrozenDate.UTC = RealDate.UTC.bind(RealDate); FrozenDate.prototype = RealDate.prototype;
  Object.setPrototypeOf(FrozenDate, RealDate); globalThis.Date = FrozenDate;
})();`;

const counters = { pass: 0, fail: 0 };
const mock = {
  pending: 0, unexpected: 0, writes: 0, mutations: [], cancelledReads: 0,
  letterGets: 0, applicationGets: 0, submittedGets: 0, attachFailOnce: true,
  status: "PREPARING", revision: 0, submittedOn: null, submitted: [],
};

function usage() {
  return [
    "Usage: node scripts/check-submission-browser.mjs [--url URL] [--browser PATH] [--ai]",
    "  --url       localhost application detail URL (default http://localhost:3000/applications/<id>)",
    "  --browser   Chrome executable path",
    "  --ai        use AI_LETTER from ./ai-letter-fixture.mjs for the confirmed letter",
    "Synthetic in-memory API fixtures only. Not actual Google/API/DB/site submission.",
  ].join("\n");
}
function parseArgs(argv) {
  const options = { url: "", browser: "", ai: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") { options.help = true; continue; }
    if (arg === "--ai") { options.ai = true; continue; }
    if (arg === "--url" || arg === "--browser") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} requires a value`);
      options[arg.slice(2)] = value; i += 1; continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}
function summaryFromLetter(letter) {
  const summary = {
    id: letter.id, applicationId: letter.applicationId, origin: letter.origin, status: letter.status,
    revision: letter.revision, preparationRevision: letter.preparationRevision, confirmedAt: letter.confirmedAt,
    parentLetterId: letter.parentLetterId, questionCount: letter.answers.length, inputCount: letter.inputs.length,
    createdAt: letter.createdAt, updatedAt: letter.updatedAt,
  };
  if (Object.prototype.hasOwnProperty.call(letter, "generationJobId")) summary.generationJobId = letter.generationJobId;
  return summary;
}
function pass(name) { counters.pass += 1; console.log(`PASS ${name}`); }
function fail(name, detail) { counters.fail += 1; console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
function isUuid(value) { return typeof value === "string" && UUID_RE.test(value); }
function json(status, body) {
  return { status, headers: [
    { name: "Content-Type", value: "application/json; charset=utf-8" },
    { name: "Cache-Control", value: "no-store" },
  ], body: Buffer.from(JSON.stringify(body), "utf8").toString("base64") };
}
function fileInfo(id, name, size) {
  return { id, originalName: name, mediaType: "application/pdf", size, createdAt: STAMP };
}
function versionView(id, versionNo, file) {
  return { id, documentId: DOC_ID, versionNo, file, createdAt: STAMP };
}
function resumeDoc() {
  return {
    id: DOC_ID, kind: "RESUME", title: "합성기본이력서", inLibrary: true, revision: 1,
    latestVersion: versionView(V2_ID, 2, fileInfo(FILE_V2, "resume-v2.pdf", 4096)),
    createdAt: STAMP, updatedAt: STAMP,
  };
}
function applicationView() {
  const submitted = mock.status === "SUBMITTED";
  return {
    id: APP_ID, ...(submitted ? CURRENT_POSTING : POSTING), memo: "제출합성메모",
    deadline: { kind: "DATE", date: "2027-01-15", closesAt: null },
    submissionStatus: mock.status, submittedOn: mock.submittedOn, revision: mock.revision,
    submittedPosting: submitted ? { ...POSTING } : null,
  };
}
function letterSummary(id, status, revision) {
  return {
    id, applicationId: APP_ID, origin: "MANUAL", status, revision, preparationRevision: 1,
    confirmedAt: status === "CONFIRMED" ? CONFIRMED_AT : null, parentLetterId: null,
    questionCount: 1, inputCount: 0, createdAt: STAMP, updatedAt: status === "CONFIRMED" ? CONFIRMED_AT : STAMP,
  };
}
function confirmedLetter() {
  if (aiLetter) return aiLetter;
  return {
    id: CONFIRMED_ID, applicationId: APP_ID, origin: "MANUAL", status: "CONFIRMED",
    revision: 2, preparationRevision: 1, confirmedAt: CONFIRMED_AT, parentLetterId: null,
    posting: { ...POSTING }, inputs: [],
    answers: [{
      questionId: QUESTION_ID, position: 1, prompt: PROMPT, limitValue: 500,
      limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", text: ANSWER,
    }],
    createdAt: STAMP, updatedAt: CONFIRMED_AT,
  };
}
function pageOf(items, page, size) {
  return { items, page, size, totalElements: items.length, totalPages: items.length ? 1 : 0 };
}
function exclusive(body, key) {
  const refs = ["documentVersionId", "fileId", "letterVersionId"].filter((name) => body?.[name] != null && body[name] !== "");
  return refs.length === 1 && refs[0] === key && isUuid(body[key]);
}
function classifyUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (!local) return { kind: "external", parsed };
    if (parsed.pathname.startsWith("/api/")) return { kind: "api", parsed };
    return { kind: "page", parsed };
  } catch { return { kind: "external", parsed: null }; }
}
async function readBody(cdp, params) {
  if (typeof params.request?.postData === "string") return params.request.postData;
  try {
    if (!params.networkId) throw new Error("Missing network request ID");
    const result = await cdp.send("Network.getRequestPostData", { requestId: params.networkId });
    return typeof result.postData === "string" ? result.postData : "";
  } catch { return ""; }
}
async function fulfill(cdp, requestId, response) {
  await cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: response.status, responseHeaders: response.headers, body: response.body,
  });
}
async function rejectApi(cdp, requestId, status, body) {
  mock.unexpected += 1; console.error(`UNEXPECTED_API ${body.code}`);
  await fulfill(cdp, requestId, json(status, body));
}
function parseJson(raw) { try { return JSON.parse(raw); } catch { return null; } }

async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  const requestId = params.requestId;
  const page = Number(parsed.searchParams.get("page") || "0");
  const size = Number(parsed.searchParams.get("size") || "20");
  if (method === "GET" || method === "HEAD") {
    if (pathname === "/api/auth/status") return fulfill(cdp, requestId, json(200, { googleConfigured: true }));
    if (pathname === "/api/auth/session") return fulfill(cdp, requestId, json(200, { authenticated: true, displayName: "합성사용자" }));
    if (pathname === "/api/auth/csrf") return fulfill(cdp, requestId, json(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
    if (pathname === `/api/applications/${APP_ID}`) {
      mock.applicationGets += 1;
      return fulfill(cdp, requestId, json(200, applicationView()));
    }
    if (pathname === `/api/applications/${APP_ID}/submitted-documents`) {
      mock.submittedGets += 1;
      return fulfill(cdp, requestId, json(200, { items: mock.submitted }));
    }
    if (pathname === "/api/documents") return fulfill(cdp, requestId, json(200, pageOf([resumeDoc()], page, size)));
    if (pathname === `/api/documents/${DOC_ID}/versions`) {
      return fulfill(cdp, requestId, json(200, pageOf([
        versionView(V2_ID, 2, fileInfo(FILE_V2, "resume-v2.pdf", 4096)),
        versionView(V1_ID, 1, fileInfo(FILE_V1, "resume-v1.pdf", 2048)),
      ], page, size)));
    }
    if (pathname === `/api/applications/${APP_ID}/letters`) {
      return fulfill(cdp, requestId, json(200, pageOf([
        aiLetter ? summaryFromLetter(aiLetter) : letterSummary(CONFIRMED_ID, "CONFIRMED", 2),
        letterSummary(DRAFT_ID, "DRAFT", 0),
      ], page, size)));
    }
    if (pathname === `/api/applications/${APP_ID}/letters/${CONFIRMED_ID}`) {
      mock.letterGets++;
      return fulfill(cdp, requestId, json(200, confirmedLetter()));
    }
    console.error(`UNEXPECTED_GET ${pathname}`);
    return rejectApi(cdp, requestId, 404, { code: "NOT_FOUND" });
  }

  mock.writes += 1;
  const body = parseJson(await readBody(cdp, params));
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/submission`) {
    if (body?.revision !== 0 || body?.submittedOn !== PAST || mock.status !== "PREPARING"
      || Object.keys(body).sort().join() !== "revision,submittedOn") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_SUBMISSION" });
    }
    mock.mutations.push({ method, pathname, body, ok: true });
    mock.status = "SUBMITTED"; mock.revision = 1; mock.submittedOn = PAST;
    return fulfill(cdp, requestId, json(200, applicationView()));
  }
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/submitted-documents`) {
    if (mock.status !== "SUBMITTED" || !isUuid(body?.requestId) || !["RESUME", "COVER_LETTER"].includes(body?.kind)) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_SUBMITTED_DOCUMENT" });
    }
    if (body.kind === "RESUME") {
      if (!exclusive(body, "documentVersionId") || body.documentVersionId !== V1_ID) {
        return rejectApi(cdp, requestId, 400, { code: "INVALID_SUBMITTED_DOCUMENT" });
      }
      if (mock.attachFailOnce) {
        mock.attachFailOnce = false;
        mock.mutations.push({ method, pathname, body, ok: false });
        return fulfill(cdp, requestId, json(400, { code: "INVALID_SUBMITTED_DOCUMENT", detail: "제출 서류 입력을 확인해 주세요." }));
      }
      const saved = {
        id: RESUME_SUB_ID, applicationId: APP_ID, kind: "RESUME", documentId: DOC_ID,
        documentVersionId: V1_ID, versionNo: 1, documentTitle: "합성기본이력서",
        file: fileInfo(FILE_V1, "resume-v1.pdf", 2048), letterVersionId: null, createdAt: STAMP,
      };
      mock.mutations.push({ method, pathname, body, ok: true });
      mock.submitted = [...mock.submitted.filter((item) => item.kind !== "RESUME"), saved];
      return fulfill(cdp, requestId, json(201, saved));
    }
    if (!exclusive(body, "letterVersionId") || body.letterVersionId !== CONFIRMED_ID || body.kind !== "COVER_LETTER") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_SUBMITTED_DOCUMENT" });
    }
    const saved = {
      id: LETTER_SUB_ID, applicationId: APP_ID, kind: "COVER_LETTER", documentId: null,
      documentVersionId: null, versionNo: null, documentTitle: null, file: null,
      letterVersionId: CONFIRMED_ID, createdAt: STAMP,
    };
    mock.mutations.push({ method, pathname, body, ok: true });
    mock.submitted = [...mock.submitted.filter((item) => item.kind !== "COVER_LETTER"), saved];
    return fulfill(cdp, requestId, json(201, saved));
  }
  mock.unexpected += 1;
  await cdp.send("Fetch.failRequest", { requestId, errorReason: "Failed" });
}

async function enableMocks(cdp) {
  const cancelledReads = new Set();
  cdp.on((message) => {
    if (message.method === "Network.loadingFailed" && message.params.canceled === true) {
      cancelledReads.add(message.params.requestId); return;
    }
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    const hit = classifyUrl(params.request?.url || "");
    mock.pending += 1;
    void (async () => {
      try {
        if (hit.kind === "page") { await cdp.send("Fetch.continueRequest", { requestId: params.requestId }); return; }
        if (hit.kind !== "api" || !hit.parsed) {
          console.error(`UNEXPECTED_EXTERNAL ${hit.parsed?.pathname ?? "invalid-url"}`);
          mock.unexpected += 1;
          await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
          return;
        }
        await handleApi(cdp, params, hit.parsed);
      } catch (error) {
        if (["GET", "HEAD"].includes(params.request?.method) && params.networkId
          && error instanceof Error && error.message.includes("Invalid InterceptionId")) {
          try {
            await waitFor(() => cancelledReads.has(params.networkId), 1000, "Chrome read cancellation");
            mock.cancelledReads += 1; cancelledReads.delete(params.networkId); return;
          } catch { /* Unproven cancellation remains a failure. */ }
        }
        mock.unexpected += 1;
        try { await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" }); } catch { /* handled */ }
        console.error(`MOCKED_API handler error ${params.request?.method} ${hit.parsed?.pathname}: ${error instanceof Error ? error.message : String(error)}`);
      } finally { mock.pending -= 1; }
    })();
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
}

async function readUi(cdp) {
  return evaluate(cdp, `(() => {
    const snapshotHeading = [...document.querySelectorAll("h3")].find(el => el.textContent === "제출 당시 공고");
    const snapshotParts = [];
    for (let node = snapshotHeading?.nextElementSibling; node && !node.classList.contains("nav-links"); node = node.nextElementSibling) {
      snapshotParts.push(node.textContent || "");
    }
    const submitBtn = document.querySelector("form[aria-labelledby='submission-heading'] button[type='submit']");
    const resumeForm = document.querySelector("form[aria-labelledby='submitted-RESUME']");
    const letterForm = document.querySelector("form[aria-labelledby='submitted-COVER_LETTER']");
    const letterSelect = document.getElementById("letter-COVER_LETTER");
    return {
      href: location.href, body: document.body.innerText || "",
      snapshotText: snapshotParts.join("\\n"),
      dateMax: document.getElementById("submitted-on")?.max ?? null,
      futureOverflow: document.getElementById("submitted-on")?.validity.rangeOverflow === true,
      status: [...document.querySelectorAll("[role='status']")].map((el) => el.textContent || "").join("\\n"),
      alert: [...document.querySelectorAll("[role='alert']")].map((el) => el.textContent || "").join("\\n"),
      submittedOn: document.getElementById("submitted-on")?.value ?? null,
      confirmed: Boolean(document.getElementById("submission-confirmed")?.checked),
      submitDisabled: submitBtn ? submitBtn.disabled : null,
      hasSubmissionForm: Boolean(document.getElementById("submitted-on")),
      hasResumeForm: Boolean(resumeForm), hasLetterForm: Boolean(letterForm),
      documentId: document.getElementById("document-RESUME")?.value ?? null,
      versionId: document.getElementById("version-RESUME")?.value ?? null,
      resumeChecked: Boolean(document.getElementById("submitted-file-RESUME")?.checked),
      letterChecked: Boolean(document.getElementById("submitted-file-COVER_LETTER")?.checked),
      letterId: letterSelect?.value ?? null,
      letterOptions: letterSelect ? [...letterSelect.options].map((opt) => opt.value) : [],
      downloadHref: [...document.querySelectorAll("a")].find((el) => (el.textContent || "").trim() === "다운로드")?.getAttribute("href") ?? null,
      confirmedLink: [...document.querySelectorAll("a")].find((el) => (el.textContent || "").trim() === "확정본 상세")?.getAttribute("href") ?? null,
      answerBox: Boolean(document.getElementById(${JSON.stringify(`answer-${QUESTION_ID}`)})),
      forkBtn: [...document.querySelectorAll("button")].some((el) => (el.textContent || "").includes("새 초안")),
      confirmLetterBtn: [...document.querySelectorAll("button")].some((el) => (el.textContent || "").includes("자기소개서 확정")),
    };
  })()`);
}
async function waitIdle(cdp, predicate, timeoutMs, label) {
  return waitFor(async () => {
    if (mock.pending > 0) return null;
    const ui = await readUi(cdp);
    return predicate(ui) ? ui : null;
  }, timeoutMs, label);
}
async function clickText(cdp, selector, text) {
  const ok = await evaluate(cdp, `(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => (item.textContent || "").trim() === ${JSON.stringify(text)} || (item.textContent || "").includes(${JSON.stringify(text)}));
    if (!el) return false; el.click(); return true;
  })()`);
  if (!ok) throw new Error(`Missing ${selector}: ${text}`);
}
async function setValue(cdp, id, value, proto) {
  const ok = await evaluate(cdp, `(() => {
    const element = document.getElementById(${JSON.stringify(id)});
    const setter = Object.getOwnPropertyDescriptor(window[${JSON.stringify(proto)}].prototype, "value")?.set;
    if (!element || !setter) return false;
    setter.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return element.value === ${JSON.stringify(value)};
  })()`);
  if (!ok) throw new Error(`Could not set #${id}`);
}
async function ensureChecked(cdp, id) {
  await waitForSelector(cdp, `#${id}`);
  if (!(await evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`))) await clickId(cdp, id);
  await waitFor(() => evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`), 5000, `#${id} checked`);
}
function lastMutation(pathname, ok = true) {
  return [...mock.mutations].reverse().find((item) => item.pathname === pathname && item.ok === ok) || null;
}

async function exercise(cdp, pageUrl) {
  await cdp.send("Network.enable"); await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: DATE_FREEZE });
  await enableMocks(cdp);
  const navigated = await cdp.send("Page.navigate", { url: pageUrl });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);

  const initial = await waitIdle(cdp, (ui) => ui.body.includes("준비 중") && ui.body.includes(POSTING.companyName)
    && ui.body.includes(POSTING.postingTitle) && ui.hasSubmissionForm && !ui.hasResumeForm && !ui.hasLetterForm
    && ui.body.includes("실제 제출 서류를 보관하려면 먼저"), 20000, "preparing detail");
  if (initial.hasSubmissionForm && !initial.hasResumeForm) pass("preparing-no-attachment-forms");
  else fail("preparing-no-attachment-forms", JSON.stringify(initial));

  const writesBefore = mock.writes;
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submission-heading'] button[type='submit']")?.click()`);
  await waitIdle(cdp, (ui) => ui.hasSubmissionForm && ui.submitDisabled === true, 5000, "unchecked submit blocked");
  if (mock.writes === writesBefore && (await readUi(cdp)).submitDisabled === true) pass("unchecked-submit-does-not-send");
  else fail("unchecked-submit-does-not-send", `writes=${mock.writes}`);

  await ensureChecked(cdp, "submission-confirmed");
  await setValue(cdp, "submitted-on", FUTURE, "HTMLInputElement");
  await waitIdle(cdp, (ui) => ui.submittedOn === FUTURE && ui.submitDisabled === true, 5000, "future date blocked");
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submission-heading'] button[type='submit']")?.click()`);
  const futureUi = await readUi(cdp);
  if (mock.writes === writesBefore && futureUi.hasSubmissionForm && futureUi.futureOverflow
    && futureUi.dateMax === TODAY && futureUi.submitDisabled) pass("future-date-rejected-by-form");
  else fail("future-date-rejected-by-form", JSON.stringify(await readUi(cdp)));

  await setValue(cdp, "submitted-on", PAST, "HTMLInputElement");
  await waitIdle(cdp, (ui) => ui.submittedOn === PAST && ui.confirmed && ui.submitDisabled === false, 5000, "past date ready");
  await clickText(cdp, "button", "지원 완료로 표시");
  const submitted = await waitIdle(cdp, (ui) => ui.body.includes("지원 완료") && ui.body.includes(`기록된 지원일 · ${PAST}`)
    && ui.body.includes("기록된 지원일") && ui.body.includes("제출 당시 공고") && ui.body.includes(POSTING.jobDescription)
    && ui.body.includes(POSTING.qualifications) && ui.body.includes(POSTING.sourceUrl) && !ui.hasSubmissionForm
    && ui.hasResumeForm && ui.hasLetterForm, 15000, "submitted detail");
  const postSubmit = lastMutation(`/api/applications/${APP_ID}/submission`);
  if (postSubmit?.body?.revision === 0 && postSubmit.body.submittedOn === PAST && mock.revision === 1
    && submitted.body.includes("지원 완료로 기록했습니다") && !submitted.hasSubmissionForm) pass("submission-post-snapshot-ui");
  else fail("submission-post-snapshot-ui", JSON.stringify(postSubmit));
  if (Object.values(POSTING).every(value => submitted.snapshotText.includes(value))
    && Object.values(CURRENT_POSTING).every(value => !submitted.snapshotText.includes(value))
    && submitted.body.includes(CURRENT_POSTING.postingTitle)) pass("submitted-snapshot-distinct-from-current-posting");
  else fail("submitted-snapshot-distinct-from-current-posting", submitted.snapshotText);

  await waitIdle(cdp, (ui) => ui.hasResumeForm && ui.body.includes("합성기본이력서"), 15000, "resume picker");
  await setValue(cdp, "document-RESUME", DOC_ID, "HTMLSelectElement");
  await waitIdle(cdp, (ui) => ui.documentId === DOC_ID && ui.body.includes("버전 1") && ui.body.includes("resume-v1.pdf"), 15000, "versions loaded");
  await setValue(cdp, "version-RESUME", V1_ID, "HTMLSelectElement");
  await waitIdle(cdp, (ui) => ui.versionId === V1_ID, 5000, "older v1 selected");
  await ensureChecked(cdp, "submitted-file-RESUME");
  await setValue(cdp, "version-RESUME", V2_ID, "HTMLSelectElement");
  await waitIdle(cdp, ui => ui.versionId === V2_ID && !ui.resumeChecked, 5000, "version change resets confirmation");
  await setValue(cdp, "version-RESUME", V1_ID, "HTMLSelectElement");
  await waitIdle(cdp, ui => ui.versionId === V1_ID && !ui.resumeChecked, 5000, "older version requires reconfirmation");
  pass("version-change-resets-actual-use-confirmation");
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submitted-RESUME'] button[type='submit']")?.click()`);
  const uncheckedAttach = await waitIdle(cdp, (ui) => ui.alert.includes("실제로 제출한 파일인지") && ui.versionId === V1_ID, 5000, "attach confirm required");
  if (uncheckedAttach.versionId === V1_ID && mock.submitted.length === 0) pass("resume-confirm-required");
  else fail("resume-confirm-required", JSON.stringify(uncheckedAttach));

  await ensureChecked(cdp, "submitted-file-RESUME");
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submitted-RESUME'] button[type='submit']")?.click()`);
  const failedAttach = await waitIdle(cdp, (ui) => ui.alert.includes("제출 서류 입력을 확인해 주세요")
    && ui.versionId === V1_ID && ui.resumeChecked === true && ui.hasResumeForm, 15000, "attach 400 preserves");
  const failedPost = lastMutation(`/api/applications/${APP_ID}/submitted-documents`, false);
  if (failedAttach.versionId === V1_ID && failedAttach.resumeChecked && isUuid(failedPost?.body?.requestId)
    && failedPost.body.documentVersionId === V1_ID) pass("attach-400-preserves-selection");
  else fail("attach-400-preserves-selection", JSON.stringify({ failedAttach, failedPost }));

  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submitted-RESUME'] button[type='submit']")?.click()`);
  const storedResume = await waitIdle(cdp, (ui) => ui.body.includes("합성기본이력서 · 버전 1") && ui.body.includes("resume-v1.pdf")
    && ui.downloadHref === `/api/files/${FILE_V1}` && !ui.hasResumeForm && ui.hasLetterForm, 15000, "resume stored");
  const resumePost = lastMutation(`/api/applications/${APP_ID}/submitted-documents`);
  if (resumePost?.body?.kind === "RESUME" && resumePost.body.documentVersionId === V1_ID
    && resumePost.body.requestId === failedPost?.body?.requestId && exclusive(resumePost.body, "documentVersionId")
    && storedResume.downloadHref === `/api/files/${FILE_V1}` && !storedResume.hasResumeForm) pass("resume-v1-persisted-no-replace");
  else fail("resume-v1-persisted-no-replace", JSON.stringify(resumePost));

  const getsBeforeReload = mock.applicationGets;
  const submittedGetsBefore = mock.submittedGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  const reloaded = await waitIdle(cdp, (ui) => mock.applicationGets > getsBeforeReload && mock.submittedGets > submittedGetsBefore
    && ui.body.includes("지원 완료") && ui.body.includes("합성기본이력서 · 버전 1") && ui.body.includes("resume-v1.pdf")
    && !ui.body.includes("resume-v2.pdf") && ui.downloadHref === `/api/files/${FILE_V1}` && !ui.hasResumeForm, 15000, "reload keeps v1");
  if (reloaded.body.includes("버전 1") && !reloaded.body.includes("resume-v2.pdf")) pass("reload-keeps-recorded-v1");
  else fail("reload-keeps-recorded-v1", JSON.stringify(reloaded));

  await clickText(cdp, "label", "확정한 자기소개서");
  const lettersReady = await waitIdle(cdp, (ui) => ui.letterOptions.includes(CONFIRMED_ID) && !ui.letterOptions.includes(DRAFT_ID)
    && ui.body.includes("작성 중 초안은 고를 수 없습니다"), 15000, "confirmed letters only");
  if (lettersReady.letterOptions.includes(CONFIRMED_ID) && !lettersReady.letterOptions.includes(DRAFT_ID)) pass("draft-letter-filtered-out");
  else fail("draft-letter-filtered-out", JSON.stringify(lettersReady.letterOptions));
  await setValue(cdp, "letter-COVER_LETTER", CONFIRMED_ID, "HTMLSelectElement");
  const beforeUncheckedLetter = mock.writes;
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submitted-COVER_LETTER'] button[type='submit']")?.click()`);
  await waitIdle(cdp, ui => ui.alert.includes("이 확정본을 실제로 사용했는지") && ui.letterId === CONFIRMED_ID, 5000, "letter actual-use check required");
  if (mock.writes === beforeUncheckedLetter && mock.submitted.length === 1) pass("letter-actual-use-confirmation-required");
  else fail("letter-actual-use-confirmation-required", "unchecked letter sent a mutation");
  await ensureChecked(cdp, "submitted-file-COVER_LETTER");
  await evaluate(cdp, `document.querySelector("form[aria-labelledby='submitted-COVER_LETTER'] button[type='submit']")?.click()`);
  const storedLetter = await waitIdle(cdp, (ui) => ui.confirmedLink === `/applications/${APP_ID}/letters/${CONFIRMED_ID}`
    && !ui.hasLetterForm && ui.body.includes("확정한 자기소개서 버전을 실제 제출본으로 보관했습니다"), 15000, "letter stored");
  const letterPost = lastMutation(`/api/applications/${APP_ID}/submitted-documents`);
  if (letterPost?.body?.kind === "COVER_LETTER" && letterPost.body.letterVersionId === CONFIRMED_ID
    && exclusive(letterPost.body, "letterVersionId") && storedLetter.confirmedLink) pass("letter-attach-exclusive-confirmed");
  else fail("letter-attach-exclusive-confirmed", JSON.stringify(letterPost));

  const v1Download = `/api/files/${FILE_V1}`;
  const confirmedHref = `/applications/${APP_ID}/letters/${CONFIRMED_ID}`;
  const reviewUi = await waitFor(async () => {
    if (mock.pending > 0) return null;
    const ui = await evaluate(cdp, `(() => {
      const review = document.getElementById("interview-review");
      const docs = document.querySelector(".interview-documents");
      const posting = document.querySelector(".interview-posting");
      const hrefs = docs ? [...docs.querySelectorAll("a")].map((el) => el.getAttribute("href")) : [];
      return {
        heading: Boolean(review && [...review.querySelectorAll("h1,h2,h3,h4,h5,h6")]
          .some((el) => (el.textContent || "").trim() === "면접 준비")),
        cards: docs ? docs.querySelectorAll(".interview-document").length : 0,
        download: hrefs.includes(${JSON.stringify(v1Download)}),
        letter: hrefs.includes(${JSON.stringify(confirmedHref)}),
        postingText: posting?.textContent || "",
      };
    })()`);
    return ui?.heading && ui.cards === 2 ? ui : null;
  }, 15000, "interview review after both stored");
  if (reviewUi.heading && reviewUi.download && reviewUi.letter && reviewUi.cards === 2
    && Object.values(POSTING).every((value) => reviewUi.postingText.includes(value))) {
    pass("interview-review-stored-documents-and-snapshot");
  } else fail("interview-review-stored-documents-and-snapshot", JSON.stringify(reviewUi));
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  const reviewFits = await evaluate(cdp, `(() => {
    const review = document.getElementById("interview-review");
    return Boolean(review) && review.scrollWidth <= review.clientWidth + 1;
  })()`);
  if (reviewFits) pass("interview-review-mobile-no-overflow");
  else fail("interview-review-mobile-no-overflow", "review container overflow at 375px");
  await cdp.send("Emulation.clearDeviceMetricsOverride");

  await clickText(cdp, "a", "확정본 상세");
  const letterUi = await waitIdle(cdp, (ui) => ui.href.includes(`/letters/${CONFIRMED_ID}`) && ui.body.includes(ANSWER)
    && ui.body.includes(PROMPT) && ui.body.includes("지원 완료") && ui.body.includes("확정본")
    && !ui.answerBox && !ui.forkBtn && !ui.confirmLetterBtn, 15000, "confirmed readonly");
  if (aiLetter) {
    const before = mock.letterGets;
    await cdp.send("Page.reload", { ignoreCache: true });
    const reloadedLetter = await waitIdle(cdp, (ui) => mock.letterGets > before && ui.href.includes(`/letters/${CONFIRMED_ID}`) && ui.body.includes(ANSWER)
      && ui.body.includes(PROMPT) && ui.body.includes("AI 확정본") && ui.body.includes("지원 완료")
      && !ui.answerBox && !ui.forkBtn && !ui.confirmLetterBtn, 15000, "ai confirmed readonly after reload");
    if (reloadedLetter.body.includes("AI 확정본") && reloadedLetter.body.includes(ANSWER)
      && !reloadedLetter.answerBox && !reloadedLetter.forkBtn && !reloadedLetter.confirmLetterBtn) {
      pass("ai-confirmed-letter-readonly-after-reload");
    } else fail("ai-confirmed-letter-readonly-after-reload", JSON.stringify(reloadedLetter));
  } else if (letterUi.body.includes(ANSWER) && !letterUi.answerBox && !letterUi.forkBtn && !letterUi.confirmLetterBtn) {
    pass("confirmed-letter-readonly-submitted-parent");
  } else fail("confirmed-letter-readonly-submitted-parent", JSON.stringify(letterUi));

  await clickText(cdp, "a", "지원 상세");
  const back = await waitIdle(cdp, (ui) => ui.href.endsWith(`/applications/${APP_ID}`) && ui.body.includes("제출 당시 공고")
    && ui.body.includes(POSTING.companyName) && ui.body.includes("합성기본이력서 · 버전 1")
    && ui.body.includes("확정한 자기소개서 버전을 실제 제출본으로 보관했습니다") && !ui.hasResumeForm && !ui.hasLetterForm, 15000, "detail both roles");
  if (back.body.includes("버전 1") && back.body.includes("제출 당시 공고")) pass("detail-retains-both-roles-and-snapshot");
  else fail("detail-retains-both-roles-and-snapshot", JSON.stringify(back));

  const okMutations = mock.mutations.filter((item) => item.ok);
  const paths = okMutations.map((item) => `${item.method} ${item.pathname}`);
  const expected = [
    `POST /api/applications/${APP_ID}/submission`,
    `POST /api/applications/${APP_ID}/submitted-documents`,
    `POST /api/applications/${APP_ID}/submitted-documents`,
  ];
  const forbidden = mock.mutations.some((item) => item.pathname.includes("/files") || item.pathname.includes("letter-generations")
    || item.pathname.includes("/fork") || item.pathname.includes("/answers"));
  if (JSON.stringify(paths) === JSON.stringify(expected) && !forbidden && mock.unexpected === 0 && mock.writes === 4) {
    pass("only-expected-mutations");
  } else fail("only-expected-mutations", JSON.stringify({ paths, unexpected: mock.unexpected, writes: mock.writes }));
}

async function main() {
  if (options.help) { console.log(usage()); return; }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");
  if (!options.url) options.url = `http://localhost:3000/applications/${APP_ID}`;
  console.log("SCOPE synthetic in-memory API fixtures only. Not actual Google login, API, DB, or site submission.");
  const pageUrl = assertLocalhostUrl(options.url);
  const browserPath = resolveBrowser(options.browser);
  const profileDir = createOwnedProfile(PROFILE_PREFIX);
  let child; let cdp;
  try {
    child = launchChrome(browserPath, profileDir);
    child.once("error", (error) => { console.error(`Chrome launch failed: ${error.message}`); });
    const port = await readDevToolsActivePort(profileDir);
    const socket = await connectWebSocket(await discoverPageSocket(port));
    cdp = new CdpClient(socket);
    await exercise(cdp, pageUrl);
  } finally {
    await stopChrome(child, cdp);
    await removeOwnedProfile(profileDir, PROFILE_PREFIX);
  }
  console.log(`PASS ${counters.pass}`);
  console.log(`FAIL ${counters.fail}`);
  console.log(`CANCELLED_READS ${mock.cancelledReads} (matched Chrome cancellation events only)`);
  if (counters.fail > 0 || mock.unexpected > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    counters.fail += 1;
    console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
    console.log(`PASS ${counters.pass}`);
    console.log(`FAIL ${counters.fail}`);
    process.exitCode = 1;
  });
}
