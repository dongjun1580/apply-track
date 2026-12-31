#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, sleep, stopChrome,
  waitFor, waitForSelector, trackCancelledReads,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "application-list-browser-";
const DEFAULT_URL = "http://localhost:3000/applications";
const FROZEN = "2026-12-28T03:00:00Z";
const DATE_FREEZE = `(() => {
  const RealDate = Date;
  const frozen = RealDate.parse(${JSON.stringify(FROZEN)});
  function FrozenDate(...args) {
    if (new.target === undefined) return new RealDate(frozen).toString();
    return args.length === 0 ? new RealDate(frozen) : new RealDate(...args);
  }
  FrozenDate.now = () => frozen;
  FrozenDate.parse = RealDate.parse.bind(RealDate);
  FrozenDate.UTC = RealDate.UTC.bind(RealDate);
  FrozenDate.prototype = RealDate.prototype;
  Object.setPrototypeOf(FrozenDate, RealDate);
  globalThis.Date = FrozenDate;
})();`;
const IDS = {
  today: "11111111-1111-4111-8111-111111111111",
  soon: "22222222-2222-4222-8222-222222222222",
  later: "33333333-3333-4333-8333-333333333333",
  closed: "44444444-4444-4444-8444-444444444444",
  open: "55555555-5555-4555-8555-555555555555",
  unknown: "66666666-6666-4666-8666-666666666666",
  submitted: "77777777-7777-4777-8777-777777777777",
  page1: "88888888-8888-4888-8888-888888888888",
};
const item = (id, title, deadline, status = "PREPARING", submittedOn = null) => ({
  id, companyName: "합성회사", postingTitle: title, deadline, submissionStatus: status, submittedOn, revision: 1,
});
const PAGE0 = [
  item(IDS.today, "오늘마감공고", { kind: "DATE", date: "2026-12-28", closesAt: null }),
  item(IDS.soon, "임박마감공고", { kind: "DATE", date: "2026-12-30", closesAt: null }),
  item(IDS.later, "이후마감공고", { kind: "DATE", date: "2027-01-05", closesAt: null }),
  item(IDS.closed, "지난마감공고", { kind: "DATE", date: "2026-12-27", closesAt: null }),
  item(IDS.open, "상시채용공고", { kind: "OPEN", date: null, closesAt: null }),
  item(IDS.unknown, "미확인마감공고", { kind: "UNKNOWN", date: null, closesAt: null }),
  item("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "당일시각지난공고", { kind: "DATE_TIME", date: null, closesAt: "2026-12-28T02:00:00Z" }),
  item("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "당일시각남은공고", { kind: "DATE_TIME", date: null, closesAt: "2026-12-28T18:00:00+09:00" }),
];
const SUBMITTED = [item(IDS.submitted, "지원완료공고", { kind: "DATE", date: "2026-12-28", closesAt: null }, "SUBMITTED", "2026-12-20")];
const FULL_PAGE0 = [...PAGE0, ...Array.from({ length: 12 }, (_, index) => item(
  `99999999-9999-4999-8999-${String(index).padStart(12, "0")}`,
  `추가합성공고${index}`, { kind: "OPEN", date: null, closesAt: null },
))];
const SEARCH_TERM = "백엔드 C++ & 100%";
const EDIT_MEMO = "검색 목록 복귀 확인";
let allowEdit = false;
let savedEdit = null;
const PAGE1 = [item(IDS.page1, "두번째페이지공고", { kind: "OPEN", date: null, closesAt: null })];
const mock = { mode: "ok", list: [], lastItems: [], details: [], writes: 0, unexpected: 0, pending: 0 };
const counters = { pass: 0, fail: 0 };

function usage() {
  return "Usage: node scripts/check-application-list-browser.mjs [--url URL] [--browser PATH]\n  --url localhost page URL (default http://localhost:3000/applications)\n  --browser Chrome executable path\nSynthetic CDP fixtures only. Does not verify real server sorting, auth, or backend.";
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

function listBody(query) {
  const page = Number(query.page);
  const size = Number(query.size);
  if (mock.mode === "malformed-summary") {
    return { items: [{ id: "not-a-uuid", companyName: "x" }], page, size, totalPages: 1, totalElements: 1 };
  }
  if (mock.mode === "malformed-page") {
    return { items: PAGE0, page, size: 0, totalPages: 1, totalElements: 6 };
  }
  if (mock.mode === "empty") return { items: [], page, size, totalPages: 0, totalElements: 0 };
  if (query.q === SEARCH_TERM) {
    const match = { ...PAGE0[0], postingTitle: SEARCH_TERM };
    return { items: [match], page, size, totalPages: 1, totalElements: 1 };
  }
  if (query.submissionStatus === "SUBMITTED") {
    return { items: SUBMITTED, page, size, totalPages: 1, totalElements: 1 };
  }
  if (query.deadline === "TODAY") {
    return { items: [PAGE0[0]], page, size, totalPages: 1, totalElements: 1 };
  }
  const items = page === 1 ? PAGE1 : FULL_PAGE0;
  return { items, page, size, totalPages: 2, totalElements: 21 };
}

function localhostApi(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (!parsed.pathname.startsWith("/api/")) return null;
    if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") return { leak: true, parsed };
    return { leak: false, parsed };
  } catch {
    return String(rawUrl).includes("/api/") ? { leak: true, parsed: null } : null;
  }
}

async function fulfill(cdp, requestId, response) {
  await cdp.send("Fetch.fulfillRequest", {
    requestId, responseCode: response.status, responseHeaders: response.headers, body: response.body,
  });
}

async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  if (allowEdit && !savedEdit && method === "PUT" && pathname === `/api/applications/${IDS.today}` && !parsed.search) {
    const csrf = Object.entries(params.request.headers).find(([key]) => key.toLowerCase() === "x-csrf-token");
    const body = JSON.parse(params.request.postData);
    if (csrf?.[1] !== "synthetic-csrf" || body.memo !== EDIT_MEMO || body.postingTitle !== SEARCH_TERM
        || body.revision !== 1 || "list" in body || "q" in body) throw new Error("Invalid synthetic edit request");
    savedEdit = { ...mock.lastItems[0], ...body, revision: 2, submittedPosting: null };
    return fulfill(cdp, params.requestId, json(200, savedEdit));
  }
  if (method !== "GET" && method !== "HEAD") {
    mock.writes += 1;
    await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
    return;
  }
  if (pathname === "/api/auth/status") return fulfill(cdp, params.requestId, json(200, { googleConfigured: true }));
  if (pathname === "/api/auth/session") return fulfill(cdp, params.requestId, json(200, { authenticated: true, displayName: "합성사용자" }));
  if (pathname === "/api/auth/csrf") return fulfill(cdp, params.requestId, json(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
  if (pathname === "/api/schedules/upcoming") {
    return fulfill(cdp, params.requestId, json(200, { items: [], asOf: FROZEN }));
  }
  if (pathname === "/api/applications") {
    const query = Object.fromEntries(parsed.searchParams.entries());
    mock.list.push(query);
    console.log(`LIST_QUERY ${parsed.search}`);
    if (mock.mode === "401") return fulfill(cdp, params.requestId, json(401, { code: "UNAUTHORIZED" }));
    if (mock.mode === "503") return fulfill(cdp, params.requestId, json(503, { code: "UNAVAILABLE" }));
    const body = listBody(query);
    mock.lastItems = Array.isArray(body.items) ? body.items : [];
    return fulfill(cdp, params.requestId, json(200, body));
  }
  const detailMatch = /^\/api\/applications\/([^/]+)$/.exec(pathname);
  if (detailMatch) {
    const id = detailMatch[1];
    mock.details.push({ id, search: parsed.search, method });
    if (parsed.search) {
      mock.unexpected += 1;
      return fulfill(cdp, params.requestId, json(400, { code: "INVALID_QUERY" }));
    }
    const summary = mock.lastItems.find(item => item.id === id);
    if (!summary) return fulfill(cdp, params.requestId, json(404, { code: "NOT_FOUND" }));
    if (savedEdit?.id === id) return fulfill(cdp, params.requestId, json(200, savedEdit));
    const body = { ...summary, sourceUrl: null, jobDescription: "합성업무본문",
      qualifications: null, memo: null, submittedPosting: null };
    return fulfill(cdp, params.requestId, json(200, body));
  }
  mock.unexpected += 1;
  return fulfill(cdp, params.requestId, json(404, { code: "NOT_FOUND" }));
}

async function enableMocks(cdp) {
  const wasCancelled = trackCancelledReads(cdp);
  cdp.on((message) => {
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    mock.pending += 1;
    void (async () => {
      try {
        const hit = localhostApi(params.request?.url || "");
        if (!hit) {
          await cdp.send("Fetch.continueRequest", { requestId: params.requestId });
          return;
        }
        if (hit.leak || !hit.parsed) {
          mock.unexpected += 1;
          await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
          return;
        }
        await handleApi(cdp, params, hit.parsed);
      } catch (error) {
        if (await wasCancelled(params, error)) return;
        mock.unexpected += 1;
        try { await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" }); } catch { /* already handled */ }
        console.error(`MOCKED_API handler error: ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        mock.pending -= 1;
      }
    })();
  });
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
}

async function readUi(cdp) {
  return evaluate(cdp, `(() => {
    const selects = [...document.querySelectorAll(".list-filters select")].map((el) => el.value);
    const cards = [...document.querySelectorAll("article.status-card")].map((card) => {
      const deadline = card.querySelector(".deadline");
      const style = deadline ? getComputedStyle(deadline) : null;
      return {
        title: card.querySelector("h2")?.textContent || "",
        text: card.innerText || "",
        deadline: deadline?.textContent || "",
        color: style?.color || "",
        weight: style ? Number(style.fontWeight) : 0,
      };
    });
    return {
      href: location.href,
      searchTerm: document.querySelector("input[name=q]")?.value,
      editReady: !!document.querySelector("#edit-memo:enabled") && !!document.querySelector("button[type=submit]:enabled"),
      status: [...document.querySelectorAll("[role='status']")].map((el) => el.textContent || "").join("\\n"),
      alert: [...document.querySelectorAll("[role='alert']")].map((el) => el.textContent || "").join("\\n"),
      selects,
      cards,
      body: document.body.innerText || "",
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

function lastList() {
  return mock.list[mock.list.length - 1] || null;
}

function assertQuery(expected, name) {
  const got = lastList();
  const keys = ["page", "size", "submissionStatus", "sort", "deadline", "q"];
  if (!got || keys.some((key) => String(got[key]) !== String(expected[key]))) {
    throw new Error(`${name}: expected ${JSON.stringify(expected)} got ${JSON.stringify(got)}`);
  }
}

async function setSelect(cdp, index, value) {
  const ok = await evaluate(cdp, `(() => {
    const select = document.querySelectorAll(".list-filters select")[${index}];
    if (!select || ![...select.options].some(option => option.value === ${JSON.stringify(value)})) return false;
    select.value = ${JSON.stringify(value)};
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Could not set filter select ${index}=${value}`);
}

async function clickText(cdp, selector, text) {
  const ok = await evaluate(cdp, `(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => (item.textContent || "").trim() === ${JSON.stringify(text)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!ok) throw new Error(`Could not click ${text}`);
}

async function exerciseListDetailReturn(cdp, { id, title, query, restored, name }) {
  const list = new URL((await readUi(cdp)).href);
  assertQuery(query, name);
  const before = mock.details.length;
  await clickText(cdp, "article.status-card h2 a", title);
  for (const attempt of [0, 1]) {
    const detailCount = attempt ? mock.details.length : before;
    if (attempt) await cdp.send("Page.reload", { ignoreCache: true });
    const detail = await waitIdle(cdp, ui => mock.details.length > detailCount
      && ui.cards[0]?.title === title && new URL(ui.href).pathname === "/applications/" + id,
      15000, name + " detail");
    const request = mock.details.at(-1);
    if (request.id !== id || request.search || request.method !== "GET"
        || new URL(detail.href).search !== list.search) throw new Error(name + " incorrect detail navigation");
    pass(name + (attempt ? "-detail-reload" : "-detail-open"));
  }
  const beforeReturn = mock.list.length;
  await clickText(cdp, "a", "지원 목록");
  await waitIdle(cdp, ui => mock.list.length > beforeReturn && ui.href === list.href && restored(ui),
    15000, name + " return");
  assertQuery(query, name + "-return");
  pass(name + "-return-restores-query-controls-cards");
}

async function exerciseEditReturn(cdp, query) {
  const list = new URL((await readUi(cdp)).href);
  const detail = list.origin + "/applications/" + IDS.today;
  const onDetail = ui => ui.href === detail + list.search && ui.cards[0]?.title === SEARCH_TERM;
  const onEdit = ui => ui.editReady && ui.href.startsWith(detail + "/edit?")
    && new URL(ui.href).searchParams.get("list") === list.search.slice(1);
  await clickText(cdp, "article.status-card h2 a", SEARCH_TERM);
  await waitIdle(cdp, onDetail, 15000, "detail before edit");
  await clickText(cdp, "a", "지원 내용 수정");
  await waitIdle(cdp, onEdit, 15000, "edit with list context");
  const beforeReload = mock.details.length;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitIdle(cdp, ui => mock.details.length > beforeReload && onEdit(ui), 15000, "edit after reload");
  await clickText(cdp, "a", "지원 상세");
  await waitIdle(cdp, onDetail, 15000, "edit cancel");
  pass("edit-reload-cancel-preserves-search");

  await clickText(cdp, "a", "지원 내용 수정");
  await waitIdle(cdp, onEdit, 15000, "edit before save");
  await evaluate(cdp, `(() => {
    const input = document.getElementById("edit-memo");
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(input, ${JSON.stringify(EDIT_MEMO)});
    input.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  allowEdit = true;
  try {
    await clickText(cdp, "button", "지원 내용 저장");
    await waitIdle(cdp, ui => savedEdit && onDetail(ui) && ui.body.includes(EDIT_MEMO), 15000, "saved edit detail");
  } finally {
    allowEdit = false;
  }
  pass("edit-save-preserves-detail-query");
  await clickText(cdp, "a", "지원 목록");
  await waitIdle(cdp, ui => ui.href === list.href && ui.searchTerm === SEARCH_TERM
    && ui.cards[0]?.title === SEARCH_TERM && ui.selects.join() === "PREPARING,ALL,NEWEST", 15000, "edit list return");
  assertQuery(query, "edit-return");
  pass("edit-save-restores-search-list");
}

async function go(cdp, url) {
  const navigated = await cdp.send("Page.navigate", { url });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);
  await waitForSelector(cdp, "h1", 20000);
}

function pass(name) { counters.pass += 1; console.log(`PASS ${name}`); }

async function exercise(cdp, pageUrl) {
  const origin = new URL(pageUrl);
  const listUrl = `${origin.origin}/applications`;
  await cdp.send("Network.enable");
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: DATE_FREEZE });
  await enableMocks(cdp);

  mock.mode = "ok";
  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.cards.length === 20 && ui.selects[0] === "PREPARING", 20000, "initial list");
  assertQuery({ page: 0, size: 20, submissionStatus: "PREPARING", sort: "DEADLINE", deadline: "ALL" }, "initial-defaults");
  pass("initial-defaults-transmitted");

  const initial = await readUi(cdp);
  const byTitle = Object.fromEntries(initial.cards.map((card) => [card.title, card]));
  const today = byTitle["오늘마감공고"];
  if (!today?.deadline.includes("오늘 마감") || today.color !== "rgb(180, 35, 24)" || today.weight < 700) {
    throw new Error(`today style/text mismatch: ${JSON.stringify(today)}`);
  }
  pass("today-text-red-bold");
  const soon = byTitle["임박마감공고"];
  if (!soon?.deadline.includes("마감 임박") || soon.color !== "rgb(181, 71, 8)" || soon.color === today.color) {
    throw new Error(`soon style/text mismatch: ${JSON.stringify(soon)}`);
  }
  pass("soon-text-amber");
  if (!byTitle["이후마감공고"]?.deadline.includes("D-8")) throw new Error("later D-8 missing");
  pass("later-d8");
  if (!byTitle["지난마감공고"]?.deadline.includes("마감됨")) throw new Error("closed label missing");
  pass("closed-label");
  if (!byTitle["상시채용공고"]?.deadline.includes("상시 채용")) throw new Error("open label missing");
  pass("open-label");
  if (!byTitle["미확인마감공고"]?.deadline.includes("마감일 확인 필요")) throw new Error("unknown label missing");
  pass("unknown-label");
  const expiredToday = byTitle["당일시각지난공고"];
  if (!expiredToday?.deadline.includes("11:00") || !expiredToday.deadline.includes("마감됨")
    || expiredToday.deadline.includes("오늘 마감") || expiredToday.color === today.color) {
    throw new Error("past same-day instant still shown as today or wrong Seoul time");
  }
  pass("past-same-day-instant-is-closed-without-red");
  const timedToday = byTitle["당일시각남은공고"];
  if (!timedToday?.deadline.includes("18:00") || !timedToday.deadline.includes("오늘 마감")
    || timedToday.color !== today.color) throw new Error("future same-day instant should be red with Seoul time");
  pass("future-same-day-instant-is-today-in-seoul");

  await setSelect(cdp, 0, "SUBMITTED");
  await waitIdle(cdp, (ui) => ui.cards.some((card) => card.text.includes("지원 완료") && card.text.includes("2026-12-20")), 15000, "submitted filter");
  assertQuery({ page: 0, size: 20, submissionStatus: "SUBMITTED", sort: "DEADLINE", deadline: "ALL" }, "submitted-filter");
  pass("status-submitted-shows-completed-and-date");

  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.cards.length === 20, 15000, "reset list");
  await setSelect(cdp, 1, "TODAY");
  await waitIdle(cdp, (ui) => ui.cards.length === 1 && ui.cards[0].title === "오늘마감공고", 15000, "today filter");
  await setSelect(cdp, 2, "NEWEST");
  await waitIdle(cdp, (ui) => ui.cards.length === 1 && lastList()?.sort === "NEWEST" && lastList()?.deadline === "TODAY", 15000, "today+newest");
  assertQuery({ page: 0, size: 20, submissionStatus: "PREPARING", sort: "NEWEST", deadline: "TODAY" }, "today-newest");
  pass("deadline-today-and-sort-newest");

  await go(cdp, `${listUrl}?submissionStatus=PREPARING&sort=NEWEST&deadline=ALL`);
  await waitIdle(cdp, (ui) => ui.cards.length === 20 && ui.body.includes("다음"), 15000, "page0 for pagination");
  await clickText(cdp, "nav[aria-label='페이지'] a", "다음");
  await waitIdle(cdp, (ui) => ui.cards.some((card) => card.title === "두번째페이지공고") && lastList()?.page === "1", 15000, "page1");
  assertQuery({ page: 1, size: 20, submissionStatus: "PREPARING", sort: "NEWEST", deadline: "ALL" }, "pagination-filters");
  pass("pagination-preserves-filters");

  const page1Query = { page: 1, size: 20, submissionStatus: "PREPARING", sort: "NEWEST", deadline: "ALL" };
  await exerciseListDetailReturn(cdp, {
    id: IDS.page1,
    title: "두번째페이지공고",
    query: page1Query,
    name: "page1-filters",
    restored: (ui) => ui.cards.length === 1 && ui.cards[0].title === "두번째페이지공고"
      && ui.selects.join() === "PREPARING,ALL,NEWEST" && ui.searchTerm === "",
  });

  const beforeTyping = mock.list.length;
  const draft = `  ${SEARCH_TERM}  `;
  const typeSearch = value => evaluate(cdp, `(() => {
    const input = document.querySelector("input[name=q]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  await typeSearch("가".repeat(101));
  await clickText(cdp, "button", "검색");
  await waitIdle(cdp, ui => ui.alert.includes("100자"), 5000, "search length");
  if (mock.list.length !== beforeTyping) throw new Error("Invalid search sent");
  pass("search-length-error-local");
  await typeSearch(draft);
  await new Promise(resolve => setTimeout(resolve, 500));
  const typed = await readUi(cdp);
  if (mock.list.length !== beforeTyping || new URL(typed.href).searchParams.has("q") || typed.searchTerm !== draft) {
    throw new Error("Search draft changed the list before submission");
  }
  pass("search-typing-does-not-fetch");

  await clickText(cdp, "button", "검색");
  const filters = { page: 0, size: 20, submissionStatus: "PREPARING", sort: "NEWEST", deadline: "ALL" };
  const matches = ui => ui.cards.length === 1 && ui.cards[0].title === SEARCH_TERM
    && new URL(ui.href).searchParams.get("q") === SEARCH_TERM;
  await waitIdle(cdp, matches, 15000, "trimmed search on first page");
  assertQuery({ ...filters, q: SEARCH_TERM }, "search-reset-page0");
  pass("search-submit-preserves-filters-resets-page");

  const beforeSearchReload = mock.list.length;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitIdle(cdp, ui => mock.list.length > beforeSearchReload && matches(ui)
    && ui.searchTerm === SEARCH_TERM, 15000, "search restored");
  assertQuery({ ...filters, q: SEARCH_TERM }, "search-reload");
  pass("search-reload-restores-term");

  const searchQuery = { ...filters, q: SEARCH_TERM };
  await exerciseListDetailReturn(cdp, {
    id: IDS.today,
    title: SEARCH_TERM,
    query: searchQuery,
    name: "search-term",
    restored: (ui) => ui.cards.length === 1 && ui.cards[0].title === SEARCH_TERM
      && ui.searchTerm === SEARCH_TERM && ui.selects.join() === "PREPARING,ALL,NEWEST"
      && new URL(ui.href).searchParams.get("q") === SEARCH_TERM,
  });

  await exerciseEditReturn(cdp, searchQuery);
  await clickText(cdp, "button, a", "검색 지우기");
  await waitIdle(cdp, ui => ui.cards.length === 20 && ui.searchTerm === ""
    && !new URL(ui.href).searchParams.has("q"), 15000, "cleared search");
  assertQuery(filters, "search-clear");
  pass("search-clear-keeps-filters");

  await clickText(cdp, "nav[aria-label='페이지'] a", "다음");
  await waitIdle(cdp, ui => ui.cards.some(card => card.title === "두번째페이지공고")
    && lastList()?.page === "1", 15000, "page1 after clearing search");

  await setSelect(cdp, 0, "SUBMITTED");
  await waitIdle(cdp, (ui) => ui.cards.some((card) => card.title === "지원완료공고") && lastList()?.page === "0", 15000, "filter resets page");
  assertQuery({ page: 0, size: 20, submissionStatus: "SUBMITTED", sort: "NEWEST", deadline: "ALL" }, "filter-reset-page0");
  pass("filter-on-page1-resets-page0");

  await go(cdp, `${listUrl}?submissionStatus=SUBMITTED&sort=NEWEST&deadline=TODAY&page=0`);
  await waitIdle(cdp, (ui) => ui.selects.join() === "SUBMITTED,TODAY,NEWEST" && ui.cards.length === 1, 15000, "URL conditions loaded");
  const beforeReload = mock.list.length;
  await cdp.send("Page.reload", { ignoreCache: true });
  const restored = await waitIdle(cdp, (ui) => mock.list.length > beforeReload && ui.selects[0] === "SUBMITTED" && ui.selects[1] === "TODAY" && ui.selects[2] === "NEWEST" && ui.cards.length >= 1, 15000, "reload restore");
  if (restored.selects.join() !== "SUBMITTED,TODAY,NEWEST") throw new Error("reload did not restore controls");
  pass("page-reload-restores-url-controls");

  mock.mode = "empty";
  await go(cdp, listUrl + "?page=1&sort=NEWEST&q=missing");
  await waitIdle(cdp, ui => ui.status.includes("검색 결과가 없습니다")
    && ui.href === listUrl + "?sort=NEWEST&q=missing" && lastList()?.page === "0", 15000, "missing last page");
  pass("missing-page-preserves-search-and-sort");
  await go(cdp, listUrl + "?q=missing");
  await waitIdle(cdp, ui => ui.status.includes("검색 결과가 없습니다") && ui.cards.length === 0
    && ui.searchTerm === "missing" && ui.body.includes("검색 지우기"), 15000, "empty search");
  pass("search-empty-clearable");
  await go(cdp, listUrl);
  const empty = await waitIdle(cdp, (ui) => ui.status.includes("이 조건에 맞는 지원이 없습니다.") && ui.cards.length === 0, 15000, "empty result");
  if (empty.status.includes("불러오지 못했습니다") || empty.alert) throw new Error("empty result was not distinct");
  pass("empty-result-distinct");

  mock.mode = "401";
  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.status.includes("로그인 후 지원 목록을 확인할 수 있습니다."), 15000, "401 guidance");
  pass("unauthorized-login-guidance");

  mock.mode = "503";
  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.status.includes("지원 목록을 불러오지 못했습니다.") && ui.body.includes("다시 시도"), 15000, "503 failure");
  mock.mode = "ok";
  await clickText(cdp, "button", "다시 시도");
  await waitIdle(cdp, (ui) => ui.cards.length === 20, 15000, "retry recover");
  pass("failure-retry-recovers");

  mock.mode = "malformed-summary";
  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.status.includes("지원 응답을 확인하지 못했습니다."), 15000, "malformed summary");
  mock.mode = "malformed-page";
  await go(cdp, listUrl);
  await waitIdle(cdp, (ui) => ui.status.includes("지원 응답을 확인하지 못했습니다."), 15000, "malformed page");
  pass("malformed-summary-and-page-rejected");

  mock.mode = "ok";
  const beforeInvalid = mock.list.length;
  await go(cdp, `${listUrl}?page=-1`);
  await waitIdle(cdp, (ui) => ui.alert.includes("주소의 조회 조건을 확인할 수 없습니다."), 15000, "invalid page alert");
  await sleep(400);
  if (mock.list.length !== beforeInvalid) throw new Error("invalid page=-1 still called list API");
  pass("invalid-url-page-alert-without-list-api");

  if (mock.writes !== 0) throw new Error(`unexpected writes: ${mock.writes}`);
  if (mock.unexpected !== 0) throw new Error(`unexpected API calls: ${mock.unexpected}`);
  if (mock.details.some((entry) => entry.search)) throw new Error("detail API received a query string");
  pass("no-unexpected-writes");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(usage()); return; }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");
  console.log("Synthetic CDP fixtures only. Does not verify real server sorting, auth, or backend.");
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
  if (counters.fail > 0) process.exitCode = 1;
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
