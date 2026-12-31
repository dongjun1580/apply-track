#!/usr/bin/env node
import assert from "node:assert/strict";
import {
  CdpClient, connectWebSocket, createOwnedProfile, discoverPageSocket, evaluate,
  launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser,
  stopChrome, trackCancelledReads, waitFor,
} from "./check-pasted-posting-browser.mjs";

const app = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const captureId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const extractionId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const stamp = "2026-12-30T01:00:00Z";
const base = `/api/applications/${app}/preparation`;
const raw = "안내 문장입니다.\n＊ 지원 동기 (500자)\n\n＊ 직무 관련 경험 (700자)\n＊ 입사후포부(500자)";
const prompts = ["＊ 지원 동기", "＊ 직무 관련 경험", "＊ 입사후포부"];
const file = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", originalName: "question.png",
  mediaType: "image/png", size: 2048, createdAt: stamp,
};
const job = {
  id: extractionId, kind: "QUESTION_CAPTURE", applicationId: app, captureId, file,
  status: "SUCCEEDED", engine: "tesseract-5.5.6-kor-eng", pipelineVersion: "capture-ocr-v1",
  failureCode: null, retryOf: null, charCount: raw.length, completeness: "UNVERIFIED",
  warnings: ["OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"], sourceHidden: false,
  revision: 2, createdAt: stamp, startedAt: stamp, finishedAt: stamp,
};
const view = {
  applicationId: app, submissionStatus: "PREPARING", revision: 1, automaticExtractionAvailable: true,
  captures: [{ id: captureId, position: 1, file, createdAt: stamp }], questions: [],
};
const writes = [];
let reads = 0;
let passed = 0;
function pass(name) { passed++; console.log("PASS", name); }

function response(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  const page = { page: 0, size: Number(url.searchParams.get("size")), totalElements: 1, totalPages: 1 };
  if (request.method === "PUT" && path === base + "/questions") {
    const payload = JSON.parse(request.postData);
    writes.push(payload);
    if (writes.length === 1) return [400, { code: "INVALID_REQUEST" }];
    assert.equal(writes.length, 2);
    assert.deepEqual(payload, writes[0]);
    view.questions = payload.questions.map((q, i) => ({ ...q, position: i + 1 }));
    view.revision++;
    return [200, view];
  }
  assert.equal(request.method, "GET");
  switch (path) {
    case "/api/auth/status": return [200, { googleConfigured: true }];
    case "/api/auth/session": return [200, { authenticated: true, displayName: "Synthetic user" }];
    case "/api/auth/csrf": return [200, { token: "synthetic", headerName: "X-CSRF-TOKEN" }];
    case base: reads++; return [200, view];
    case base + "/extractions": return [200, { ...page, items: [job] }];
    case base + "/extractions/" + extractionId: return [200, job];
    case base + "/extractions/" + extractionId + "/preview":
      return [200, { ...page, items: [{ position: 1, text: raw }], captureId, extractionId,
        completeness: job.completeness, warnings: job.warnings }];
    default: throw new Error("Unexpected request " + path);
  }
}

