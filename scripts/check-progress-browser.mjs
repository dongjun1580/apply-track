#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome,
  waitFor,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "progress-browser-";
const APP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STAGE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DEFAULT_URL = `http://localhost:3000/applications/${APP_ID}/progress`;
const STAMP = "2026-12-28T01:00:00Z";
const UPDATED = "2026-12-28T02:00:00Z";
const HIDDEN_AT = "2026-12-28T03:00:00Z";
const TITLE = "1차 면접";
const TITLE_EDIT = "1차 면접 결과 확인";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ["RECEIPT", "DOCUMENT", "TEST", "INTERVIEW", "OTHER"];
const RESULTS = ["UNKNOWN", "PASSED", "FAILED"];
const OVERALL = ["IN_PROGRESS", "FINAL_PASSED", "FINAL_FAILED", "WITHDRAWN"];

const counters = { pass: 0, fail: 0 };
const mock = {
  pending: 0, unexpected: 0, writes: 0, mutations: [], cancelledReads: 0,
  progressGets: 0, stagesGets: 0, titleFailOnce: true,
  submissionStatus: "PREPARING", overallStatus: "IN_PROGRESS", overallRevision: 0, overallUpdatedAt: null,
  stage: null,
};

function usage() {
  return [
    "Usage: node scripts/check-progress-browser.mjs [--url URL] [--browser PATH]",
    "  --url       localhost progress URL (default http://localhost:3000/applications/<id>/progress)",
    "  --browser   Chrome executable path",
    "Synthetic in-memory API fixtures only. Not actual Google login, DB, or backend writes.",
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
      options[arg.slice(2)] = value; i += 1; continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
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
function empty204() {
  return { status: 204, headers: [{ name: "Cache-Control", value: "no-store" }], body: "" };
}
function progressView() {
  return {
    applicationId: APP_ID, companyName: targetCompany, postingTitle: targetTitle, submissionStatus: mock.submissionStatus, overallStatus: mock.overallStatus,
    revision: mock.overallRevision, updatedAt: mock.overallUpdatedAt,
  };
}
function stageView() {
  const stage = mock.stage;
  return {
    id: STAGE_ID, applicationId: APP_ID, kind: stage.kind, title: stage.title, result: stage.result,
    position: 1, revision: stage.revision, hiddenAt: stage.hiddenAt, createdAt: STAMP, updatedAt: stage.updatedAt,
  };
}
function stagePage(page, size) {
  const items = mock.stage && mock.stage.hiddenAt === null ? [stageView()] : [];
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
function csrfOk(params) {
  const headers = params.request?.headers || {};
  const token = headers["X-CSRF-TOKEN"] || headers["x-csrf-token"];
  return token === "synthetic-csrf";
}
function exactKeys(body, keys) {
  return body && typeof body === "object" && Object.keys(body).sort().join() === [...keys].sort().join();
}
function noQuery(parsed) { return [...parsed.searchParams.keys()].length === 0; }

const demo = { connected: false, lastSuccessAt: null, failed: false, messages: [] };
async function demoApi(cdp, params, path, method) {
  const { requestId } = params;
  if (path === "/api/mail-demo" && method === "GET") return fulfill(cdp, requestId, json(200, demo));
  if (method !== "POST" || !csrfOk(params) || params.request.postData) {
    return rejectApi(cdp, requestId, 400, { code: "DEMO_REQUEST" });
  }
  switch (path) {
    case "/api/mail-demo/connect":
      demo.connected = true;
      demo.lastSuccessAt = STAMP;
      demo.messages = ["PASSED", "FAILED", "LOOKUP", "UNKNOWN"].map((result, i) => ({
        id: String(i+1), result, subject: "예시 " + (i+1), status: "PENDING",
      }));
      break;
    case "/api/mail-demo/messages/1/review": demo.messages[0].status = "REVIEWED"; break;
    case "/api/mail-demo/messages/2/ignore": demo.messages[1].status = "IGNORED"; break;
    case "/api/mail-demo/fail": demo.failed = true; break;
    case "/api/mail-demo/sync": demo.failed = false; demo.lastSuccessAt = UPDATED; break;
    case "/api/mail-demo/disconnect": Object.assign(demo, { connected: false, lastSuccessAt: null, messages: [], failed: false }); break;
    default: return rejectApi(cdp, requestId, 404, { code: "DEMO_ACTION" });
  }
  return fulfill(cdp, requestId, json(200, demo));
}

const OTHER_APP_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const targetCompany = "예시기업";
const targetTitle = "백엔드 " + "PlatformEngineering".repeat(5);
let companyCalls = 0;
let unlinkCalls = 0;
const gmail = {lastSuccessAt:STAMP,failed:false,hasMore:false,messages:[
  {id:"m1",subject:"지원 연결 테스트",result:"PASSED",applicationId:null,ignored:false},
]};
async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  const requestId = params.requestId;
  if (pathname === "/api/gmail/company/" + APP_ID && method === "POST" && csrfOk(params)
      && !params.request.postData && !parsed.search) {
    companyCalls++;
    if (companyCalls === 1) return fulfill(cdp,requestId,json(422,{}));
    if (companyCalls > 2 && !gmail.messages.some((item) => item.id === "m2")) {
      gmail.messages.push({id:"m2",subject:"다른 지원 연결 메일",result:"PASSED",
        applicationId:OTHER_APP_ID,ignored:false});
    }
    return fulfill(cdp,requestId,json(200,{inbox:gmail,ids:companyCalls === 2 ? [] : ["m1"],more:companyCalls > 2}));
  }
  if (pathname === "/api/gmail/inbox" && method === "GET") return fulfill(cdp, requestId, json(200,gmail));
  if (pathname === `/api/gmail/messages/m1/link/${APP_ID}` && method === "POST" && csrfOk(params) && !params.request.postData) {
    gmail.messages[0].applicationId = APP_ID;
    return fulfill(cdp,requestId,json(200,gmail));
  }
  if (pathname === `/api/gmail/messages/m1/unlink/${APP_ID}` && method === "POST" && csrfOk(params)
      && !params.request.postData && noQuery(parsed)) {
    unlinkCalls++;
    if (gmail.messages[0].applicationId !== APP_ID) return fulfill(cdp,requestId,json(409,{}));
    gmail.messages[0].applicationId = null;
    return fulfill(cdp,requestId,json(200,gmail));
  }
  if (pathname.startsWith("/api/mail-demo") && noQuery(parsed)) return demoApi(cdp, params, pathname, method);
  if (method === "GET" || method === "HEAD") {
    if (pathname === "/api/auth/status" && noQuery(parsed)) return fulfill(cdp, requestId, json(200, { googleConfigured: true }));
    if (pathname === "/api/auth/session" && noQuery(parsed)) {
      return fulfill(cdp, requestId, json(200, { authenticated: true, displayName: "합성사용자" }));
    }
    if (pathname === "/api/auth/csrf" && noQuery(parsed)) {
      return fulfill(cdp, requestId, json(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
    }
    if (pathname === `/api/applications/${APP_ID}/progress` && noQuery(parsed)) {
      mock.progressGets += 1;
      return fulfill(cdp, requestId, json(200, progressView()));
    }
    if (pathname === `/api/applications/${APP_ID}/stages`) {
      const keys = [...parsed.searchParams.keys()];
      if (keys.length !== 2 || parsed.searchParams.get("page") !== "0" || parsed.searchParams.get("size") !== "20") {
        return rejectApi(cdp, requestId, 400, { code: "INVALID_STAGE" });
      }
      mock.stagesGets += 1;
      return fulfill(cdp, requestId, json(200, stagePage(0, 20)));
    }
    console.error(`UNEXPECTED_GET ${pathname}${parsed.search}`);
    return rejectApi(cdp, requestId, 404, { code: "NOT_FOUND" });
  }

  mock.writes += 1;
  if (!csrfOk(params)) return rejectApi(cdp, requestId, 403, { code: "CSRF" });
  const body = parseJson(await readBody(cdp, params));
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/stages` && noQuery(parsed)) {
    if (mock.submissionStatus !== "SUBMITTED" || !exactKeys(body, ["requestId", "kind", "title", "result"])
      || !isUuid(body.requestId) || body.kind !== "INTERVIEW" || body.title !== TITLE || body.result !== "UNKNOWN"
      || !KINDS.includes(body.kind) || !RESULTS.includes(body.result) || mock.stage) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_STAGE" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.stage = { kind: "INTERVIEW", title: TITLE, result: "UNKNOWN", revision: 0, hiddenAt: null, updatedAt: STAMP, requestId: body.requestId };
    return fulfill(cdp, requestId, json(201, stageView()));
  }
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/stages/${STAGE_ID}` && noQuery(parsed)) {
    if (!mock.stage || mock.stage.hiddenAt !== null || !exactKeys(body, ["revision", "kind", "title", "result"])
      || body.kind !== "INTERVIEW" || !RESULTS.includes(body.result) || typeof body.title !== "string") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_STAGE" });
    }
    if (mock.titleFailOnce && body.title === TITLE_EDIT) {
      mock.titleFailOnce = false;
      mock.mutations.push({ method, pathname, search: parsed.search, body, ok: false });
      return fulfill(cdp, requestId, json(400, { code: "INVALID_STAGE", detail: "입력한 전형·결과 내용을 확인해 주세요." }));
    }
    if (body.revision !== mock.stage.revision) return rejectApi(cdp, requestId, 409, { code: "REVISION_CONFLICT" });
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.stage.kind = body.kind; mock.stage.title = body.title; mock.stage.result = body.result;
    mock.stage.revision += 1; mock.stage.updatedAt = UPDATED;
    return fulfill(cdp, requestId, json(200, stageView()));
  }
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/progress` && noQuery(parsed)) {
    if (!exactKeys(body, ["revision", "overallStatus"]) || body.revision !== mock.overallRevision
      || body.overallStatus !== "FINAL_PASSED" || !OVERALL.includes(body.overallStatus)) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_PROGRESS" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.overallStatus = "FINAL_PASSED"; mock.overallRevision = 1; mock.overallUpdatedAt = UPDATED;
    return fulfill(cdp, requestId, json(200, progressView()));
  }
  if (method === "DELETE" && pathname === `/api/applications/${APP_ID}/stages/${STAGE_ID}`) {
    const keys = [...parsed.searchParams.keys()];
    if (keys.length !== 1 || keys[0] !== "revision" || parsed.searchParams.get("revision") !== String(mock.stage?.revision)
      || !mock.stage || mock.stage.hiddenAt !== null) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_STAGE" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body: null, ok: true });
    mock.stage.hiddenAt = HIDDEN_AT; mock.stage.revision += 1; mock.stage.updatedAt = HIDDEN_AT;
    return fulfill(cdp, requestId, empty204());
  }
  mock.unexpected += 1;
  await cdp.send("Fetch.failRequest", { requestId, errorReason: "Failed" });
}

async function enableMocks(cdp) {
  mock.closing = false;
  const cancelledReads = new Set();
  cdp.on((message) => {
    if (message.method === "Network.loadingFailed" && message.params.canceled === true) {
      cancelledReads.add(message.params.requestId); return;
    }
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    if (mock.closing) {
      // Leave late reads paused until Chrome closes; never resume them to the server.
      if (!["GET", "HEAD"].includes(params.request?.method)) {
        mock.unexpected += 1;
        console.error("Unexpected mutation during browser teardown");
      }
      return;
    }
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
        if (mock.closing && ["GET", "HEAD"].includes(params.request?.method)) return;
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
    const createForm = document.querySelector("form[aria-label='전형 등록']");
    const overallForm = document.querySelector("form #overall-status");
    return {
      href: location.href, body: document.body.innerText || "",
      status: [...document.querySelectorAll("[role='status']")].map((el) => el.textContent || "").join("\\n"),
      alert: [...document.querySelectorAll("[role='alert']")].map((el) => el.textContent || "").join("\\n"),
      hasCreateForm: Boolean(createForm), hasOverallForm: Boolean(overallForm),
      hasCreateTitle: Boolean(document.getElementById("create-title")),
      createKind: document.getElementById("create-kind")?.value ?? null,
      createTitle: document.getElementById("create-title")?.value ?? null,
      createResult: document.getElementById("create-result")?.value ?? null,
      overall: document.getElementById("overall-status")?.value ?? null,
      stageTitle: document.getElementById(${JSON.stringify(`stage-title-${STAGE_ID}`)})?.value ?? null,
      stageResult: document.getElementById(${JSON.stringify(`stage-result-${STAGE_ID}`)})?.value ?? null,
      saveStage: [...document.querySelectorAll("button")].some((el) => (el.textContent || "").trim() === "전형 저장"),
      hideStage: [...document.querySelectorAll("button")].some((el) => (el.textContent || "").trim() === "전형 제거"),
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
async function clickButton(cdp, text) {
  const ok = await evaluate(cdp, `(() => {
    const button = [...document.querySelectorAll("button")].find((el) => (el.textContent || "").trim() === ${JSON.stringify(text)});
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Could not click enabled button: ${text}`);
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
function lastMutation(method, pathname, ok = true) {
  return [...mock.mutations].reverse().find((item) => item.method === method && item.pathname === pathname && item.ok === ok) || null;
}

async function exercise(cdp, pageUrl) {
  await cdp.send("Network.enable"); await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
  await enableMocks(cdp);
  const navigated = await cdp.send("Page.navigate", { url: pageUrl });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);

  const preparing = await waitIdle(cdp, (ui) => ui.body.includes("현재 제출 상태: 준비 중")
    && ui.body.includes("현재 전체 상태: 진행 중 · 저장 번호 0") && ui.body.includes("등록한 전형이 없습니다.")
    && ui.body.includes("준비 중인 지원은 전형·결과를 조회만 할 수 있습니다") && ui.body.includes("합성사용자")
    && !ui.hasCreateForm && !ui.hasOverallForm && !ui.hasCreateTitle && !ui.saveStage, 20000, "preparing progress");
  if (!preparing.hasCreateForm && !preparing.hasOverallForm && preparing.body.includes("등록한 전형이 없습니다.")) {
    pass("preparing-summary-empty-no-forms");
  } else fail("preparing-summary-empty-no-forms", JSON.stringify(preparing));

  mock.submissionStatus = "SUBMITTED";
  const progressBeforeReload = mock.progressGets;
  const stagesBeforeReload = mock.stagesGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  const submitted = await waitIdle(cdp, (ui) => mock.progressGets > progressBeforeReload && mock.stagesGets > stagesBeforeReload
    && ui.body.includes("현재 제출 상태: 지원 완료") && ui.hasCreateForm && ui.hasOverallForm
    && ui.createKind === "DOCUMENT" && ui.createTitle === "" && ui.createResult === "UNKNOWN"
    && ui.body.includes("등록한 전형이 없습니다."), 15000, "submitted forms after reload");
  if (submitted.hasCreateForm && submitted.hasOverallForm && mock.progressGets > progressBeforeReload) {
    pass("submitted-reload-shows-forms");
  } else fail("submitted-reload-shows-forms", JSON.stringify({ submitted, progressGets: mock.progressGets }));

  const writesBeforeBlank = mock.writes;
  await clickButton(cdp, "전형 등록");
  const blank = await waitIdle(cdp, (ui) => ui.alert.includes("전형 종류, 제목, 결과를 확인해 주세요")
    && ui.createTitle === "" && ui.hasCreateForm, 5000, "blank title blocked");
  if (mock.writes === writesBeforeBlank && blank.createTitle === "") pass("blank-title-blocks-create");
  else fail("blank-title-blocks-create", JSON.stringify({ writes: mock.writes, blank }));

  await setValue(cdp, "create-kind", "INTERVIEW", "HTMLSelectElement");
  await setValue(cdp, "create-title", TITLE, "HTMLInputElement");
  await waitIdle(cdp, (ui) => ui.createKind === "INTERVIEW" && ui.createTitle === TITLE && ui.createResult === "UNKNOWN", 5000, "create draft");
  await clickButton(cdp, "전형 등록");
  const created = await waitIdle(cdp, (ui) => ui.body.includes(TITLE) && ui.body.includes("면접 · 미확인 · 순서 1 · 저장 번호 0")
    && ui.body.includes("전형을 등록했습니다.") && ui.stageResult === "UNKNOWN" && ui.createTitle === "", 15000, "created stage list");
  const postCreate = lastMutation("POST", `/api/applications/${APP_ID}/stages`);
  if (isUuid(postCreate?.body?.requestId) && postCreate.body.kind === "INTERVIEW" && postCreate.body.title === TITLE
    && postCreate.body.result === "UNKNOWN" && mock.stage?.revision === 0 && created.stageTitle === TITLE) {
    pass("create-interview-201-listed");
  } else fail("create-interview-201-listed", JSON.stringify(postCreate));

  const originalWrites = mock.writes;
  await evaluate(cdp, 'document.querySelector("#mail-demo summary").click()');
  const demoWait = (text) => waitIdle(cdp, ui => ui.body.includes(text), 8000, text);
  await demoWait("모의 계정 연결");
  await clickButton(cdp, "모의 계정 연결");
  await demoWait("예시 메일 4건");
  if (await evaluate(cdp, 'document.querySelectorAll("#mail-demo [data-message-id]").length === 4')) pass("demo-connect");
  else throw new Error("Missing demo messages");
  await clickButton(cdp, "검토 완료");
  await demoWait("검토 대기 3건");
  await clickButton(cdp, "무시");
  await demoWait("검토 대기 2건");
  await clickButton(cdp, "실패 재현");
  await demoWait("메일 확인 실패를 재현했습니다");
  if (await evaluate(cdp, 'document.querySelector("#mail-demo time").dateTime') !== STAMP) throw new Error("Lost timestamp");
  pass("demo-failure-retains-success");
  await clickButton(cdp, "지금 확인");
  await demoWait("메일을 다시 확인했습니다");
  if (await evaluate(cdp, 'document.querySelector("#mail-demo [data-result=PASSED]").dataset.status === "REVIEWED" && document.querySelector("#mail-demo [data-result=FAILED]").dataset.status === "IGNORED"')) pass("demo-review-preserved");
  else throw new Error("Missing review status");
  await clickButton(cdp, "결과 입력");
  await setValue(cdp, "demo-target", STAGE_ID, "HTMLSelectElement");
  await clickButton(cdp, "선택한 전형에 입력");
  await waitIdle(cdp, ui => ui.stageResult === "PASSED", 5000, "demo draft");
  await setValue(cdp, `stage-result-${STAGE_ID}`, "UNKNOWN", "HTMLSelectElement");
  await clickButton(cdp, "연결 해제");
  await demoWait("예시 메일을 지웠습니다");
  if (mock.writes === originalWrites && await evaluate(cdp, '!document.querySelector("#mail-demo [data-message-id]")')) pass("demo-draft-only-disconnect");
  else throw new Error("Demo changed application or failed to clear");
  gmail.messages[0].applicationId = OTHER_APP_ID;
  await evaluate(cdp,'document.querySelector("#gmail-inbox summary").click()');
  await waitIdle(cdp,ui => ui.body.includes("이 지원에 연결할 메일이 없습니다"),8000,"other application");
  if (await evaluate(cdp,'document.querySelector("#gmail-inbox [data-gmail-id]") !== null')) throw new Error("Other application subject visible");
  pass("gmail-other-application-hidden");
  gmail.messages[0].applicationId = null;
  await evaluate(cdp,'[...document.querySelectorAll("#gmail-inbox button")].find(b=>b.innerText==="목록 새로고침").click()');
  await waitIdle(cdp,ui => ui.body.includes("이 지원에 연결"),8000,"gmail candidate");
  const gmailClick = text => evaluate(cdp, `[...document.querySelectorAll("#gmail-inbox button")].find(b=>b.innerText.trim()===${JSON.stringify(text)} && !b.disabled)?.click()`);
  async function checkTarget() {
    const label = await evaluate(cdp, `(() => {
      const el = document.querySelector('#gmail-inbox [data-gmail-id="m1"] [data-link-target]');
      if (!el || !el.getClientRects().length || el.scrollWidth > el.clientWidth + 1
        || el.getBoundingClientRect().right > document.documentElement.clientWidth + 1) return "";
      return el.innerText;
    })()`);
    if (!label.includes(targetCompany) || !label.includes(targetTitle)) throw new Error("Missing or clipped mail target");
  }
  await checkTarget();
  await cdp.send("Emulation.setDeviceMetricsOverride",{width:375,height:812,deviceScaleFactor:1,mobile:true});
  try {
    await checkTarget();
  } finally {
    await cdp.send("Emulation.clearDeviceMetricsOverride");
  }
  pass("gmail-target-desktop-mobile");
  if (companyCalls) throw new Error("unexpected company search");
  for (const text of ["저장된 회사명의 길이", "회사명 검색 결과가 없습니다.", "추가 결과는 Gmail에서 확인하세요."]) {
    await gmailClick("회사명으로 추가 검색");
    await waitIdle(cdp,ui => ui.body.includes(text) && ui.body.includes("이 지원에 연결"),5000,"company feedback");
  }
  if (companyCalls !== 3 || gmail.messages[0].applicationId || mock.writes !== originalWrites
    || !await evaluate(cdp,'document.querySelector("[data-company-match=true]")?.dataset.gmailId === "m1"')) {
    throw new Error("unexpected company selection");
  }
  pass("gmail-company-retry-empty-match");
  async function assertOtherMailHidden() {
    if (gmail.messages.find(item => item.id === "m2")?.applicationId !== OTHER_APP_ID
      || await evaluate(cdp, 'document.querySelector("#gmail-inbox [data-gmail-id=m2]") !== null || document.querySelector("#gmail-inbox").textContent.includes("다른 지원 연결 메일")')) {
      throw new Error("Other application mail exposed or reassigned");
    }
  }
  await assertOtherMailHidden();
  pass("gmail-company-hides-other-linked");
  await clickButton(cdp,"이 지원에 연결");
  await waitFor(() => evaluate(cdp,'document.querySelector("#gmail-inbox").innerText.includes("결과 입력")'),5000,"gmail link");
  if (gmail.messages[0].applicationId !== APP_ID || mock.writes !== originalWrites) throw new Error("unexpected link");
  await assertOtherMailHidden();
  pass("gmail-link-only");
  await gmailClick("결과 입력");
  await setValue(cdp,"gmail-target",STAGE_ID,"HTMLSelectElement");
  await gmailClick("선택한 전형에 입력");
  await waitIdle(cdp,ui => ui.stageResult === "PASSED",5000,"gmail draft");
  if (mock.writes !== originalWrites) throw new Error("unexpected save");
  pass("gmail-stage-draft");
  const gmailButton = text => evaluate(cdp, `[...document.querySelectorAll("#gmail-inbox button")]
    .some(button => button.innerText.trim() === ${JSON.stringify(text)} && !button.disabled)`);
  await gmailClick("메일 연결 해제");
  await waitFor(() => gmailButton("해제 확인"),5000,"gmail unlink prompt");
  await gmailClick("취소");
  await waitFor(async () => await gmailButton("메일 연결 해제") && !await gmailButton("해제 확인"),5000,"gmail unlink cancelled");
  if (unlinkCalls || gmail.messages[0].applicationId !== APP_ID || mock.writes !== originalWrites
      || (await readUi(cdp)).stageResult !== "PASSED") throw new Error("Cancel changed link or draft");
  await assertOtherMailHidden();
  pass("gmail-unlink-cancel");
  await gmailClick("메일 연결 해제");
  await waitFor(() => gmailButton("해제 확인"),5000,"gmail unlink confirmation");
  await gmailClick("해제 확인");
  await waitFor(() => gmailButton("이 지원에 연결"),5000,"gmail unlinked");
  if (unlinkCalls !== 1 || gmail.messages[0].applicationId !== null || mock.writes !== originalWrites
      || (await readUi(cdp)).stageResult !== "PASSED" || await gmailButton("결과 입력")) {
    throw new Error("Unlink changed draft or left linked actions available");
  }
  await assertOtherMailHidden();
  await checkTarget();
  pass("gmail-unlink-preserves-draft");
  await clickButton(cdp, "전형 저장");
  const gmailSaved = await waitIdle(cdp, (ui) => ui.body.includes("면접 · 합격 · 순서 1 · 저장 번호 1")
    && ui.body.includes("전형 결과를 저장했습니다. 개별 전형 합격이 전체 최종 합격은 아닙니다.")
    && ui.body.includes("현재 전체 상태: 진행 중 · 저장 번호 0") && ui.stageResult === "PASSED"
    && ui.overall === "IN_PROGRESS", 15000, "gmail stage saved");
  const gmailPut = lastMutation("PUT", `/api/applications/${APP_ID}/stages/${STAGE_ID}`);
  const gmailPayload = JSON.stringify(gmailPut?.body ?? {});
  const mailSubject = gmail.messages[0].subject;
  const mailId = gmail.messages[0].id;
  if (gmailPut?.body?.revision === 0 && gmailPut.body.kind === "INTERVIEW" && gmailPut.body.title === TITLE
    && gmailPut.body.result === "PASSED"
    && Object.keys(gmailPut.body).sort().join(",") === "kind,result,revision,title"
    && !gmailPayload.includes(mailSubject) && !gmailPayload.includes(mailId)
    && !Object.hasOwn(gmailPut.body, "subject") && !Object.hasOwn(gmailPut.body, "id")
    && mock.stage?.result === "PASSED" && mock.stage.revision === 1 && mock.stage.title === TITLE
    && mock.overallStatus === "IN_PROGRESS" && mock.overallRevision === 0
    && gmailSaved.stageResult === "PASSED") pass("gmail-stage-explicit-save");
  else fail("gmail-stage-explicit-save", JSON.stringify({ gmailPut, stage: mock.stage, gmailSaved }));
  const progressBeforeGmailReload = mock.progressGets;
  const stagesBeforeGmailReload = mock.stagesGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  const gmailReloaded = await waitIdle(cdp, (ui) => mock.progressGets > progressBeforeGmailReload
    && mock.stagesGets > stagesBeforeGmailReload
    && ui.body.includes("면접 · 합격 · 순서 1 · 저장 번호 1") && ui.stageResult === "PASSED"
    && ui.stageTitle === TITLE && ui.body.includes("현재 전체 상태: 진행 중 · 저장 번호 0"), 15000, "gmail stage reload");
  if (gmailReloaded.stageResult === "PASSED" && gmailReloaded.stageTitle === TITLE
    && mock.stage?.revision === 1 && mock.stage.result === "PASSED"
    && mock.overallStatus === "IN_PROGRESS" && mock.overallRevision === 0) {
    pass("gmail-stage-save-reload-revision");
  } else fail("gmail-stage-save-reload-revision", JSON.stringify({ gmailReloaded, stage: mock.stage }));
  mock.stage = {
    kind: "INTERVIEW", title: TITLE, result: "UNKNOWN", revision: 0,
    hiddenAt: null, updatedAt: STAMP, requestId: mock.stage.requestId,
  };
  const progressBeforeGmailReset = mock.progressGets;
  const stagesBeforeGmailReset = mock.stagesGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitIdle(cdp, (ui) => mock.progressGets > progressBeforeGmailReset && mock.stagesGets > stagesBeforeGmailReset
    && ui.body.includes("면접 · 미확인 · 순서 1 · 저장 번호 0") && ui.stageResult === "UNKNOWN"
    && ui.stageTitle === TITLE && ui.body.includes("현재 전체 상태: 진행 중 · 저장 번호 0"), 15000, "gmail fixture reset");
  await setValue(cdp,`stage-result-${STAGE_ID}`,"UNKNOWN","HTMLSelectElement");
  const beforeMail = mock.writes;
  await evaluate(cdp, 'document.querySelector(".mail-preview summary").click()');
  async function preview(text, expected) {
    await setValue(cdp, "mail-text", text, "HTMLTextAreaElement");
    await clickButton(cdp, "결과 확인");
    await waitIdle(cdp, ui => ui.body.includes(expected), 5000, expected);
  }
  await preview("전형 결과를 홈페이지에서 확인해 주세요.", "결과 조회 안내입니다");
  if (await evaluate(cdp, 'document.getElementById("mail-target") === null')) pass("lookup-no-result-target");
  else throw new Error("Lookup should not offer a result");
  await preview("면접 전형에 불합격하셨습니다.", "예상 결과 · 불합격");
  if ((await readUi(cdp)).stageResult === "UNKNOWN") pass("negative-preview-does-not-apply");
  else throw new Error("Automatic stage change");
  await preview("결과는 추후 안내합니다.", "결과를 판단하기 어렵습니다");
  if (await evaluate(cdp, 'document.getElementById("mail-target") === null')) pass("uncertain-clears-previous-candidate");
  else throw new Error("Stale mail candidate");
  await preview("면접 전형에 합격하셨습니다.", "예상 결과 · 합격");
  await setValue(cdp, "mail-target", STAGE_ID, "HTMLSelectElement");
  await clickButton(cdp, "전형 결과란에 입력");
  const previewed = await waitIdle(cdp, ui => ui.stageResult === "PASSED", 5000, "stage result drafted");
  if (mock.writes === beforeMail && previewed.overall === "IN_PROGRESS"
    && await evaluate(cdp, 'document.getElementById("mail-text").value === ""')) pass("review-only-until-save");
  else throw new Error("Unexpected mail persistence");
  await clickButton(cdp, "전형 저장");
  const passed = await waitIdle(cdp, (ui) => ui.body.includes("면접 · 합격 · 순서 1 · 저장 번호 1")
    && ui.body.includes("전형 결과를 저장했습니다. 개별 전형 합격이 전체 최종 합격은 아닙니다.")
    && ui.body.includes("현재 전체 상태: 진행 중 · 저장 번호 0") && ui.overall === "IN_PROGRESS", 15000, "stage passed");
  const putPassed = lastMutation("PUT", `/api/applications/${APP_ID}/stages/${STAGE_ID}`);
  if (Object.keys(putPassed?.body ?? {}).sort().join(",") !== "kind,result,revision,title") {
    throw new Error("Unexpected fields in stage save");
  }
  if (putPassed?.body?.revision === 0 && putPassed.body.kind === "INTERVIEW" && putPassed.body.title === TITLE
    && putPassed.body.result === "PASSED" && mock.stage?.revision === 1 && mock.overallStatus === "IN_PROGRESS"
    && mock.overallRevision === 0 && passed.body.includes("진행 중")) pass("stage-passed-overall-unchanged");
  else fail("stage-passed-overall-unchanged", JSON.stringify({ putPassed, overall: mock.overallStatus }));

  await setValue(cdp, "overall-status", "FINAL_PASSED", "HTMLSelectElement");
  await setValue(cdp, `stage-title-${STAGE_ID}`, TITLE_EDIT, "HTMLInputElement");
  await waitIdle(cdp, (ui) => ui.overall === "FINAL_PASSED", 5000, "overall drafted");
  await clickButton(cdp, "전체 결과 저장");
  const overall = await waitIdle(cdp, (ui) => ui.body.includes("전체 결과를 저장했습니다.")
    && ui.body.includes("현재 전체 상태: 최종 합격 · 저장 번호 1") && ui.body.includes(`전체 상태 변경 시각 ${UPDATED}`)
    && ui.body.includes("면접 · 합격 · 순서 1 · 저장 번호 1") && ui.stageResult === "PASSED", 15000, "overall final passed");
  const putOverall = lastMutation("PUT", `/api/applications/${APP_ID}/progress`);
  if (putOverall?.body?.revision === 0 && putOverall.body.overallStatus === "FINAL_PASSED"
    && mock.overallRevision === 1 && mock.stage?.result === "PASSED" && mock.stage.revision === 1
    && mock.stage.title === TITLE) pass("overall-final-passed-stage-unchanged");
  else fail("overall-final-passed-stage-unchanged", JSON.stringify(putOverall));
  if (overall.stageTitle === TITLE_EDIT) pass("overall-save-preserves-unsaved-stage-title");
  else fail("overall-save-preserves-unsaved-stage-title", "unsaved stage title was overwritten");

  await setValue(cdp, `stage-title-${STAGE_ID}`, TITLE_EDIT, "HTMLInputElement");
  await waitIdle(cdp, (ui) => ui.stageTitle === TITLE_EDIT, 5000, "edited title");
  await clickButton(cdp, "전형 저장");
  const kept = await waitIdle(cdp, (ui) => ui.alert.includes("입력한 전형·결과 내용을 확인해 주세요")
    && ui.alert.includes("작성 중인 내용은 유지됩니다") && ui.stageTitle === TITLE_EDIT
    && !ui.status.includes("전형 결과를 저장했습니다") && ui.body.includes("저장 번호 1"), 15000, "title 400 preserves");
  const failedPut = lastMutation("PUT", `/api/applications/${APP_ID}/stages/${STAGE_ID}`, false);
  if (kept.stageTitle === TITLE_EDIT && failedPut?.body?.revision === 1 && failedPut.body.title === TITLE_EDIT
    && failedPut.body.result === "PASSED" && mock.stage?.title === TITLE && mock.stage.revision === 1) {
    pass("stage-title-400-preserves-input");
  } else fail("stage-title-400-preserves-input", JSON.stringify({ kept, failedPut }));

  await clickButton(cdp, "전형 저장");
  const retried = await waitIdle(cdp, (ui) => ui.body.includes(TITLE_EDIT) && ui.body.includes("저장 번호 2")
    && ui.body.includes("전형 결과를 저장했습니다") && ui.stageTitle === TITLE_EDIT
    && ui.body.includes("현재 전체 상태: 최종 합격 · 저장 번호 1"), 15000, "title retry saved");
  const retryPut = lastMutation("PUT", `/api/applications/${APP_ID}/stages/${STAGE_ID}`);
  if (retryPut?.body?.revision === 1 && retryPut.body.kind === "INTERVIEW" && retryPut.body.title === TITLE_EDIT
    && retryPut.body.result === "PASSED" && JSON.stringify(retryPut.body) === JSON.stringify(failedPut.body)
    && mock.stage?.revision === 2 && retried.stageTitle === TITLE_EDIT) pass("stage-title-retry-exact-revision-body");
  else fail("stage-title-retry-exact-revision-body", JSON.stringify({ retryPut, failedPut }));

  const writesBeforeCancel = mock.writes;
  await evaluate(cdp, "window.confirm = () => false");
  await clickButton(cdp, "전형 제거");
  if (mock.writes === writesBeforeCancel && mock.stage.hiddenAt === null && (await readUi(cdp)).stageTitle === TITLE_EDIT) {
    pass("cancel-stage-hide-does-not-send");
  } else fail("cancel-stage-hide-does-not-send", "cancelled hide mutated stage");
  await evaluate(cdp, "window.confirm = () => true");
  await clickButton(cdp, "전형 제거");
  const hidden = await waitIdle(cdp, (ui) => ui.body.includes("전형을 목록에서 제거했습니다.")
    && ui.body.includes("등록한 전형이 없습니다.") && !ui.body.includes(TITLE_EDIT)
    && ui.body.includes("현재 제출 상태: 지원 완료") && ui.body.includes("현재 전체 상태: 최종 합격 · 저장 번호 1"), 15000, "stage hidden");
  const del = lastMutation("DELETE", `/api/applications/${APP_ID}/stages/${STAGE_ID}`);
  if (del?.search === "?revision=2" && mock.stage?.hiddenAt === HIDDEN_AT && mock.submissionStatus === "SUBMITTED"
    && mock.overallStatus === "FINAL_PASSED" && hidden.body.includes("등록한 전형이 없습니다.")) {
    pass("delete-hide-parent-overall-unchanged");
  } else fail("delete-hide-parent-overall-unchanged", JSON.stringify(del));

  const progressBeforeHideReload = mock.progressGets;
  const stagesBeforeHideReload = mock.stagesGets;
  await cdp.send("Page.reload", { ignoreCache: true });
  const persisted = await waitIdle(cdp, (ui) => mock.progressGets > progressBeforeHideReload && mock.stagesGets > stagesBeforeHideReload
    && ui.body.includes("등록한 전형이 없습니다.") && !ui.body.includes(TITLE_EDIT)
    && ui.body.includes("현재 제출 상태: 지원 완료") && ui.body.includes("현재 전체 상태: 최종 합격 · 저장 번호 1")
    && ui.hasCreateForm, 15000, "hide persisted reload");
  if (persisted.body.includes("등록한 전형이 없습니다.") && mock.stage?.hiddenAt === HIDDEN_AT) pass("hide-persists-after-reload");
  else fail("hide-persists-after-reload", JSON.stringify(persisted));

  const stagesBeforeInvalid = mock.stagesGets;
  const progressBeforeInvalid = mock.progressGets;
  const invalidUrl = new URL(pageUrl); invalidUrl.search = "page=-1";
  const invalidNav = await cdp.send("Page.navigate", { url: invalidUrl.toString() });
  if (invalidNav.errorText) throw new Error(`Invalid URL navigation failed: ${invalidNav.errorText}`);
  const invalid = await waitIdle(cdp, (ui) => ui.alert.includes("주소의 조회 조건을 확인할 수 없습니다.")
    && ui.body.includes("기본 전형 목록으로 돌아가기") && !ui.hasCreateForm, 15000, "invalid page alert");
  if (invalid.alert.includes("주소의 조회 조건을 확인할 수 없습니다.") && mock.stagesGets === stagesBeforeInvalid
    && mock.progressGets === progressBeforeInvalid) pass("invalid-page-alert-no-stage-api");
  else fail("invalid-page-alert-no-stage-api", JSON.stringify({ invalid, stagesGets: mock.stagesGets, stagesBeforeInvalid }));

  const okMutations = mock.mutations.filter((item) => item.ok);
  const paths = mock.mutations.map((item) => `${item.method} ${item.pathname}${item.search || ""}`);
  const expected = [
    `POST /api/applications/${APP_ID}/stages`,
    `PUT /api/applications/${APP_ID}/stages/${STAGE_ID}`,
    `PUT /api/applications/${APP_ID}/stages/${STAGE_ID}`,
    `PUT /api/applications/${APP_ID}/progress`,
    `PUT /api/applications/${APP_ID}/stages/${STAGE_ID}`,
    `PUT /api/applications/${APP_ID}/stages/${STAGE_ID}`,
    `DELETE /api/applications/${APP_ID}/stages/${STAGE_ID}?revision=2`,
  ];
  if (JSON.stringify(paths) === JSON.stringify(expected) && okMutations.length === 6 && mock.unexpected === 0
    && mock.writes === 7) pass("only-expected-mutations");
  else fail("only-expected-mutations", JSON.stringify({ paths, unexpected: mock.unexpected, writes: mock.writes }));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(usage()); return; }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");
  console.log("SCOPE synthetic in-memory API fixtures only. Intercepts every /api/ request. Not actual Google login, backend, or DB writes.");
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
    let idleSince = null;
    await waitFor(() => {
      if (mock.pending !== 0) { idleSince = null; return false; }
      idleSince ??= Date.now();
      return Date.now() - idleSince >= 300;
    }, 10000, "intercepted requests settled before teardown");
  } finally {
    mock.closing = true;
    await stopChrome(child, cdp);
    await removeOwnedProfile(profileDir, PROFILE_PREFIX);
  }
  console.log(`PASS ${counters.pass}`);
  console.log(`FAIL ${counters.fail}`);
  console.log(`CANCELLED_READS ${mock.cancelledReads} (matched Chrome cancellation events only)`);
  console.log(`FINAL_API_STATE ${JSON.stringify({ unexpected: mock.unexpected, pending: mock.pending })}`);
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
