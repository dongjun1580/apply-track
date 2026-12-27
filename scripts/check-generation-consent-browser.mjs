#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CdpClient, assertLocalhostUrl, clickId, connectWebSocket, createOwnedProfile, discoverPageSocket,
  evaluate, launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser, sleep, stopChrome,
  waitFor, waitForSelector,
} from "./check-pasted-posting-browser.mjs";

const PROFILE_PREFIX = "generation-consent-browser-";
const APP_ID = "12345678-1234-1234-1234-123456789012";
const FAILED_JOB_ID = "22345678-1234-1234-1234-123456789012";
const UNKNOWN_JOB_ID = "32345678-1234-1234-1234-123456789012";
const QUESTION_ID = "42345678-1234-1234-1234-123456789012";
const RESUME_DOC_ID = "52345678-1234-1234-1234-123456789012";
const COVER_DOC_ID = "62345678-1234-1234-1234-123456789012";
const RESUME_VER_ID = "72345678-1234-1234-1234-123456789012";
const COVER_VER_ID = "82345678-1234-1234-1234-123456789012";
const RESUME_FILE_ID = "92345678-1234-1234-1234-123456789012";
const COVER_FILE_ID = "a2345678-1234-1234-1234-123456789012";
const RESUME_EXT_A = "b2345678-1234-1234-1234-123456789012";
const RESUME_EXT_B = "c2345678-1234-1234-1234-123456789012";
const COVER_EXT_A = "d2345678-1234-1234-1234-123456789012";
const COVER_EXT_B = "e2345678-1234-1234-1234-123456789012";
const DEFAULT_ORIGIN = "http://localhost:3000";
const STAMP = "2026-12-22T01:00:00Z";
const CAP_A = { available: true, policyVersion: "letter-generation-v1", providerName: "합성제공자A", modelName: "합성모델A" };
const CAP_B = { available: true, policyVersion: "letter-generation-v1", providerName: "합성제공자B", modelName: "합성모델B" };
const CAP_C = { available: true, policyVersion: "letter-generation-v1", providerName: "합성제공자C", modelName: "합성모델C" };
const HISTORICAL = { providerName: "이전제공자", modelName: "이전모델", policyVersion: "letter-generation-v0" };

const counters = { pass: 0, fail: 0 };
const mock = {
  capability: CAP_A,
  postMode: "policy409",
  posts: [],
  unexpectedWrites: [],
};