async function check(cdp) {
  const cancelled = trackCancelledReads(cdp);
  const errors = [];
  let pending = 0;
  async function handle(params) {
    try {
      const [responseCode, data] = response(params.request);
      await cdp.send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: Buffer.from(JSON.stringify(data)).toString("base64") });
    } catch (error) {
      if (!await cancelled(params, error)) {
        errors.push(error.message);
        await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" }).catch(() => {});
      }
    } finally { pending--; }
  }
  cdp.on(message => {
    if (message.method !== "Fetch.requestPaused") return;
    pending++;
    void handle(message.params);
  });
  await cdp.send("Network.enable");
  await cdp.send("Page.enable");
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/*", requestStage: "Request" }] });
  const text = () => evaluate(cdp, "document.body.innerText");
  const click = label => evaluate(cdp, `[...document.querySelectorAll('button')].find(
    b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled).click()`);
  const cards = () => evaluate(cdp, `[...document.querySelectorAll(".question-summary strong")].map(x => x.textContent)`);
  const visible = label => waitFor(async () => (await text()).includes(label), 20000, label);
  const listQ = "합성 검색";
  const listValue = new URLSearchParams({ page: "2", sort: "NEWEST", q: listQ }).toString();
  const listLabels = ["지원 목록", "지원 상세", "기본 문서 선택", "캡처 판독 이력", "자기소개서 초안", "수정안 생성"];
  const listNav = () => evaluate(cdp, `[...document.querySelectorAll("a")].flatMap(a => {
    const text = a.textContent.trim();
    return ${JSON.stringify(listLabels)}.includes(text) ? [{ text, href: a.getAttribute("href") || "" }] : [];
  })`);
  async function assertListNav() {
    const items = await listNav();
    const href = label => {
      const found = items.find(item => item.text === label);
      assert.ok(found?.href, label);
      return new URL(found.href, "http://localhost:3000");
    };
    for (const [label, path] of [["지원 목록", "/applications"], ["지원 상세", `/applications/${app}`]]) {
      const url = href(label);
      assert.equal(url.pathname, path);
      assert.equal(url.searchParams.has("list"), false);
      assert.equal(url.searchParams.toString(), listValue);
    }
    for (const [label, path] of [
      ["기본 문서 선택", `/applications/${app}/preparation/sources`],
      ["캡처 판독 이력", `/applications/${app}/preparation/capture-history`],
      ["자기소개서 초안", `/applications/${app}/letters`],
      ["수정안 생성", `/applications/${app}/letter-generations`],
    ]) {
      const url = href(label);
      assert.equal(url.pathname, path);
      assert.equal(url.searchParams.get("list"), listValue);
    }
  }
  await cdp.send("Page.navigate", {
    url: `http://localhost:3000/applications/${app}/preparation?${new URLSearchParams({ list: listValue })}`,
  });
  await visible("3개 문항으로 나눠서 추가");
  assert.deepEqual(await cards(), []);
  await click("3개 문항으로 나눠서 추가");
  await waitFor(async () => (await cards()).length === 3, 5000, "three questions");
  assert.deepEqual(await cards(), prompts);
  pass("ocr-split-without-preamble");
  await assertListNav();
  pass("list-context-nav-hrefs");
  await click("3개 문항으로 나눠서 추가");
  await visible("이미 추가한 문항");
  assert.deepEqual(await cards(), prompts);
  assert.equal(writes.length, 0);
  pass("no-duplicate-or-automatic-save");
  await click("수정하기");
  await waitFor(() => evaluate(cdp, "document.querySelector('.question-fields input')?.value === '500'"), 5000, "edit");
  await evaluate(cdp, `(() => {
    const field = document.querySelector(".question-fields input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "450");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  await click("문항 저장");
  await visible("문항을 저장하지 못했습니다");
  assert.equal(await evaluate(cdp, "document.querySelector('.question-fields input').value"), "450");
  pass("save-failure-preserves-edited-limit");
  const { questions, revision } = writes[0];
  assert.equal(revision, 1);
  assert.deepEqual(questions.map(q => q.prompt), prompts);
  assert.deepEqual(questions.map(q => q.limitValue), [450, 700, 500]);
  assert.equal(new Set(questions.map(q => q.id)).size, 3);
  assert.ok(questions.every(q => q.confirmed && q.limitUnit === "CHARACTERS" && q.spacePolicy === "UNKNOWN"));
  pass("save-exact-prompts-limits-and-confirmations");
  await click("문항 저장");
  await visible("문항을 저장했습니다");
  assert.deepEqual(writes[1], writes[0]);
  pass("retry-same-ids-and-revision");
  const before = reads;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(async () => reads > before && (await cards()).length === 3, 15000, "saved questions");
  assert.deepEqual(await cards(), prompts);
  assert.ok((await text()).includes("450자"));
  pass("reload-restores-edited-questions");
  await assertListNav();
  pass("list-context-reload-keeps-hrefs");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  await visible("3개 문항으로 나눠서 추가");
  assert.ok(await evaluate(cdp, "document.documentElement.scrollWidth <= innerWidth + 1"));
  pass("mobile-no-overflow");
  await waitFor(() => pending === 0, 5000, "pending requests");
  assert.deepEqual(errors, []);
  assert.equal(writes.length, 2);
  pass("only-expected-synthetic-requests");
}

if (process.argv.includes("--help")) {
  console.log("Usage: node scripts/check-preparation-browser.mjs (localhost:3000, synthetic OCR and storage only)");
  process.exit(0);
}
const prefix = "preparation-check-";
const profile = createOwnedProfile(prefix);
let child, cdp;
try {
  child = launchChrome(resolveBrowser(""), profile);
  const socket = await discoverPageSocket(await readDevToolsActivePort(profile));
  cdp = new CdpClient(await connectWebSocket(socket));
  await check(cdp);
  console.log(`PASS ${passed}\nFAIL 0`);
} finally {
  await stopChrome(child, cdp);
  await removeOwnedProfile(profile, prefix);
}
