#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, clickId, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome,
  waitFor, waitForSelector,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "letter-workflow-browser-";
const APP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const QUESTION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LETTER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DEFAULT_URL = `http://localhost:3000/applications/${APP_ID}/preparation`;
const STAMP = "2026-12-28T01:00:00Z";
const CONFIRMED_AT = "2026-12-28T02:00:00Z";
const PROMPT = "지원 동기를 작성해 주세요.";
const DRAFT_ANSWER = "합성 중간 답변입니다.";
const FINAL_ANSWER = "합성 최종 확정 답변입니다.";
const OVER_LIMIT = "가".repeat(501);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLIPBOARD_MOCK = `(() => {
  window.__clip = { texts: [], fail: false };
  const clipboard = {
    writeText: async (text) => {
      if (window.__clip.fail) throw new Error("clipboard denied");
      window.__clip.texts.push(String(text));
    },
  };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
})();`;

const counters = { pass: 0, fail: 0 };
const mock = {
  pending: 0, unexpected: 0, writes: 0, mutations: [], letterGets: 0, cancelledReads: 0,
  prepRevision: 0, questionConfirmed: false,
  letter: null, answerFailOnce: false,
};

function usage() {
  return [
    "Usage: node scripts/check-letter-workflow-browser.mjs [--url URL] [--browser PATH]",
    "  --url       localhost preparation URL (default http://localhost:3000/applications/<id>/preparation)",
    "  --browser   Chrome executable path",
    "Synthetic in-memory API fixtures only. Not actual Google/DB/provider/site submission.",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { url: DEFAULT_URL, browser: "" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") { options.help = true; continue; }
    if (arg === "--url" || arg === "--browser") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} requires a value`);
      options[arg.slice(2)] = value;
      i += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function pass(name) { counters.pass += 1; console.log(`PASS ${name}`); }
function fail(name, detail) { counters.fail += 1; console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
function isUuid(value) { return typeof value === "string" && UUID_RE.test(value); }

function json(status, body) {
  return {
    status,
    headers: [
      { name: "Content-Type", value: "application/json; charset=utf-8" },
      { name: "Cache-Control", value: "no-store" },
    ],
    body: Buffer.from(JSON.stringify(body), "utf8").toString("base64"),
  };
}

function applicationView() {
  return {
    id: APP_ID, companyName: "합성회사", postingTitle: "백엔드 개발자",
    deadline: { kind: "OPEN", date: null, closesAt: null },
    submissionStatus: "PREPARING", submittedOn: null, revision: 0,
    sourceUrl: null, jobDescription: "서버 개발", qualifications: "Java", memo: null, submittedPosting: null,
  };
}

function preparationView() {
  return {
    applicationId: APP_ID, submissionStatus: "PREPARING", revision: mock.prepRevision,
    automaticExtractionAvailable: false, captures: [],
    questions: [{
      id: QUESTION_ID, position: 1, prompt: PROMPT, limitValue: 500,
      limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", confirmed: mock.questionConfirmed,
    }],
  };
}

function letterView() {
  const letter = mock.letter;
  return {
    id: LETTER_ID, applicationId: APP_ID, origin: "MANUAL", status: letter.status,
    revision: letter.revision, preparationRevision: 1, confirmedAt: letter.confirmedAt,
    parentLetterId: null, posting: {
      companyName: "합성회사", postingTitle: "백엔드 개발자", sourceUrl: null,
      jobDescription: "서버 개발", qualifications: "Java",
    },
    inputs: [],
    answers: [{
      questionId: QUESTION_ID, position: 1, prompt: PROMPT, limitValue: 500,
      limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", text: letter.text,
    }],
    createdAt: STAMP, updatedAt: letter.updatedAt,
  };
}

function letterSummaryPage(page, size) {
  const items = mock.letter ? [{
    id: LETTER_ID, applicationId: APP_ID, origin: "MANUAL", status: mock.letter.status,
    revision: mock.letter.revision, preparationRevision: 1, confirmedAt: mock.letter.confirmedAt,
    parentLetterId: null, questionCount: 1, inputCount: 0, createdAt: STAMP, updatedAt: mock.letter.updatedAt,
  }] : [];
  return { items, page, size, totalElements: items.length, totalPages: items.length ? 1 : 0 };
}

function classifyUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
    if (!local) return { kind: "external", parsed };
    if (parsed.pathname.startsWith("/api/")) return { kind: "api", parsed };
    return { kind: "page", parsed };
  } catch {
    return { kind: "external", parsed: null };
  }
}

async function readBody(cdp, params) {
  if (typeof params.request?.postData === "string") return params.request.postData;
  try {
    if (!params.networkId) throw new Error("Missing network request ID");
    const result = await cdp.send("Network.getRequestPostData", { requestId: params.networkId });
    return typeof result.postData === "string" ? result.postData : "";
  } catch {
    return "";
  }
}

async function fulfill(cdp, requestId, response) {
  await cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: response.status, responseHeaders: response.headers, body: response.body,
  });
}

async function rejectApi(cdp, requestId, status, body) {
  mock.unexpected += 1;
  console.error(`UNEXPECTED_API ${body.code}`);
  await fulfill(cdp, requestId, json(status, body));
}

function parseJson(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

function sameAnswers(answers, text) {
  return Array.isArray(answers) && answers.length === 1
    && answers[0]?.questionId === QUESTION_ID && answers[0]?.text === text;
}

async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  const requestId = params.requestId;
  if (method === "GET" || method === "HEAD") {
    if (pathname === "/api/auth/status") return fulfill(cdp, requestId, json(200, { googleConfigured: true }));
    if (pathname === "/api/auth/session") return fulfill(cdp, requestId, json(200, { authenticated: true, displayName: "합성사용자" }));
    if (pathname === "/api/auth/csrf") return fulfill(cdp, requestId, json(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
    if (pathname === `/api/applications/${APP_ID}`) return fulfill(cdp, requestId, json(200, applicationView()));
    if (pathname === `/api/applications/${APP_ID}/preparation`) return fulfill(cdp, requestId, json(200, preparationView()));
    if (pathname === `/api/applications/${APP_ID}/letters`) {
      const page = Number(parsed.searchParams.get("page") || "0");
      const size = Number(parsed.searchParams.get("size") || "20");
      return fulfill(cdp, requestId, json(200, letterSummaryPage(page, size)));
    }
    if (pathname === `/api/applications/${APP_ID}/letters/${LETTER_ID}` && mock.letter) {
      mock.letterGets += 1;
      return fulfill(cdp, requestId, json(200, letterView()));
    }
    console.error(`UNEXPECTED_GET ${pathname}`);
    return rejectApi(cdp, requestId, 404, { code: "NOT_FOUND" });
  }

  mock.writes += 1;
  const body = parseJson(await readBody(cdp, params));
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/preparation/questions`) {
    const question = body?.questions?.[0];
    if (body?.revision !== 0 || !Array.isArray(body.questions) || body.questions.length !== 1
      || question?.id !== QUESTION_ID || question.prompt !== PROMPT || question.limitValue !== 500
      || question.limitUnit !== "CHARACTERS" || question.spacePolicy !== "INCLUDED" || question.confirmed !== true) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_PREPARATION" });
    }
    mock.mutations.push({ method, pathname, body });
    mock.prepRevision = 1;
    mock.questionConfirmed = true;
    return fulfill(cdp, requestId, json(200, preparationView()));
  }
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/letters`) {
    if (!isUuid(body?.requestId) || body.preparationRevision !== 1 || mock.prepRevision !== 1 || !mock.questionConfirmed) {
      return rejectApi(cdp, requestId, 409, { code: "QUESTIONS_NOT_CONFIRMED" });
    }
    mock.mutations.push({ method, pathname, body });
    mock.letter = { status: "DRAFT", revision: 0, text: "", confirmedAt: null, updatedAt: STAMP };
    return fulfill(cdp, requestId, json(201, letterView()));
  }
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/letters/${LETTER_ID}/answers`) {
    mock.mutations.push({ method, pathname, body });
    if (mock.answerFailOnce) {
      mock.answerFailOnce = false;
      return fulfill(cdp, requestId, json(400, { code: "INVALID_LETTER", detail: "답변을 저장하지 못했습니다." }));
    }
    if (!mock.letter || mock.letter.status !== "DRAFT" || body?.revision !== mock.letter.revision
      || !Array.isArray(body.answers) || body.answers.length !== 1 || body.answers[0]?.questionId !== QUESTION_ID
      || typeof body.answers[0]?.text !== "string") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_LETTER" });
    }
    mock.letter.text = body.answers[0].text;
    mock.letter.revision += 1;
    mock.letter.updatedAt = STAMP;
    return fulfill(cdp, requestId, json(200, letterView()));
  }
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/letters/${LETTER_ID}/confirmation`) {
    if (!mock.letter || mock.letter.status !== "DRAFT" || body?.revision !== mock.letter.revision
      || body.reviewed !== true || "siteLimitsReviewed" in body || !sameAnswers(body.answers, FINAL_ANSWER)) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_LETTER" });
    }
    mock.mutations.push({ method, pathname, body });
    mock.letter.status = "CONFIRMED";
    mock.letter.revision += 1;
    mock.letter.text = FINAL_ANSWER;
    mock.letter.confirmedAt = CONFIRMED_AT;
    mock.letter.updatedAt = CONFIRMED_AT;
    return fulfill(cdp, requestId, json(200, letterView()));
  }
  mock.unexpected += 1;
  await cdp.send("Fetch.failRequest", { requestId, errorReason: "Failed" });
}

async function enableMocks(cdp) {
  const cancelledReads = new Set();
  cdp.on((message) => {
    if (message.method === "Network.loadingFailed" && message.params.canceled === true) {
      cancelledReads.add(message.params.requestId);
      return;
    }
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    const hit = classifyUrl(params.request?.url || "");
    mock.pending += 1;
    void (async () => {
      try {
        if (hit.kind === "page") {
          await cdp.send("Fetch.continueRequest", { requestId: params.requestId });
          return;
        }
        if (hit.kind !== "api" || !hit.parsed) {
          console.error(`UNEXPECTED_EXTERNAL ${hit.parsed?.pathname ?? "invalid-url"}`);
          mock.unexpected += 1;
          await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
          return;
        }
        await handleApi(cdp, params, hit.parsed);
      } catch (error) {
        // React cleanup or navigation can abort a paused GET. Require Chrome's
        // matching cancellation event; mutation errors are never ignored.
        if (["GET", "HEAD"].includes(params.request?.method) && params.networkId
          && error instanceof Error && error.message.includes("Invalid InterceptionId")) {
          try {
            await waitFor(() => cancelledReads.has(params.networkId), 1000, "Chrome read cancellation");
            mock.cancelledReads += 1;
            cancelledReads.delete(params.networkId);
            return;
          } catch { /* Unproven cancellation remains a failure. */ }
        }
        mock.unexpected += 1;
        try { await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" }); } catch { /* handled */ }
        console.error(`MOCKED_API handler error ${params.request?.method} ${hit.parsed?.pathname}: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        mock.pending -= 1;
      }
    })();
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
}

