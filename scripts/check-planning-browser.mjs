#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome,
  waitFor,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "planning-browser-";
const APP_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TASK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SCHEDULE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DEFAULT_URL = `http://localhost:3000/applications/${APP_ID}/planning`;
const STAMP = "2026-12-28T01:00:00Z";
const COMPLETED_AT = "2026-12-28T02:00:00Z";
const TASK_TITLE = "합성결과확인";
const TASK_LINK = "https://jobs.example.test/result/planning-browser";
const TASK_NOTES = "합성할일메모";
const SCHEDULE_TITLE = "합성면접일정";
const SCHEDULE_KST = "2026-12-29T18:30";
const SCHEDULE_INSTANT = Date.parse("2026-12-29T09:30:00.000Z");
const SCHEDULE_LOCATION = "합성면접실";
const SCHEDULE_JOIN = "https://meet.example.test/planning-browser";
const SCHEDULE_MATERIALS = "합성준비물";
const SCHEDULE_NOTES = "합성일정메모";
const RETRY_NOTES = "400이후보존메모";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONFIRM_MOCK = "window.confirm = () => true;";
const counters = { pass: 0, fail: 0 };
const mock = {
  pending: 0, unexpected: 0, writes: 0, mutations: [], cancelledReads: 0,
  applicationGets: 0, progressGets: 0, stageGets: 0, scheduleGets: 0, taskGets: 0,
  status: "PREPARING", submittedOn: null, scheduleSaveFailOnce: true,
  task: null, schedule: null,
};