function usage() {
  return [
    "Usage: node scripts/check-generation-consent-browser.mjs [--url URL] [--browser PATH]",
    "  --url       localhost origin or generation list URL (default http://localhost:3000)",
    "  --browser   Chrome executable path",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { url: DEFAULT_ORIGIN, browser: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--url" || arg === "--browser") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} requires a value`);
      options[arg.slice(2)] = value;
      index += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function pass(name) {
  counters.pass += 1;
  console.log(`PASS ${name}`);
}

function fail(name, detail) {
  counters.fail += 1;
  console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
}

function fileInfo(id, name) {
  return { id, originalName: name, mediaType: "application/pdf", size: 2048, createdAt: STAMP };
}

function extraction(id, documentId, documentVersionId, versionNo, file, revision) {
  return {
    id, kind: "DOCUMENT_TEXT", documentId, documentVersionId, versionNo, file,
    status: "SUCCEEDED", engine: "pdfbox-3.0.8", pipelineVersion: "doc-text-v1",
    failureCode: null, retryOf: null, charCount: 120, pageCount: 1, completeness: "UNVERIFIED",
    warnings: ["LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED"], reviewed: true, revision,
    reviewedAt: STAMP, createdAt: STAMP, startedAt: STAMP, finishedAt: STAMP,
  };
}

const resumeFile = fileInfo(RESUME_FILE_ID, "resume.pdf");
const coverFile = fileInfo(COVER_FILE_ID, "cover.pdf");
const APPLICATION = {
  id: APP_ID, companyName: "테스트회사", postingTitle: "백엔드", deadline: { kind: "OPEN" },
  submissionStatus: "PREPARING", submittedOn: null, revision: 4, sourceUrl: null,
  jobDescription: "서버 개발", qualifications: null, memo: null, submittedPosting: null,
};
const PREPARATION = {
  applicationId: APP_ID, submissionStatus: "PREPARING", revision: 7, automaticExtractionAvailable: false,
  captures: [],
  questions: [{
    id: QUESTION_ID, position: 1, prompt: "지원 동기를 작성해 주세요.",
    limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", confirmed: true,
  }],
};
const SOURCES = {
  applicationId: APP_ID, submissionStatus: "PREPARING", revision: 7,
  sources: [
    {
      kind: "RESUME", documentId: RESUME_DOC_ID, documentVersionId: RESUME_VER_ID, versionNo: 1,
      documentTitle: "기본 이력서", inLibrary: true, file: resumeFile,
    },
    {
      kind: "COVER_LETTER", documentId: COVER_DOC_ID, documentVersionId: COVER_VER_ID, versionNo: 2,
      documentTitle: "기본 자기소개서", inLibrary: true, file: coverFile,
    },
  ],
};
const RESUME_EXTRACTIONS = [
  extraction(RESUME_EXT_A, RESUME_DOC_ID, RESUME_VER_ID, 1, resumeFile, 1),
  extraction(RESUME_EXT_B, RESUME_DOC_ID, RESUME_VER_ID, 1, resumeFile, 2),
];
const COVER_EXTRACTIONS = [
  extraction(COVER_EXT_A, COVER_DOC_ID, COVER_VER_ID, 2, coverFile, 1),
  extraction(COVER_EXT_B, COVER_DOC_ID, COVER_VER_ID, 2, coverFile, 3),
];
const JOB_INPUTS = [
  {
    kind: "RESUME", documentId: RESUME_DOC_ID, documentVersionId: RESUME_VER_ID, versionNo: 1,
    documentTitle: "기본 이력서", file: resumeFile, extractionId: RESUME_EXT_B, reviewRevision: 2,
  },
  {
    kind: "COVER_LETTER", documentId: COVER_DOC_ID, documentVersionId: COVER_VER_ID, versionNo: 2,
    documentTitle: "기본 자기소개서", file: coverFile, extractionId: COVER_EXT_B, reviewRevision: 3,
  },
];
const JOB_QUESTIONS = [{
  questionId: QUESTION_ID, position: 1, prompt: "지원 동기를 작성해 주세요.",
  limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED",
}];
const POSTING = {
  companyName: "테스트회사", postingTitle: "백엔드", sourceUrl: null,
  jobDescription: "서버 개발", qualifications: null,
};

function jobView(id, status, failureCode) {
  return {
    id, applicationId: APP_ID, status, applicationRevision: 4, preparationRevision: 7,
    policyVersion: HISTORICAL.policyVersion, providerName: HISTORICAL.providerName, modelName: HISTORICAL.modelName,
    retryOf: null, importedLetterId: null, failureCode, createdAt: STAMP, startedAt: STAMP, completedAt: STAMP,
    posting: POSTING, inputs: JOB_INPUTS, questions: JOB_QUESTIONS, candidate: null,
  };
}

function jsonResponse(status, body) {
  return {
    status,
    headers: [
      { name: "Content-Type", value: "application/json; charset=utf-8" },
      { name: "Cache-Control", value: "no-store" },
    ],
    body,
  };
}

function localhostApi(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") return null;
    if (!parsed.pathname.startsWith("/api/")) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function readPostBody(cdp, params) {
  if (typeof params.request?.postData === "string") return params.request.postData;
  try {
    const result = await cdp.send("Fetch.getRequestPostData", { requestId: params.requestId });
    return typeof result.postData === "string" ? result.postData : "";
  } catch {
    return "";
  }
}

async function fulfill(cdp, requestId, response) {
  await cdp.send("Fetch.fulfillRequest", {
    requestId,
    responseCode: response.status,
    responseHeaders: response.headers,
    body: Buffer.from(JSON.stringify(response.body), "utf8").toString("base64"),
  });
}

function extractionPage(versionId, page, size) {
  const items = versionId === RESUME_VER_ID ? RESUME_EXTRACTIONS
    : versionId === COVER_VER_ID ? COVER_EXTRACTIONS : null;
  if (!items) return jsonResponse(404, { code: "NOT_FOUND" });
  return jsonResponse(200, {
    items, page, size, totalElements: items.length, totalPages: 1,
  });
}

function listPage(page, size) {
  const totalElements = 21;
  const count = Math.max(0, Math.min(size, totalElements - page * size));
  const items = Array.from({ length: count }, (_, index) => {
    const id = `${(page * size + index + 1).toString(16).padStart(8, "0")}-1234-1234-1234-123456789012`;
    const item = jobView(id, "FAILED", "PROVIDER_ERROR");
    for (const key of ["posting", "inputs", "questions", "candidate"]) delete item[key];
    return item;
  });
  return jsonResponse(200, {
    items, page, size, totalElements, totalPages: Math.ceil(totalElements / size),
  });
}

async function handleApi(cdp, params, parsed) {
  const method = String(params.request?.method || "GET").toUpperCase();
  const pathname = parsed.pathname;
  console.log(`MOCKED_API ${method} ${pathname}${parsed.search}`);

  if (method === "GET" && pathname === "/api/auth/status") {
    return fulfill(cdp, params.requestId, jsonResponse(200, { googleConfigured: true }));
  }
  if (method === "GET" && pathname === "/api/auth/session") {
    return fulfill(cdp, params.requestId, jsonResponse(200, { authenticated: true, displayName: "합성사용자" }));
  }
  if (method === "GET" && pathname === "/api/auth/csrf") {
    return fulfill(cdp, params.requestId, jsonResponse(200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}`) {
    return fulfill(cdp, params.requestId, jsonResponse(200, APPLICATION));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}/preparation`) {
    return fulfill(cdp, params.requestId, jsonResponse(200, PREPARATION));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}/preparation/sources`) {
    return fulfill(cdp, params.requestId, jsonResponse(200, SOURCES));
  }
  const extractionMatch = /^\/api\/document-versions\/([0-9a-f-]{36})\/extractions$/i.exec(pathname);
  if (method === "GET" && extractionMatch) {
    const page = Number(parsed.searchParams.get("page") || "0");
    const size = Number(parsed.searchParams.get("size") || "20");
    return fulfill(cdp, params.requestId, extractionPage(extractionMatch[1], page, size));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}/letter-generations/capability`) {
    return fulfill(cdp, params.requestId, jsonResponse(200, mock.capability));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}/letter-generations`) {
    const page = Number(parsed.searchParams.get("page") || "0");
    const size = Number(parsed.searchParams.get("size") || "20");
    return fulfill(cdp, params.requestId, listPage(page, size));
  }
  const jobMatch = new RegExp(`^/api/applications/${APP_ID}/letter-generations/([0-9a-f-]{36})$`, "i").exec(pathname);
  if (method === "GET" && jobMatch) {
    if (jobMatch[1] === FAILED_JOB_ID) {
      return fulfill(cdp, params.requestId, jsonResponse(200, jobView(FAILED_JOB_ID, "FAILED", "PROVIDER_ERROR")));
    }
    if (jobMatch[1] === UNKNOWN_JOB_ID) {
      return fulfill(cdp, params.requestId, jsonResponse(200, jobView(UNKNOWN_JOB_ID, "OUTCOME_UNKNOWN", "TIMEOUT")));
    }
    return fulfill(cdp, params.requestId, jsonResponse(404, { code: "NOT_FOUND" }));
  }
  if (method === "POST" && pathname === `/api/applications/${APP_ID}/letter-generations`) {
    const body = await readPostBody(cdp, params);
    mock.posts.push({ body, mode: mock.postMode, capability: { ...mock.capability } });
    if (mock.postMode === "network") {
      await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
      return;
    }
    return fulfill(cdp, params.requestId, jsonResponse(409, {
      code: "GENERATION_POLICY_CHANGED",
      detail: "전송 대상이 바뀌었습니다.",
    }));
  }
  if (method !== "GET" && method !== "HEAD") mock.unexpectedWrites.push(`${method} ${pathname}`);
  return fulfill(cdp, params.requestId, jsonResponse(404, { code: "NOT_FOUND" }));
}

async function enableMocks(cdp) {
  cdp.on((message) => {
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    void (async () => {
      try {
        const parsed = localhostApi(params.request?.url || "");
        if (!parsed) {
          await cdp.send("Fetch.continueRequest", { requestId: params.requestId });
          return;
        }
        await handleApi(cdp, params, parsed);
      } catch (error) {
        try {
          await cdp.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Failed" });
        } catch {
          // The paused request may already have been handled.
        }
        console.error(`MOCKED_API handler error: ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  });
  await cdp.send("Fetch.enable", {
    patterns: [{ urlPattern: "*", requestStage: "Request" }],
  });
}

async function clickButton(cdp, text) {
  const clicked = await evaluate(cdp, `(() => {
    const button = [...document.querySelectorAll("button")].find((item) => (item.textContent || "").trim() === ${JSON.stringify(text)});
    if (!button || button.disabled) return false;
    button.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`Could not click enabled button: ${text}`);
}

async function buttonState(cdp, text) {
  return evaluate(cdp, `(() => {
    const button = [...document.querySelectorAll("button")].find((item) => (item.textContent || "").trim() === ${JSON.stringify(text)});
    return button ? { present: true, disabled: button.disabled } : { present: false, disabled: true };
  })()`);
}

async function readChecked(cdp, id) {
  return evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`);
}

async function readSelect(cdp, id) {
  return evaluate(cdp, `document.getElementById(${JSON.stringify(id)})?.value ?? null`);
}

async function setSelect(cdp, id, value) {
  const changed = await evaluate(cdp, `(() => {
    const element = document.getElementById(${JSON.stringify(id)});
    if (!element) return false;
    element.value = ${JSON.stringify(value)};
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return element.value === ${JSON.stringify(value)};
  })()`);
  if (!changed) throw new Error(`Could not select ${value} on #${id}`);
}

async function pageText(cdp) {
  return evaluate(cdp, "document.body.innerText");
}

async function ensureChecked(cdp, id) {
  await waitForSelector(cdp, `#${id}`);
  if (!(await readChecked(cdp, id))) await clickId(cdp, id);
  await waitFor(() => readChecked(cdp, id), 5000, `#${id} checked`);
}

async function waitSignedIn(cdp) {
  await waitFor(
    () => evaluate(cdp, `(document.body.innerText || "").includes("합성사용자님으로 로그인했습니다.")`),
    20000,
    "mocked signed-in status",
  );
}

async function navigate(cdp, url) {
  const navigated = await cdp.send("Page.navigate", { url });
  if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);
}

function parsePost(entry) {
  try {
    return JSON.parse(entry.body);
  } catch {
    return null;
  }
}

function namesMatch(payload, capability) {
  return payload
    && payload.expectedProviderName === capability.providerName
    && payload.expectedModelName === capability.modelName
    && payload.policyVersion === capability.policyVersion;
}

async function exerciseCollection(cdp, origin) {
  mock.capability = CAP_A;
  mock.postMode = "policy409";
  mock.posts = [];
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#incomplete-source-ack", 20000);
  await waitForSelector(cdp, "#extraction-RESUME");
  await waitFor(
    async () => (await pageText(cdp)).includes(`제공자 ${CAP_A.providerName} · 모델 ${CAP_A.modelName}`),
    10000,
    "capability A names",
  );
  const shownA = await pageText(cdp);
  if (shownA.includes(`현재 전송 대상: 제공자 ${CAP_A.providerName} · 모델 ${CAP_A.modelName}`)) {
    pass("collection-displays-capability-a");
  } else fail("collection-displays-capability-a", shownA.slice(0, 240));

  const createIdle = await buttonState(cdp, "수정안 생성 요청");
  if (createIdle.present && createIdle.disabled) pass("collection-requires-both-consents-initially");
  else fail("collection-requires-both-consents-initially", JSON.stringify(createIdle));

  await clickId(cdp, "incomplete-source-ack");
  const afterOne = await buttonState(cdp, "수정안 생성 요청");
  if (afterOne.disabled) pass("collection-one-consent-still-blocked");
  else fail("collection-one-consent-still-blocked", "generate enabled after one checkbox");

  await setSelect(cdp, "extraction-RESUME", RESUME_EXT_B);
  await setSelect(cdp, "extraction-COVER_LETTER", COVER_EXT_B);
  await ensureChecked(cdp, "incomplete-source-ack");
  await ensureChecked(cdp, "external-transmission-ack");
  await waitFor(async () => !(await buttonState(cdp, "수정안 생성 요청")).disabled, 5000, "generate enabled");
  await clickButton(cdp, "수정안 생성 요청");
  await waitFor(() => mock.posts.length === 1, 10000, "first collection POST");
  const first = parsePost(mock.posts[0]);
  if (namesMatch(first, CAP_A) && first?.retryOf === null) pass("collection-post-uses-displayed-a-names");
  else fail("collection-post-uses-displayed-a-names", mock.posts[0]?.body || "missing body");

  await waitFor(
    async () => (await pageText(cdp)).includes("현재 전송 대상 다시 확인"),
    10000,
    "policy-changed refresh gate",
  );
  const afterPolicy = {
    incomplete: await readChecked(cdp, "incomplete-source-ack"),
    transmission: await readChecked(cdp, "external-transmission-ack"),
    resume: await readSelect(cdp, "extraction-RESUME"),
    cover: await readSelect(cdp, "extraction-COVER_LETTER"),
    retry: await buttonState(cdp, "같은 요청으로 다시 만들기"),
    create: await buttonState(cdp, "수정안 생성 요청"),
    refresh: await buttonState(cdp, "현재 전송 대상 다시 확인"),
    posts: mock.posts.length,
  };
  if (!afterPolicy.incomplete && !afterPolicy.transmission) pass("policy-changed-clears-collection-consents");
  else fail("policy-changed-clears-collection-consents", JSON.stringify(afterPolicy));
  if (afterPolicy.resume === RESUME_EXT_B && afterPolicy.cover === COVER_EXT_B) {
    pass("policy-changed-preserves-extraction-selections");
  } else fail("policy-changed-preserves-extraction-selections", JSON.stringify(afterPolicy));
  if (!afterPolicy.retry.present && afterPolicy.refresh.present && afterPolicy.create.disabled) {
    pass("policy-changed-clears-pending-and-blocks-post");
  } else fail("policy-changed-clears-pending-and-blocks-post", JSON.stringify(afterPolicy));

  mock.capability = CAP_B;
  await clickButton(cdp, "현재 전송 대상 다시 확인");
  await waitFor(
    async () => (await pageText(cdp)).includes(`제공자 ${CAP_B.providerName} · 모델 ${CAP_B.modelName}`),
    10000,
    "capability B names",
  );
  const afterRefresh = {
    text: await pageText(cdp),
    incomplete: await readChecked(cdp, "incomplete-source-ack"),
    transmission: await readChecked(cdp, "external-transmission-ack"),
    create: await buttonState(cdp, "수정안 생성 요청"),
  };
  if (afterRefresh.text.includes(`현재 전송 대상: 제공자 ${CAP_B.providerName} · 모델 ${CAP_B.modelName}`)) {
    pass("explicit-refresh-displays-capability-b");
  } else fail("explicit-refresh-displays-capability-b", afterRefresh.text.slice(0, 240));
  if (!afterRefresh.incomplete && !afterRefresh.transmission && afterRefresh.create.disabled) {
    pass("refresh-keeps-consents-false-until-rechecked");
  } else fail("refresh-keeps-consents-false-until-rechecked", JSON.stringify(afterRefresh));

  mock.postMode = "network";
  await ensureChecked(cdp, "incomplete-source-ack");
  await ensureChecked(cdp, "external-transmission-ack");
  await clickButton(cdp, "수정안 생성 요청");
  await waitFor(() => mock.posts.length === 2, 10000, "network-failed collection POST");
  await waitFor(async () => (await buttonState(cdp, "같은 요청으로 다시 만들기")).present, 10000, "frozen retry button");
  const frozen = mock.posts[1];
  const frozenPayload = parsePost(frozen);
  if (namesMatch(frozenPayload, CAP_B) && frozenPayload?.requestId) pass("network-failure-posts-displayed-b-names");
  else fail("network-failure-posts-displayed-b-names", frozen?.body || "missing body");

  mock.capability = CAP_C;
  await clickButton(cdp, "다음");
  await waitFor(async () => (await pageText(cdp)).includes("2 페이지"), 10000, "list page 2");
  await clickButton(cdp, "이전");
  await waitFor(
    async () => (await pageText(cdp)).includes(`제공자 ${CAP_C.providerName} · 모델 ${CAP_C.modelName}`),
    10000,
    "reloaded capability C",
  );
  mock.postMode = "policy409";
  await clickButton(cdp, "같은 요청으로 다시 만들기");
  await waitFor(() => mock.posts.length === 3, 10000, "frozen retry POST");
  if (mock.posts[2].body === frozen.body) pass("reload-retry-sends-exact-frozen-body");
  else fail("reload-retry-sends-exact-frozen-body", JSON.stringify({ frozen: frozen.body, retry: mock.posts[2].body }));
}

async function exerciseDetail(cdp, origin, jobId, unknown) {
  mock.capability = CAP_C;
  mock.postMode = "policy409";
  const before = mock.posts.length;
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${jobId}`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#retry-incomplete-ack", 20000);
  await waitFor(
    async () => (await pageText(cdp)).includes(`현재 전송 대상: 제공자 ${CAP_C.providerName} · 모델 ${CAP_C.modelName}`),
    10000,
    "detail current capability C",
  );
  const text = await pageText(cdp);
  const label = unknown ? "unknown" : "failed";
  if (text.includes(`이 작업의 제공자 ${HISTORICAL.providerName} · 모델 ${HISTORICAL.modelName}`)) {
    pass(`detail-${label}-shows-historical-job-names`);
  } else fail(`detail-${label}-shows-historical-job-names`, text.slice(0, 240));

  await ensureChecked(cdp, "retry-incomplete-ack");
  await ensureChecked(cdp, "retry-transmission-ack");
  if (unknown) await ensureChecked(cdp, "retry-cost-ack");
  await clickButton(cdp, "새 요청으로 다시 생성");
  await waitFor(() => mock.posts.length === before + 1, 10000, `${label} retry POST`);
  const payload = parsePost(mock.posts[before]);
  if (namesMatch(payload, CAP_C) && payload?.retryOf === jobId
    && payload.expectedProviderName !== HISTORICAL.providerName
    && payload.expectedModelName !== HISTORICAL.modelName
    && payload.possibleDuplicateCostAcknowledged === unknown) {
    pass(`detail-${label}-retry-uses-current-capability-names`);
  } else fail(`detail-${label}-retry-uses-current-capability-names`, mock.posts[before]?.body || "missing body");

  await waitFor(
    async () => (await pageText(cdp)).includes("현재 전송 대상 다시 확인"),
    10000,
    `${label} policy-changed refresh`,
  );
  const acks = {
    incomplete: await readChecked(cdp, "retry-incomplete-ack"),
    transmission: await readChecked(cdp, "retry-transmission-ack"),
    cost: unknown ? await readChecked(cdp, "retry-cost-ack") : false,
    retry: await buttonState(cdp, "같은 요청으로 다시 만들기"),
    create: await buttonState(cdp, "새 요청으로 다시 생성"),
  };
  if (!acks.incomplete && !acks.transmission && !acks.cost) pass(`detail-${label}-policy-changed-resets-acks`);
  else fail(`detail-${label}-policy-changed-resets-acks`, JSON.stringify(acks));
  if (!acks.retry.present && acks.create.disabled) pass(`detail-${label}-policy-changed-requires-refresh`);
  else fail(`detail-${label}-policy-changed-requires-refresh`, JSON.stringify(acks));
}

async function exercise(cdp, origin) {
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await enableMocks(cdp);
  await exerciseCollection(cdp, origin);
  await exerciseDetail(cdp, origin, FAILED_JOB_ID, false);
  await exerciseDetail(cdp, origin, UNKNOWN_JOB_ID, true);
  if (mock.unexpectedWrites.length === 0) pass("no-unexpected-api-writes");
  else fail("no-unexpected-api-writes", mock.unexpectedWrites.join(", "));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }
  if (typeof WebSocket !== "function") throw new Error("This script requires the Node WebSocket builtin");

  const parsed = new URL(assertLocalhostUrl(options.url));
  const origin = parsed.origin;
  const browserPath = resolveBrowser(options.browser);
  const profileDir = createOwnedProfile(PROFILE_PREFIX);
  console.log("MOCKED_API synthetic fixtures only; no real login, account, provider, or storage writes.");
  console.log("This harness does not validate an actual generation provider.");

  let child;
  let cdp;
  try {
    child = launchChrome(browserPath, profileDir);
    child.once("error", (error) => {
      console.error(`Chrome launch failed: ${error.message}`);
    });
    const port = await readDevToolsActivePort(profileDir);
    const pageSocket = await discoverPageSocket(port);
    const socket = await connectWebSocket(pageSocket);
    cdp = new CdpClient(socket);
    await exercise(cdp, origin);
  } finally {
    await stopChrome(child, cdp);
    await removeOwnedProfile(profileDir, PROFILE_PREFIX);
  }

  console.log(`PASS ${counters.pass}`);
  console.log(`FAIL ${counters.fail}`);
  if (counters.fail > 0) process.exitCode = 1;
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return path.resolve(entry) === path.resolve(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  main().catch((error) => {
    counters.fail += 1;
    console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
    console.log(`PASS ${counters.pass}`);
    console.log(`FAIL ${counters.fail}`);
    process.exitCode = 1;
  });
}