async function readUi(cdp) {
  return evaluate(cdp, `(() => {
    const confirmBtn = [...document.querySelectorAll("button")].find((el) => (el.textContent || "").includes("자기소개서 확정") || (el.textContent || "").includes("다시 확정"));
    const createBtn = [...document.querySelectorAll("button")].find((el) => (el.textContent || "").includes("직접 작성 초안 만들기") || (el.textContent || "").includes("다시 만들기"));
    return {
      href: location.href,
      body: document.body.innerText || "",
      status: [...document.querySelectorAll("[role='status']")].map((el) => el.textContent || "").join("\\n"),
      alert: [...document.querySelectorAll("[role='alert']")].map((el) => el.textContent || "").join("\\n"),
      confirmed: document.querySelector("fieldset.question-card")?.getAttribute("data-confirmed") ?? null,
      hasQuestionCheckbox: Boolean(document.getElementById(${JSON.stringify(`confirmed-${QUESTION_ID}`)})),
      promptSummary: document.getElementById(${JSON.stringify(`prompt-summary-${QUESTION_ID}`)})?.textContent ?? null,
      prompt: document.getElementById(${JSON.stringify(`prompt-${QUESTION_ID}`)})?.value ?? null,
      answer: document.getElementById(${JSON.stringify(`answer-${QUESTION_ID}`)})?.value ?? null,
      reviewed: Boolean(document.getElementById("letter-reviewed")?.checked),
      siteLimits: Boolean(document.getElementById("letter-site-limits")),
      confirmDisabled: confirmBtn ? confirmBtn.disabled : null,
      createDisabled: createBtn ? createBtn.disabled : null,
      fallback: document.getElementById("copy-fallback")?.value ?? null,
      fallbackReadonly: document.getElementById("copy-fallback")?.readOnly === true,
      copyButtons: [...document.querySelectorAll("button")].filter(el => ["전체 복사", "이 문항 답변 복사"].includes((el.textContent || "").trim())).length,
      clip: window.__clip ? { texts: [...window.__clip.texts], fail: window.__clip.fail } : null,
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

async function clickLink(cdp, text) {
  const ok = await evaluate(cdp, `(() => {
    const link = [...document.querySelectorAll("a")].find((el) => (el.textContent || "").trim() === ${JSON.stringify(text)});
    if (!link) return false;
    link.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Missing link: ${text}`);
}

async function clickButton(cdp, text) {
  const ok = await evaluate(cdp, `(() => {
    const button = [...document.querySelectorAll("button")].find((el) => (el.textContent || "").trim() === ${JSON.stringify(text)});
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Could not click enabled button: ${text}`);
}

async function setTextarea(cdp, id, text) {
  const ok = await evaluate(cdp, `(() => {
    const element = document.getElementById(${JSON.stringify(id)});
    if (!element) return false;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
    if (!setter) return false;
    setter.call(element, ${JSON.stringify(text)});
    element.dispatchEvent(new Event("input", { bubbles: true }));
    return element.value === ${JSON.stringify(text)};
  })()`);
  if (!ok) throw new Error(`Could not set textarea #${id}`);
}

async function ensureChecked(cdp, id) {
  await waitForSelector(cdp, `#${id}`);
  const checked = await evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`);
  if (!checked) await clickId(cdp, id);
  await waitFor(() => evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`), 5000, `#${id} checked`);
}

function lastMutation(pathname) {
  return [...mock.mutations].reverse().find((item) => item.pathname === pathname) || null;
}

async function exercise(cdp, pageUrl) {
  await cdp.send("Network.enable");
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: CLIPBOARD_MOCK });
  await enableMocks(cdp);
  const navigated = await cdp.send("Page.navigate", { url: pageUrl });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);

  await waitIdle(cdp, (ui) => ui.body.includes("준비 중") && ui.body.includes("준비 저장 번호 0")
    && ui.promptSummary === PROMPT && ui.prompt === null && ui.confirmed === "false"
    && ui.hasQuestionCheckbox === false && ui.body.includes("합성사용자"), 20000, "preparation loaded");
  pass("preparation-unconfirmed-question");
  if ((await readUi(cdp)).hasQuestionCheckbox === false) pass("preparation-question-no-checkbox");
  else fail("preparation-question-no-checkbox", "preparation question checkbox still present");

  await clickLink(cdp, "자기소개서 초안");
  const blocked = await waitIdle(cdp, (ui) => ui.href.includes("/letters") && ui.createDisabled === true
    && ui.body.includes("모든 문항을 확인한 뒤에만"), 15000, "create disabled");
  if (blocked.createDisabled === true) pass("create-disabled-before-confirm");
  else fail("create-disabled-before-confirm", JSON.stringify(blocked));
  await clickLink(cdp, "지원 준비");
  await waitIdle(cdp, (ui) => ui.href.includes("/preparation") && ui.promptSummary === PROMPT
    && ui.prompt === null && ui.confirmed === "false" && ui.hasQuestionCheckbox === false, 15000, "back to preparation");

  await clickButton(cdp, "수정하기");
  const editing = await waitIdle(cdp, (ui) => ui.prompt === PROMPT && ui.promptSummary === null
    && ui.confirmed === "false" && ui.hasQuestionCheckbox === false, 5000, "question edit opens");
  if (editing.prompt === PROMPT && editing.hasQuestionCheckbox === false) pass("preparation-question-edit-opens");
  else fail("preparation-question-edit-opens", JSON.stringify(editing));
  await clickButton(cdp, "문항 저장");
  const savedPrep = await waitIdle(cdp, (ui) => ui.status.includes("문항을 저장했습니다") && ui.body.includes("준비 저장 번호 1")
    && ui.confirmed === "true" && ui.promptSummary === PROMPT && ui.prompt === null
    && ui.hasQuestionCheckbox === false, 15000, "question save success");
  const putQuestions = lastMutation(`/api/applications/${APP_ID}/preparation/questions`);
  if (putQuestions?.body?.revision === 0 && putQuestions.body.questions?.[0]?.confirmed === true
    && mock.prepRevision === 1 && savedPrep.confirmed === "true" && savedPrep.promptSummary === PROMPT
    && savedPrep.prompt === null) pass("question-confirm-put-revision1");
  else fail("question-confirm-put-revision1", JSON.stringify(putQuestions));

  await clickLink(cdp, "자기소개서 초안");
  await waitIdle(cdp, (ui) => ui.href.includes("/letters") && ui.createDisabled === false
    && ui.body.includes("준비 저장 번호 1"), 15000, "create enabled");
  await clickButton(cdp, "직접 작성 초안 만들기");
  await waitIdle(cdp, (ui) => ui.href.includes(`/letters/${LETTER_ID}`) && ui.answer === ""
    && ui.body.includes("직접 작성 초안") && ui.body.includes("준비 중"), 15000, "draft detail");
  const created = lastMutation(`/api/applications/${APP_ID}/letters`);
  if (isUuid(created?.body?.requestId) && created.body.preparationRevision === 1) pass("manual-draft-post-and-navigate");
  else fail("manual-draft-post-and-navigate", JSON.stringify(created));
  if ((await readUi(cdp)).copyButtons !== 0) throw new Error("Unconfirmed draft exposes confirmed copy action");
  pass("draft-does-not-offer-confirmed-copy");

  await setTextarea(cdp, `answer-${QUESTION_ID}`, DRAFT_ANSWER);
  await waitIdle(cdp, (ui) => ui.answer === DRAFT_ANSWER, 5000, "draft answer typed");
  await waitIdle(cdp, ui => ui.body.includes(`${[...DRAFT_ANSWER].length} / 500자`)
    && ui.body.includes(`${500 - [...DRAFT_ANSWER].length}자 남음`), 5000, "live answer count");
  pass("live-count-before-save");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  if (!await evaluate(cdp, "document.documentElement.scrollWidth <= innerWidth + 1")) throw new Error("Editor overflow");
  pass("mobile-editor-width");
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  await clickButton(cdp, "답변 중간 저장");
  await waitIdle(cdp, (ui) => ui.status.includes("답변을 중간 저장했습니다") && ui.answer === DRAFT_ANSWER
    && ui.body.includes("저장 번호 1"), 15000, "answer saved");
  const putAnswers = lastMutation(`/api/applications/${APP_ID}/letters/${LETTER_ID}/answers`);
  if (putAnswers?.body?.revision === 0 && sameAnswers(putAnswers.body.answers, DRAFT_ANSWER)) pass("answer-save-put-revision0");
  else fail("answer-save-put-revision0", JSON.stringify(putAnswers));
  const draftGetsBeforeReload = mock.letterGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitIdle(cdp, ui => mock.letterGets > draftGetsBeforeReload && ui.answer === DRAFT_ANSWER && ui.body.includes("저장 번호 1")
    && ui.body.includes("합성사용자"), 15000, "saved draft reload");
  pass("intermediate-answer-survives-reload");

  mock.answerFailOnce = true;
  await setTextarea(cdp, `answer-${QUESTION_ID}`, `${DRAFT_ANSWER} 보존`);
  await clickButton(cdp, "답변 중간 저장");
  const kept = await waitIdle(cdp, (ui) => (ui.alert.includes("작성 중인 답변은 유지") || ui.status.includes("작성 중인 답변은 유지"))
    && ui.answer === `${DRAFT_ANSWER} 보존`, 15000, "save 400 preserves text");
  if (kept.answer === `${DRAFT_ANSWER} 보존`) pass("answer-save-400-preserves-text");
  else fail("answer-save-400-preserves-text", JSON.stringify(kept));

  const afterSave = await readUi(cdp);
  if (afterSave.confirmDisabled === true) pass("confirm-disabled-without-checks");
  else fail("confirm-disabled-without-checks", JSON.stringify(afterSave));

  await ensureChecked(cdp, "letter-reviewed");
  if ((await readUi(cdp)).confirmDisabled !== false || afterSave.siteLimits) throw new Error("Expected one answer review");
  pass("single-answer-review-enables-confirmation");
  await setTextarea(cdp, `answer-${QUESTION_ID}`, `${DRAFT_ANSWER} 수정`);
  const reset = await waitIdle(cdp, (ui) => ui.reviewed === false && ui.siteLimits === false && ui.confirmDisabled === true, 5000, "checks reset");
  if (!reset.reviewed && !reset.siteLimits) pass("edit-resets-confirm-checks");
  else fail("edit-resets-confirm-checks", JSON.stringify(reset));

  await setTextarea(cdp, `answer-${QUESTION_ID}`, OVER_LIMIT);
  await ensureChecked(cdp, "letter-reviewed");
  const over = await waitIdle(cdp, (ui) => ui.confirmDisabled === true && ui.body.includes("제한 초과"), 5000, "overlimit blocks");
  if (over.confirmDisabled === true) pass("overlimit-blocks-confirm");
  else fail("overlimit-blocks-confirm", JSON.stringify(over));

  await setTextarea(cdp, `answer-${QUESTION_ID}`, "   ");
  await ensureChecked(cdp, "letter-reviewed");
  const blank = await waitIdle(cdp, (ui) => ui.confirmDisabled === true, 5000, "blank blocks");
  if (blank.confirmDisabled === true) pass("blank-blocks-confirm");
  else fail("blank-blocks-confirm", JSON.stringify(blank));

  await setTextarea(cdp, `answer-${QUESTION_ID}`, FINAL_ANSWER);
  await ensureChecked(cdp, "letter-reviewed");
  await waitIdle(cdp, (ui) => ui.confirmDisabled === false && ui.answer === FINAL_ANSWER, 5000, "confirm enabled");
  await clickButton(cdp, "자기소개서 확정");
  const confirmed = await waitIdle(cdp, (ui) => ui.status.includes("자기소개서를 확정했습니다") && ui.body.includes("확정본")
    && ui.body.includes("저장 번호 2") && ui.body.includes(FINAL_ANSWER) && ui.body.includes("준비 중")
    && ui.answer === null, 15000, "confirmed readonly");
  const postConfirm = lastMutation(`/api/applications/${APP_ID}/letters/${LETTER_ID}/confirmation`);
  if (postConfirm?.body?.revision === 1 && postConfirm.body.reviewed === true && !("siteLimitsReviewed" in postConfirm.body)
    && sameAnswers(postConfirm.body.answers, FINAL_ANSWER) && mock.letter?.status === "CONFIRMED"
    && mock.letter.revision === 2 && mock.letter.confirmedAt === CONFIRMED_AT && confirmed.body.includes("준비 중")) {
    pass("confirmation-readonly-parent-preparing");
  } else fail("confirmation-readonly-parent-preparing", JSON.stringify(postConfirm));

  await clickButton(cdp, "전체 복사");
  const allCopy = `${PROMPT}\n${FINAL_ANSWER}`;
  const copiedAll = await waitIdle(cdp, (ui) => ui.status.includes("확정본을 복사했습니다") && ui.clip?.texts?.includes(allCopy), 5000, "all copy");
  if (copiedAll.clip.texts.at(-1) === allCopy) pass("all-copy-exact-prompt-answer");
  else fail("all-copy-exact-prompt-answer", JSON.stringify(copiedAll.clip));

  await clickButton(cdp, "이 문항 답변 복사");
  const copiedOne = await waitIdle(cdp, (ui) => ui.clip?.texts?.at(-1) === FINAL_ANSWER, 5000, "question copy");
  if (copiedOne.clip.texts.at(-1) === FINAL_ANSWER && copiedOne.body.includes("준비 중")) pass("question-copy-same-answer");
  else fail("question-copy-same-answer", JSON.stringify(copiedOne.clip));

  await evaluate(cdp, "window.__clip.fail = true");
  await clickButton(cdp, "전체 복사");
  const fallback = await waitIdle(cdp, (ui) => ui.alert.includes("클립보드에 복사하지 못했습니다") && ui.fallback === allCopy, 5000, "clipboard fallback");
  if (fallback.fallback === allCopy && fallback.fallbackReadonly) pass("clipboard-failure-readonly-fallback");
  else fail("clipboard-failure-readonly-fallback", JSON.stringify(fallback));

  const letterGetsBeforeReload = mock.letterGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  const reloaded = await waitIdle(cdp, (ui) => mock.letterGets > letterGetsBeforeReload && ui.body.includes("확정본")
    && ui.body.includes(FINAL_ANSWER) && ui.body.includes(`확정 시각 ${CONFIRMED_AT}`) && ui.body.includes("준비 중")
    && ui.answer === null, 15000, "reload confirmed");
  if (reloaded.body.includes(FINAL_ANSWER) && mock.letter.status === "CONFIRMED") pass("reload-saved-confirmed-view");
  else fail("reload-saved-confirmed-view", JSON.stringify({ status: mock.letter?.status }));

  const paths = mock.mutations.map((item) => `${item.method} ${item.pathname}`);
  const expected = [
    `PUT /api/applications/${APP_ID}/preparation/questions`,
    `POST /api/applications/${APP_ID}/letters`,
    `PUT /api/applications/${APP_ID}/letters/${LETTER_ID}/answers`,
    `PUT /api/applications/${APP_ID}/letters/${LETTER_ID}/answers`,
    `POST /api/applications/${APP_ID}/letters/${LETTER_ID}/confirmation`,
  ];
  const forbidden = paths.some((item) => item.includes("/submission") || item.includes("letter-generations") || item.includes("/fork"));
  if (JSON.stringify(paths) === JSON.stringify(expected) && !forbidden && mock.unexpected === 0) {
    pass("only-expected-mutations");
  } else fail("only-expected-mutations", JSON.stringify({ paths, unexpected: mock.unexpected, writes: mock.writes }));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(usage()); return; }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");
  console.log("SCOPE synthetic in-memory API fixtures only. Not actual Google login, DB, provider, clipboard OS, or site submission.");
  const pageUrl = assertLocalhostUrl(options.url);
  const browserPath = resolveBrowser(options.browser);
  const profileDir = createOwnedProfile(PROFILE_PREFIX);
  let child;
  let cdp;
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