function usage() {
  return [
    "Usage: node scripts/check-planning-browser.mjs [--url URL] [--browser PATH]",
    "  --url       localhost planning URL (default http://localhost:3000/applications/<id>/planning)",
    "  --browser   Chrome executable path",
    "Synthetic in-memory API fixtures only. Not actual Google/API/DB/provider writes.",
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
function sameInstant(value, expectedMs) {
  const parsed = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) && parsed === expectedMs;
}
function json(status, body) {
  return { status, headers: [
    { name: "Content-Type", value: "application/json; charset=utf-8" },
    { name: "Cache-Control", value: "no-store" },
  ], body: Buffer.from(JSON.stringify(body ?? ""), "utf8").toString("base64") };
}
function empty204() {
  return { status: 204, headers: [{ name: "Cache-Control", value: "no-store" }], body: "" };
}
function pageOf(items, page, size) {
  return { items, page, size, totalElements: items.length, totalPages: items.length ? 1 : 0 };
}
function applicationView() {
  const submitted = mock.status === "SUBMITTED";
  return {
    id: APP_ID, companyName: "일정합성회사", postingTitle: "일정합성모집명",
    deadline: { kind: "DATE", date: "2027-01-15", closesAt: null },
    submissionStatus: mock.status, submittedOn: mock.submittedOn, revision: 0,
    sourceUrl: null, jobDescription: "일정합성업무", qualifications: "일정합성요건", memo: null,
    submittedPosting: submitted ? {
      companyName: "일정합성회사", postingTitle: "일정합성모집명",
      sourceUrl: null, jobDescription: "일정합성업무", qualifications: "일정합성요건",
    } : null,
  };
}
function progressView() {
  return {
    applicationId: APP_ID, companyName: "예시기업", postingTitle: "플랫폼 개발", submissionStatus: mock.status, overallStatus: "IN_PROGRESS",
    revision: 0, updatedAt: null,
  };
}
function taskView() {
  const task = mock.task;
  return {
    id: TASK_ID, applicationId: APP_ID, title: task.title, linkUrl: task.linkUrl, notes: task.notes,
    status: task.status, completedAt: task.completedAt, revision: task.revision, hiddenAt: task.hiddenAt,
    createdAt: STAMP, updatedAt: task.updatedAt,
  };
}
function scheduleView() {
  const schedule = mock.schedule;
  return {
    id: SCHEDULE_ID, applicationId: APP_ID, stageId: schedule.stageId, stageTitle: schedule.stageTitle,
    stageHidden: schedule.stageHidden, title: schedule.title, startsAt: schedule.startsAt,
    timeZone: "Asia/Seoul", location: schedule.location, joinUrl: schedule.joinUrl,
    materials: schedule.materials, notes: schedule.notes, status: schedule.status,
    completedAt: schedule.completedAt, revision: schedule.revision, hiddenAt: schedule.hiddenAt,
    createdAt: STAMP, updatedAt: schedule.updatedAt,
  };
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
function keysOf(body) { return body && typeof body === "object" ? Object.keys(body).sort().join() : ""; }
function listQueryOk(parsed, size) {
  const keys = [...parsed.searchParams.keys()];
  return keys.length === 2 && keys.includes("page") && keys.includes("size")
    && parsed.searchParams.get("page") === "0" && parsed.searchParams.get("size") === String(size);
}

async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  const requestId = params.requestId;
  if (method === "GET" || method === "HEAD") {
    if (pathname === "/api/auth/status") return fulfill(cdp, requestId, json(200, { googleConfigured: true }));
    if (pathname === "/api/auth/session") {
      return fulfill(cdp, requestId, json(200, { authenticated: true, displayName: "합성사용자" }));
    }
    if (pathname === "/api/auth/csrf") {
      return fulfill(cdp, requestId, json(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
    }
    if (pathname === `/api/applications/${APP_ID}` && parsed.search === "") {
      mock.applicationGets += 1; return fulfill(cdp, requestId, json(200, applicationView()));
    }
    if (pathname === `/api/applications/${APP_ID}/progress` && parsed.search === "") {
      mock.progressGets += 1; return fulfill(cdp, requestId, json(200, progressView()));
    }
    if (pathname === `/api/applications/${APP_ID}/stages` && listQueryOk(parsed, 100)) {
      mock.stageGets += 1; return fulfill(cdp, requestId, json(200, pageOf([], 0, 100)));
    }
    if (pathname === `/api/applications/${APP_ID}/schedules` && listQueryOk(parsed, 20)) {
      mock.scheduleGets += 1;
      const items = mock.schedule && mock.schedule.hiddenAt === null ? [scheduleView()] : [];
      return fulfill(cdp, requestId, json(200, pageOf(items, 0, 20)));
    }
    if (pathname === `/api/applications/${APP_ID}/tasks` && listQueryOk(parsed, 20)) {
      mock.taskGets += 1;
      const items = mock.task && mock.task.hiddenAt === null ? [taskView()] : [];
      return fulfill(cdp, requestId, json(200, pageOf(items, 0, 20)));
    }
    console.error(`UNEXPECTED_GET ${pathname}${parsed.search}`);
    return rejectApi(cdp, requestId, 404, { code: "NOT_FOUND" });
  }

  mock.writes += 1;
  const body = parseJson(await readBody(cdp, params));
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/tasks`) {
    if (mock.task || keysOf(body) !== "linkUrl,notes,requestId,status,title" || !isUuid(body.requestId)
      || body.title !== TASK_TITLE || body.linkUrl !== TASK_LINK || body.notes !== TASK_NOTES || body.status !== "OPEN") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_TASK" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.task = {
      title: TASK_TITLE, linkUrl: TASK_LINK, notes: TASK_NOTES, status: "OPEN",
      completedAt: null, revision: 0, hiddenAt: null, updatedAt: STAMP,
    };
    return fulfill(cdp, requestId, json(201, taskView()));
  }
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/tasks/${TASK_ID}`) {
    if (!mock.task || mock.task.hiddenAt || keysOf(body) !== "linkUrl,notes,revision,status,title"
      || body.revision !== 0 || body.title !== TASK_TITLE || body.linkUrl !== TASK_LINK
      || body.notes !== TASK_NOTES || body.status !== "COMPLETED" || mock.task.revision !== 0) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_TASK" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.task.status = "COMPLETED"; mock.task.completedAt = COMPLETED_AT;
    mock.task.revision = 1; mock.task.updatedAt = COMPLETED_AT;
    return fulfill(cdp, requestId, json(200, taskView()));
  }
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/schedules`) {
    if (mock.status !== "SUBMITTED" || mock.schedule || keysOf(body) !== "joinUrl,location,materials,notes,requestId,stageId,startsAt,status,timeZone,title"
      || !isUuid(body.requestId) || body.stageId !== null || body.title !== SCHEDULE_TITLE
      || body.timeZone !== "Asia/Seoul" || !sameInstant(body.startsAt, SCHEDULE_INSTANT)
      || body.location !== SCHEDULE_LOCATION || body.joinUrl !== SCHEDULE_JOIN
      || body.materials !== SCHEDULE_MATERIALS || body.notes !== SCHEDULE_NOTES || body.status !== "PLANNED") {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_SCHEDULE" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
    mock.schedule = {
      stageId: null, stageTitle: null, stageHidden: false, title: SCHEDULE_TITLE, startsAt: body.startsAt,
      location: SCHEDULE_LOCATION, joinUrl: SCHEDULE_JOIN, materials: SCHEDULE_MATERIALS, notes: SCHEDULE_NOTES,
      status: "PLANNED", completedAt: null, revision: 0, hiddenAt: null, updatedAt: STAMP,
    };
    return fulfill(cdp, requestId, json(201, scheduleView()));
  }
  if (method === "PUT" && pathname === `/api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`) {
    if (!mock.schedule || mock.schedule.hiddenAt || mock.status !== "SUBMITTED"
      || keysOf(body) !== "joinUrl,location,materials,notes,revision,stageId,startsAt,status,timeZone,title"
      || body.stageId !== null || body.title !== SCHEDULE_TITLE || body.timeZone !== "Asia/Seoul"
      || !sameInstant(body.startsAt, SCHEDULE_INSTANT) || body.location !== SCHEDULE_LOCATION
      || body.joinUrl !== SCHEDULE_JOIN || body.materials !== SCHEDULE_MATERIALS) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_SCHEDULE" });
    }
    if (mock.schedule.revision === 0 && body.revision === 0 && body.status === "COMPLETED"
      && body.notes === SCHEDULE_NOTES) {
      mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
      mock.schedule.status = "COMPLETED"; mock.schedule.completedAt = COMPLETED_AT;
      mock.schedule.revision = 1; mock.schedule.updatedAt = COMPLETED_AT;
      return fulfill(cdp, requestId, json(200, scheduleView()));
    }
    if (mock.schedule.revision === 1 && body.revision === 1 && body.status === "COMPLETED"
      && body.notes === RETRY_NOTES) {
      if (mock.scheduleSaveFailOnce) {
        mock.scheduleSaveFailOnce = false;
        mock.mutations.push({ method, pathname, search: parsed.search, body, ok: false });
        return fulfill(cdp, requestId, json(400, { code: "INVALID_SCHEDULE", detail: "입력한 일정·할 일 내용을 확인해 주세요." }));
      }
      mock.mutations.push({ method, pathname, search: parsed.search, body, ok: true });
      mock.schedule.notes = RETRY_NOTES; mock.schedule.revision = 2; mock.schedule.updatedAt = COMPLETED_AT;
      return fulfill(cdp, requestId, json(200, scheduleView()));
    }
    return rejectApi(cdp, requestId, 400, { code: "INVALID_SCHEDULE" });
  }
  if (method === "DELETE" && pathname === `/api/applications/${APP_ID}/tasks/${TASK_ID}`) {
    if (!mock.task || mock.task.hiddenAt || parsed.searchParams.get("revision") !== "1"
      || [...parsed.searchParams.keys()].join() !== "revision" || mock.task.revision !== 1) {
      return rejectApi(cdp, requestId, 400, { code: "INVALID_TASK" });
    }
    mock.mutations.push({ method, pathname, search: parsed.search, body: null, ok: true });
    mock.task.hiddenAt = COMPLETED_AT; mock.task.revision = 2; mock.task.updatedAt = COMPLETED_AT;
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
    const article = (title) => [...document.querySelectorAll("article.status-card")]
      .find((el) => (el.querySelector("h2")?.textContent || "") === title) || null;
    const task = article(${JSON.stringify(TASK_TITLE)});
    const schedule = article(${JSON.stringify(SCHEDULE_TITLE)});
    const text = (el) => el ? (el.innerText || "") : "";
    return {
      href: location.href, body: document.body.innerText || "",
      status: [...document.querySelectorAll("[role='status']")].map((el) => el.textContent || "").join("\\n"),
      alert: [...document.querySelectorAll("[role='alert']")].map((el) => el.textContent || "").join("\\n"),
      hasScheduleForm: Boolean(document.querySelector("form[aria-label='일정 등록']")),
      hasTaskForm: Boolean(document.querySelector("form[aria-label='할 일 등록']")),
      taskText: text(task), scheduleText: text(schedule),
      taskNotes: document.getElementById(${JSON.stringify(`task-notes-${TASK_ID}`)})?.value ?? null,
      scheduleNotes: document.getElementById(${JSON.stringify(`schedule-notes-${SCHEDULE_ID}`)})?.value ?? null,
      scheduleStatus: document.getElementById(${JSON.stringify(`schedule-status-${SCHEDULE_ID}`)})?.value ?? null,
      taskStatus: document.getElementById(${JSON.stringify(`task-status-${TASK_ID}`)})?.value ?? null,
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
async function clickArticleButton(cdp, title, text) {
  const ok = await evaluate(cdp, `(() => {
    const article = [...document.querySelectorAll("article.status-card")]
      .find((el) => (el.querySelector("h2")?.textContent || "") === ${JSON.stringify(title)});
    const button = article && [...article.querySelectorAll("button")]
      .find((el) => (el.textContent || "").trim() === ${JSON.stringify(text)});
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Could not click ${text} in ${title}`);
}
function lastMutation(pathname, ok = true) {
  return [...mock.mutations].reverse().find((item) => item.pathname === pathname && item.ok === ok) || null;
}
function getsSnapshot() {
  return {
    application: mock.applicationGets, progress: mock.progressGets, stages: mock.stageGets,
    schedules: mock.scheduleGets, tasks: mock.taskGets,
  };
}

async function exercise(cdp, pageUrl) {
  await cdp.send("Network.enable"); await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: CONFIRM_MOCK });
  await enableMocks(cdp);
  const navigated = await cdp.send("Page.navigate", { url: pageUrl });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);

  const initial = await waitIdle(cdp, (ui) => ui.body.includes("준비 중") && ui.body.includes("일정합성회사")
    && ui.body.includes("등록한 일정이 없습니다") && ui.body.includes("등록한 할 일이 없습니다")
    && ui.body.includes("등록한 전형이 없습니다") && ui.hasTaskForm && !ui.hasScheduleForm
    && ui.body.includes("준비 중인 지원은 일정을 조회만 할 수 있습니다"), 20000, "preparing planning");
  if (initial.hasTaskForm && !initial.hasScheduleForm && mock.scheduleGets > 0 && mock.taskGets > 0
    && mock.stageGets > 0) pass("preparing-empty-readonly-schedule-task-create");
  else fail("preparing-empty-readonly-schedule-task-create", JSON.stringify(initial));

  await setValue(cdp, "create-task-title", TASK_TITLE, "HTMLInputElement");
  await setValue(cdp, "create-task-link", TASK_LINK, "HTMLInputElement");
  await setValue(cdp, "create-task-notes", TASK_NOTES, "HTMLTextAreaElement");
  await setValue(cdp, "create-task-status", "OPEN", "HTMLSelectElement");
  await evaluate(cdp, `document.querySelector("form[aria-label='할 일 등록'] button[type='submit']")?.click()`);
  const createdTask = await waitIdle(cdp, (ui) => ui.taskText.includes(TASK_TITLE) && ui.taskText.includes("미완료")
    && ui.taskText.includes(TASK_LINK) && ui.taskText.includes(TASK_NOTES) && ui.status.includes("할 일을 등록했습니다"), 15000, "task created");
  const taskPost = lastMutation(`/api/applications/${APP_ID}/tasks`);
  if (isUuid(taskPost?.body?.requestId) && taskPost.body.title === TASK_TITLE && taskPost.body.linkUrl === TASK_LINK
    && taskPost.body.notes === TASK_NOTES && taskPost.body.status === "OPEN" && mock.task?.revision === 0
    && mock.task.completedAt === null && createdTask.taskStatus === "OPEN") pass("task-create-open-revision-0");
  else fail("task-create-open-revision-0", JSON.stringify(taskPost));

  await clickArticleButton(cdp, TASK_TITLE, "완료");
  const completedTask = await waitIdle(cdp, (ui) => ui.taskText.includes("완료") && ui.taskText.includes("완료 시각")
    && ui.taskStatus === "COMPLETED" && ui.status.includes("할 일을 저장했습니다"), 15000, "task completed");
  const taskPut = lastMutation(`/api/applications/${APP_ID}/tasks/${TASK_ID}`);
  if (taskPut?.body?.revision === 0 && taskPut.body.status === "COMPLETED" && mock.task?.revision === 1
    && mock.task.completedAt === COMPLETED_AT && completedTask.taskText.includes(TASK_NOTES)) pass("task-complete-put-revision-0");
  else fail("task-complete-put-revision-0", JSON.stringify(taskPut));

  mock.status = "SUBMITTED"; mock.submittedOn = "2026-12-20";
  const beforeSubmitReload = getsSnapshot();
  await cdp.send("Page.reload", { ignoreCache: true });
  const submitted = await waitIdle(cdp, (ui) => mock.applicationGets > beforeSubmitReload.application
    && mock.progressGets > beforeSubmitReload.progress && mock.scheduleGets > beforeSubmitReload.schedules
    && mock.taskGets > beforeSubmitReload.tasks && ui.body.includes("지원 완료") && ui.hasScheduleForm
    && ui.taskText.includes(TASK_TITLE) && ui.taskStatus === "COMPLETED", 20000, "submitted reload");
  if (submitted.hasScheduleForm && submitted.body.includes("지원 완료") && mock.task?.status === "COMPLETED") {
    pass("submitted-reload-enables-schedule-form");
  } else fail("submitted-reload-enables-schedule-form", JSON.stringify(submitted));

  await setValue(cdp, "create-schedule-stage", "", "HTMLSelectElement");
  await setValue(cdp, "create-schedule-title", SCHEDULE_TITLE, "HTMLInputElement");
  await setValue(cdp, "create-schedule-starts", SCHEDULE_KST, "HTMLInputElement");
  await setValue(cdp, "create-schedule-location", SCHEDULE_LOCATION, "HTMLInputElement");
  await setValue(cdp, "create-schedule-join", SCHEDULE_JOIN, "HTMLInputElement");
  await setValue(cdp, "create-schedule-materials", SCHEDULE_MATERIALS, "HTMLTextAreaElement");
  await setValue(cdp, "create-schedule-notes", SCHEDULE_NOTES, "HTMLTextAreaElement");
  await setValue(cdp, "create-schedule-status", "PLANNED", "HTMLSelectElement");
  await evaluate(cdp, `document.querySelector("form[aria-label='일정 등록'] button[type='submit']")?.click()`);
  const createdSchedule = await waitIdle(cdp, (ui) => ui.scheduleText.includes(SCHEDULE_TITLE)
    && ui.scheduleText.includes("2026-12-29 18:30 한국 시간") && ui.scheduleText.includes("예정")
    && ui.scheduleText.includes("연결 전형 없음") && ui.scheduleText.includes(SCHEDULE_LOCATION)
    && ui.scheduleText.includes(SCHEDULE_JOIN) && ui.status.includes("일정을 등록했습니다"), 15000, "schedule created");
  const schedulePost = lastMutation(`/api/applications/${APP_ID}/schedules`);
  if (schedulePost?.body?.stageId === null && schedulePost.body.timeZone === "Asia/Seoul"
    && sameInstant(schedulePost.body.startsAt, SCHEDULE_INSTANT) && schedulePost.body.status === "PLANNED"
    && mock.schedule?.revision === 0 && createdSchedule.scheduleText.includes("2026-12-29 18:30 한국 시간")) {
    pass("schedule-create-kst-instant-null-stage");
  } else fail("schedule-create-kst-instant-null-stage", JSON.stringify(schedulePost));

  await setValue(cdp, `schedule-status-${SCHEDULE_ID}`, "COMPLETED", "HTMLSelectElement");
  const unsavedTaskNotes = `${TASK_NOTES} 미저장`;
  await setValue(cdp, `task-notes-${TASK_ID}`, unsavedTaskNotes, "HTMLTextAreaElement");
  await clickArticleButton(cdp, SCHEDULE_TITLE, "일정 저장");
  const completedSchedule = await waitIdle(cdp, (ui) => ui.scheduleStatus === "COMPLETED"
    && ui.scheduleText.includes("완료 시각") && ui.status.includes("일정을 저장했습니다")
    && ui.taskText.includes(TASK_TITLE) && ui.taskStatus === "COMPLETED", 15000, "schedule completed");
  const schedulePut = lastMutation(`/api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`);
  if (schedulePut?.body?.revision === 0 && schedulePut.body.status === "COMPLETED"
    && mock.schedule?.revision === 1 && mock.schedule.completedAt === COMPLETED_AT
    && mock.task?.revision === 1 && mock.task.status === "COMPLETED" && mock.task.notes === TASK_NOTES) {
    pass("schedule-complete-keeps-task");
  } else fail("schedule-complete-keeps-task", JSON.stringify({ schedulePut, task: mock.task }));
  if (completedSchedule.taskNotes === unsavedTaskNotes) pass("schedule-save-preserves-unsaved-task-notes");
  else fail("schedule-save-preserves-unsaved-task-notes", "unsaved task notes were overwritten");
  await setValue(cdp, `task-notes-${TASK_ID}`, TASK_NOTES, "HTMLTextAreaElement");

  await setValue(cdp, `schedule-notes-${SCHEDULE_ID}`, RETRY_NOTES, "HTMLTextAreaElement");
  await clickArticleButton(cdp, SCHEDULE_TITLE, "일정 저장");
  const failedSave = await waitIdle(cdp, (ui) => ui.alert.includes("작성 중인 내용은 유지됩니다")
    && ui.scheduleNotes === RETRY_NOTES, 15000, "schedule 400 preserves notes");
  const failedPut = lastMutation(`/api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`, false);
  if (failedSave.scheduleNotes === RETRY_NOTES && failedPut?.body?.revision === 1
    && failedPut.body.notes === RETRY_NOTES && mock.schedule?.revision === 1) pass("schedule-400-preserves-typed-notes");
  else fail("schedule-400-preserves-typed-notes", JSON.stringify({ failedSave, failedPut }));

  await clickArticleButton(cdp, SCHEDULE_TITLE, "일정 저장");
  const retried = await waitIdle(cdp, (ui) => ui.scheduleNotes === RETRY_NOTES && ui.scheduleText.includes(RETRY_NOTES)
    && ui.status.includes("일정을 저장했습니다"), 15000, "schedule retry");
  const retryPut = lastMutation(`/api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`);
  if (retryPut?.body?.revision === 1 && retryPut.body.notes === RETRY_NOTES
    && JSON.stringify(retryPut.body) === JSON.stringify(failedPut?.body) && mock.schedule?.revision === 2
    && retried.scheduleNotes === RETRY_NOTES) pass("schedule-retry-exact-revision-body");
  else fail("schedule-retry-exact-revision-body", JSON.stringify(retryPut));

  const writesBeforeCancel = mock.writes;
  await evaluate(cdp, "window.confirm = () => false");
  await clickArticleButton(cdp, TASK_TITLE, "할 일 제거");
  if (mock.writes === writesBeforeCancel && mock.task.hiddenAt === null && (await readUi(cdp)).taskText.includes(TASK_TITLE)) {
    pass("cancel-task-hide-does-not-send");
  } else fail("cancel-task-hide-does-not-send", "cancelled hide mutated task");
  await evaluate(cdp, "window.confirm = () => true");
  await clickArticleButton(cdp, TASK_TITLE, "할 일 제거");
  const hidden = await waitIdle(cdp, (ui) => !ui.taskText && ui.scheduleText.includes(SCHEDULE_TITLE)
    && ui.body.includes("등록한 할 일이 없습니다") && ui.scheduleText.includes(RETRY_NOTES), 15000, "task hidden");
  const deleted = lastMutation(`/api/applications/${APP_ID}/tasks/${TASK_ID}`);
  if (deleted?.search === "?revision=1" && mock.task?.hiddenAt && !hidden.taskText
    && hidden.scheduleText.includes(SCHEDULE_TITLE)) pass("task-delete-keeps-schedule");
  else fail("task-delete-keeps-schedule", JSON.stringify(deleted));

  const beforeFinalReload = getsSnapshot();
  await cdp.send("Page.reload", { ignoreCache: true });
  const persisted = await waitIdle(cdp, (ui) => mock.applicationGets > beforeFinalReload.application
    && mock.progressGets > beforeFinalReload.progress && mock.scheduleGets > beforeFinalReload.schedules
    && mock.taskGets > beforeFinalReload.tasks && ui.body.includes("지원 완료") && !ui.taskText
    && ui.scheduleText.includes(SCHEDULE_TITLE) && ui.scheduleText.includes(RETRY_NOTES)
    && ui.scheduleStatus === "COMPLETED" && ui.body.includes("등록한 할 일이 없습니다"), 20000, "reload persist");
  if (persisted.body.includes("지원 완료") && mock.status === "SUBMITTED" && mock.schedule?.notes === RETRY_NOTES
    && mock.task?.hiddenAt && applicationView().revision === 0 && progressView().revision === 0) {
    pass("reload-persists-schedule-hidden-task-submitted-parent");
  } else fail("reload-persists-schedule-hidden-task-submitted-parent", JSON.stringify(persisted));

  const beforeInvalid = getsSnapshot();
  const invalidNav = await cdp.send("Page.navigate", { url: `${pageUrl}?schedulePage=-1` });
  if (invalidNav.errorText) throw new Error(`Invalid URL navigation failed: ${invalidNav.errorText}`);
  const invalid = await waitIdle(cdp, (ui) => ui.alert.includes("주소의 조회 조건을 확인할 수 없습니다")
    && !ui.hasScheduleForm && !ui.hasTaskForm, 15000, "invalid schedulePage");
  if (invalid.alert.includes("주소의 조회 조건을 확인할 수 없습니다")
    && mock.scheduleGets === beforeInvalid.schedules && mock.taskGets === beforeInvalid.tasks) {
    pass("invalid-schedule-page-no-planning-api");
  } else fail("invalid-schedule-page-no-planning-api", JSON.stringify({ invalid, gets: getsSnapshot(), beforeInvalid }));

  const okMutations = mock.mutations.filter((item) => item.ok);
  const paths = mock.mutations.map((item) => `${item.method} ${item.pathname}${item.search || ""}`);
  const expected = [
    `POST /api/applications/${APP_ID}/tasks`,
    `PUT /api/applications/${APP_ID}/tasks/${TASK_ID}`,
    `POST /api/applications/${APP_ID}/schedules`,
    `PUT /api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`,
    `PUT /api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`,
    `PUT /api/applications/${APP_ID}/schedules/${SCHEDULE_ID}`,
    `DELETE /api/applications/${APP_ID}/tasks/${TASK_ID}?revision=1`,
  ];
  if (JSON.stringify(paths) === JSON.stringify(expected) && okMutations.length === 6
    && mock.unexpected === 0 && mock.writes === 7) pass("only-expected-mutations");
  else fail("only-expected-mutations", JSON.stringify({ paths, unexpected: mock.unexpected, writes: mock.writes }));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(usage()); return; }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");
  console.log("SCOPE synthetic in-memory API fixtures only. Not actual Google login, API, DB, provider, or writes.");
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
