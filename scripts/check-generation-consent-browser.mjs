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
const SUCCEEDED_JOB_ID = "f2345678-1234-1234-1234-123456789012";
const IMPORTED_LETTER_ID = "02345678-1234-1234-1234-123456789012";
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
const BILLING_POLICY = {
  version: "openai-letter-v1",
  providerName: "OpenAI",
  modelName: "gpt-5.4-mini-2026-03-17",
  currency: "USD",
  monthlyLimitMicros: 5000000,
  perCallLimitMicros: 100000,
  inputRateMicrosPerMillion: 750000,
  outputRateMicrosPerMillion: 4500000,
  maxOutputTokens: 8000,
  store: false,
  trainingOptIn: false,
  dataPolicyUrl: "https://developers.openai.com/api/docs/guides/your-data",
  retentionNotice: "기본 비학습, 일부 로그 최대 30일, 예외 있음",
};
const BILLING_BUDGET_OPEN = {
  periodStart: "2026-12-01",
  spentMicros: 200000,
  reservedMicros: 100000,
  remainingMicros: 4700000,
  blocked: false,
};
const BILLING_BUDGET_BLOCKED = {
  periodStart: "2026-12-01",
  spentMicros: 200000,
  reservedMicros: 100000,
  remainingMicros: 0,
  blocked: true,
};
const CAP_BILLING = {
  available: true,
  policyVersion: BILLING_POLICY.version,
  providerName: BILLING_POLICY.providerName,
  modelName: BILLING_POLICY.modelName,
  policy: BILLING_POLICY,
  budget: BILLING_BUDGET_OPEN,
};
const CAP_BILLING_BLOCKED = {
  available: true,
  policyVersion: BILLING_POLICY.version,
  providerName: BILLING_POLICY.providerName,
  modelName: BILLING_POLICY.modelName,
  policy: BILLING_POLICY,
  budget: BILLING_BUDGET_BLOCKED,
};
const CAP_UNAVAILABLE_PUBLIC = {
  available: false,
  policyVersion: null,
  providerName: null,
  modelName: null,
  policy: BILLING_POLICY,
  budget: BILLING_BUDGET_OPEN,
};
const COST_LIMITS_TEXT = "앱 월 한도 $5 · 호출당 상한 $0.10 · 출력 상한 8000토큰";
const COST_USAGE_TEXT = "앱 계산 사용액 $0.20 · 예약·보류 $0.10 · 남은 예산 $4.70";
const COST_BLOCKED_USAGE_TEXT = "앱 계산 사용액 $0.20 · 예약·보류 $0.10 · 남은 예산 $0";
const NO_TRAINING_TEXT = "API 데이터는 기본적으로 모델 학습에 쓰이지 않습니다.";
const BLOCKED_NOTE = "사용액 확인이 필요해 새 생성 요청이 중단되었습니다. 이전 요청의 결과 확인은 계속할 수 있습니다.";
const BUDGET_STOP_NOTE = "이번 달 앱 계산 예산이 남아 있지 않아 새 요청을 보낼 수 없습니다.";
const UNAVAILABLE_PUBLIC_NOTE = "생성 제공자 키가 없거나 아직 켜지지 않았습니다. 공개된 비용과 보관 정책은 확인할 수 있습니다.";
const COLLECTION_BILLING_CONSENT = "위에 표시한 제공자·모델·비용·보관 정책과 파일명·버전·회사·모집명, 검토된 본문·확인 문항을 외부로 보내는 데 동의합니다.";
const RETRY_BILLING_CONSENT = "위에 표시한 현재 제공자·모델·비용·보관 정책과 고정된 입력의 외부 전송에 다시 동의합니다.";

const counters = { pass: 0, fail: 0 };
const mock = {
  capability: CAP_A,
  postMode: "policy409",
  posts: [],
  imports: [],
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

function succeededJobView(id) {
  return {
    ...jobView(id, "SUCCEEDED", null),
    candidate: {
      answers: [{
        questionId: QUESTION_ID, text: "합성 수정안 답변", usedSourceKinds: ["RESUME", "POSTING", "QUESTION"],
      }],
      warnings: ["사실 여부는 사용자가 확인해야 합니다."],
    },
  };
}

function importedLetterView() {
  return {
    id: IMPORTED_LETTER_ID, applicationId: APP_ID, origin: "AI", status: "DRAFT", revision: 0,
    preparationRevision: 7, confirmedAt: null, parentLetterId: null, generationJobId: SUCCEEDED_JOB_ID,
    posting: POSTING,
    inputs: JOB_INPUTS.map((input) => ({
      kind: input.kind, documentId: input.documentId, documentVersionId: input.documentVersionId,
      versionNo: input.versionNo, documentTitle: input.documentTitle, file: input.file,
    })),
    answers: [{
      questionId: QUESTION_ID, position: 1, prompt: "지원 동기를 작성해 주세요.",
      limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", text: "합성 수정안 답변",
    }],
    createdAt: STAMP, updatedAt: STAMP,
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
    if (jobMatch[1] === SUCCEEDED_JOB_ID) {
      return fulfill(cdp, params.requestId, jsonResponse(200, succeededJobView(SUCCEEDED_JOB_ID)));
    }
    return fulfill(cdp, params.requestId, jsonResponse(404, { code: "NOT_FOUND" }));
  }
  const importMatch = new RegExp(`^/api/applications/${APP_ID}/letter-generations/([0-9a-f-]{36})/import$`, "i").exec(pathname);
  if (method === "POST" && importMatch) {
    const body = await readPostBody(cdp, params);
    mock.imports.push({ jobId: importMatch[1], body });
    if (importMatch[1] === SUCCEEDED_JOB_ID) {
      return fulfill(cdp, params.requestId, jsonResponse(201, importedLetterView()));
    }
    return fulfill(cdp, params.requestId, jsonResponse(404, { code: "NOT_FOUND" }));
  }
  if (method === "GET" && pathname === `/api/applications/${APP_ID}/letters/${IMPORTED_LETTER_ID}`) {
    return fulfill(cdp, params.requestId, jsonResponse(200, importedLetterView()));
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

async function labelText(cdp, id) {
  return evaluate(cdp, `document.querySelector(${JSON.stringify(`label[for="${id}"]`)})?.innerText ?? ""`);
}

async function policyLinkHref(cdp) {
  return evaluate(cdp, `document.querySelector(${JSON.stringify(`a[href="${BILLING_POLICY.dataPolicyUrl}"]`)})?.getAttribute("href") ?? null`);
}

function billingPanelMatches(text, usageText) {
  return text.includes("비용과 보관 정책")
    && text.includes(`제공자 ${BILLING_POLICY.providerName} · 모델 ${BILLING_POLICY.modelName} · 정책 ${BILLING_POLICY.version}`)
    && text.includes(COST_LIMITS_TEXT)
    && text.includes(usageText)
    && text.includes(NO_TRAINING_TEXT)
    && text.includes("학습 사용 동의는 선택하지 않음")
    && text.includes(BILLING_POLICY.retentionNotice)
    && text.includes(BILLING_POLICY.dataPolicyUrl);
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

async function waitBillingPanel(cdp, usageText, timeoutMessage) {
  await waitFor(async () => billingPanelMatches(await pageText(cdp), usageText), 10000, timeoutMessage);
}

async function prepareCollectionForm(cdp) {
  await waitForSelector(cdp, "#incomplete-source-ack", 20000);
  await waitForSelector(cdp, "#extraction-RESUME");
  await setSelect(cdp, "extraction-RESUME", RESUME_EXT_B);
  await setSelect(cdp, "extraction-COVER_LETTER", COVER_EXT_B);
}

async function reloadCollectionCapability(cdp) {
  await clickButton(cdp, "다음");
  await waitFor(async () => (await pageText(cdp)).includes("2 페이지"), 10000, "billing list page 2");
  await clickButton(cdp, "이전");
  await waitFor(async () => (await pageText(cdp)).includes("1 페이지"), 10000, "billing list page 1");
}

async function exerciseBillingCollection(cdp, origin) {
  mock.capability = CAP_BILLING;
  mock.postMode = "policy409";
  mock.posts = [];
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations`);
  await waitSignedIn(cdp);
  await prepareCollectionForm(cdp);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "collection billing panel");
  const shown = await pageText(cdp);
  const consent = await labelText(cdp, "external-transmission-ack");
  const policyHref = await policyLinkHref(cdp);
  if (shown.includes(COST_LIMITS_TEXT)) pass("billing-collection-displays-monthly-and-call-limits");
  else fail("billing-collection-displays-monthly-and-call-limits", shown.slice(0, 240));
  if (shown.includes(COST_USAGE_TEXT)) pass("billing-collection-displays-spent-reserved-remaining");
  else fail("billing-collection-displays-spent-reserved-remaining", shown.slice(0, 240));
  if (shown.includes(NO_TRAINING_TEXT) && shown.includes(BILLING_POLICY.retentionNotice)
    && shown.includes(BILLING_POLICY.dataPolicyUrl) && policyHref === BILLING_POLICY.dataPolicyUrl) {
    pass("billing-collection-displays-retention-url-and-no-training");
  } else fail("billing-collection-displays-retention-url-and-no-training", JSON.stringify({ policyHref, snippet: shown.slice(0, 240) }));
  if (consent.includes("비용") && consent.includes("보관") && consent.includes(COLLECTION_BILLING_CONSENT)) {
    pass("billing-collection-consent-mentions-cost-and-retention");
  } else fail("billing-collection-consent-mentions-cost-and-retention", consent);

  await ensureChecked(cdp, "incomplete-source-ack");
  await ensureChecked(cdp, "external-transmission-ack");
  await waitFor(async () => !(await buttonState(cdp, "수정안 생성 요청")).disabled, 5000, "billing generate enabled");
  await clickButton(cdp, "수정안 생성 요청");
  await waitFor(() => mock.posts.length === 1, 10000, "billing collection POST");
  const payload = parsePost(mock.posts[0]);
  if (namesMatch(payload, CAP_BILLING) && payload?.retryOf === null) pass("billing-collection-post-uses-fixture-names");
  else fail("billing-collection-post-uses-fixture-names", mock.posts[0]?.body || "missing body");
}

async function exerciseBillingRetry(cdp, origin) {
  mock.capability = CAP_BILLING;
  mock.postMode = "policy409";
  const before = mock.posts.length;
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${FAILED_JOB_ID}`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#retry-incomplete-ack", 20000);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "retry billing panel");
  const shown = await pageText(cdp);
  const consent = await labelText(cdp, "retry-transmission-ack");
  const policyHref = await policyLinkHref(cdp);
  if (shown.includes(COST_LIMITS_TEXT)) pass("billing-retry-displays-monthly-and-call-limits");
  else fail("billing-retry-displays-monthly-and-call-limits", shown.slice(0, 240));
  if (shown.includes(COST_USAGE_TEXT)) pass("billing-retry-displays-spent-reserved-remaining");
  else fail("billing-retry-displays-spent-reserved-remaining", shown.slice(0, 240));
  if (shown.includes(NO_TRAINING_TEXT) && shown.includes(BILLING_POLICY.retentionNotice)
    && shown.includes(BILLING_POLICY.dataPolicyUrl) && policyHref === BILLING_POLICY.dataPolicyUrl) {
    pass("billing-retry-displays-retention-url-and-no-training");
  } else fail("billing-retry-displays-retention-url-and-no-training", JSON.stringify({ policyHref, snippet: shown.slice(0, 240) }));
  if (consent.includes("비용") && consent.includes("보관") && consent.includes(RETRY_BILLING_CONSENT)) {
    pass("billing-retry-consent-mentions-cost-and-retention");
  } else fail("billing-retry-consent-mentions-cost-and-retention", consent);

  await ensureChecked(cdp, "retry-incomplete-ack");
  await ensureChecked(cdp, "retry-transmission-ack");
  await clickButton(cdp, "새 요청으로 다시 생성");
  await waitFor(() => mock.posts.length === before + 1, 10000, "billing retry POST");
  const payload = parsePost(mock.posts[before]);
  if (namesMatch(payload, CAP_BILLING) && payload?.retryOf === FAILED_JOB_ID) {
    pass("billing-retry-post-uses-fixture-names");
  } else fail("billing-retry-post-uses-fixture-names", mock.posts[before]?.body || "missing body");
}

async function exerciseBlockedNewRequests(cdp, origin) {
  mock.capability = CAP_BILLING_BLOCKED;
  mock.postMode = "policy409";
  const postsBefore = mock.posts.length;
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations`);
  await waitSignedIn(cdp);
  await prepareCollectionForm(cdp);
  await waitBillingPanel(cdp, COST_BLOCKED_USAGE_TEXT, "blocked collection panel");
  await waitFor(async () => (await pageText(cdp)).includes(BLOCKED_NOTE), 10000, "blocked collection note");
  const collectionText = await pageText(cdp);
  await ensureChecked(cdp, "incomplete-source-ack");
  await ensureChecked(cdp, "external-transmission-ack");
  const collectionCreate = await buttonState(cdp, "수정안 생성 요청");
  if (collectionCreate.present && collectionCreate.disabled && mock.posts.length === postsBefore) {
    pass("billing-blocked-collection-stops-new-request");
  } else fail("billing-blocked-collection-stops-new-request", JSON.stringify({ collectionCreate, posts: mock.posts.length }));
  if (collectionText.includes(BLOCKED_NOTE) && collectionText.includes(BUDGET_STOP_NOTE)
    && collectionText.includes(COST_BLOCKED_USAGE_TEXT)) {
    pass("billing-blocked-collection-shows-honest-note");
  } else fail("billing-blocked-collection-shows-honest-note", collectionText.slice(0, 240));

  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${FAILED_JOB_ID}`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#retry-incomplete-ack", 20000);
  await waitBillingPanel(cdp, COST_BLOCKED_USAGE_TEXT, "blocked retry panel");
  await waitFor(async () => (await pageText(cdp)).includes(BLOCKED_NOTE), 10000, "blocked retry note");
  const retryText = await pageText(cdp);
  await ensureChecked(cdp, "retry-incomplete-ack");
  await ensureChecked(cdp, "retry-transmission-ack");
  const retryCreate = await buttonState(cdp, "새 요청으로 다시 생성");
  if (retryCreate.present && retryCreate.disabled && mock.posts.length === postsBefore) {
    pass("billing-blocked-retry-stops-new-request");
  } else fail("billing-blocked-retry-stops-new-request", JSON.stringify({ retryCreate, posts: mock.posts.length }));
  if (retryText.includes(BLOCKED_NOTE) && retryText.includes(BUDGET_STOP_NOTE)
    && retryText.includes(COST_BLOCKED_USAGE_TEXT)) {
    pass("billing-blocked-retry-shows-honest-note");
  } else fail("billing-blocked-retry-shows-honest-note", retryText.slice(0, 240));
}

async function freezeCollectionRequest(cdp, origin) {
  mock.capability = CAP_BILLING;
  mock.postMode = "network";
  mock.posts = [];
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations`);
  await waitSignedIn(cdp);
  await prepareCollectionForm(cdp);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "freeze billing panel");
  await ensureChecked(cdp, "incomplete-source-ack");
  await ensureChecked(cdp, "external-transmission-ack");
  await waitFor(async () => !(await buttonState(cdp, "수정안 생성 요청")).disabled, 5000, "freeze generate enabled");
  await clickButton(cdp, "수정안 생성 요청");
  await waitFor(() => mock.posts.length === 1, 10000, "billing network-failed POST");
  await waitFor(async () => (await buttonState(cdp, "같은 요청으로 다시 만들기")).present, 10000, "billing frozen retry button");
  return mock.posts[0];
}

async function replayFrozenAfterCapability(cdp, capability, waitText, passName) {
  const frozen = mock.posts[0];
  mock.capability = capability;
  mock.postMode = "policy409";
  await reloadCollectionCapability(cdp);
  await waitFor(async () => (await pageText(cdp)).includes(waitText), 10000, `${passName} capability reload`);
  const retry = await buttonState(cdp, "같은 요청으로 다시 만들기");
  if (!retry.present || retry.disabled) {
    fail(passName, JSON.stringify({ retry, text: (await pageText(cdp)).slice(0, 240) }));
    return;
  }
  await clickButton(cdp, "같은 요청으로 다시 만들기");
  await waitFor(() => mock.posts.length === 2, 10000, `${passName} frozen POST`);
  if (mock.posts[1].body === frozen.body) pass(passName);
  else fail(passName, JSON.stringify({ frozen: frozen.body, retry: mock.posts[1].body }));
}

async function freezeRetryRequest(cdp, origin) {
  mock.capability = CAP_BILLING;
  mock.postMode = "network";
  mock.posts = [];
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${FAILED_JOB_ID}`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#retry-incomplete-ack", 20000);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "freeze retry billing panel");
  await ensureChecked(cdp, "retry-incomplete-ack");
  await ensureChecked(cdp, "retry-transmission-ack");
  await clickButton(cdp, "새 요청으로 다시 생성");
  await waitFor(() => mock.posts.length === 1, 10000, "billing retry network-failed POST");
  await waitFor(async () => (await buttonState(cdp, "같은 요청으로 다시 만들기")).present, 10000, "billing retry frozen button");
  return mock.posts[0];
}

async function replayRetryFrozenAfterCapability(cdp, capability, passName) {
  const frozen = mock.posts[0];
  mock.capability = capability;
  mock.postMode = "policy409";
  const retry = await buttonState(cdp, "같은 요청으로 다시 만들기");
  if (!retry.present || retry.disabled) {
    fail(passName, JSON.stringify({ retry, text: (await pageText(cdp)).slice(0, 240) }));
    return;
  }
  await clickButton(cdp, "같은 요청으로 다시 만들기");
  await waitFor(() => mock.posts.length === 2, 10000, `${passName} frozen POST`);
  if (mock.posts[1].body === frozen.body) pass(passName);
  else fail(passName, JSON.stringify({ frozen: frozen.body, retry: mock.posts[1].body }));
}

async function exerciseFrozenReplay(cdp, origin) {
  await freezeCollectionRequest(cdp, origin);
  await replayFrozenAfterCapability(
    cdp, CAP_BILLING_BLOCKED, BLOCKED_NOTE, "billing-blocked-frozen-replay-sends-exact-body",
  );
  await freezeCollectionRequest(cdp, origin);
  await replayFrozenAfterCapability(
    cdp, CAP_UNAVAILABLE_PUBLIC, UNAVAILABLE_PUBLIC_NOTE, "billing-unavailable-frozen-replay-sends-exact-body",
  );
  await freezeRetryRequest(cdp, origin);
  await replayRetryFrozenAfterCapability(cdp, CAP_BILLING_BLOCKED, "billing-retry-blocked-frozen-replay-sends-exact-body");
  await freezeRetryRequest(cdp, origin);
  await replayRetryFrozenAfterCapability(
    cdp, CAP_UNAVAILABLE_PUBLIC, "billing-retry-unavailable-frozen-replay-sends-exact-body",
  );
}

async function exerciseUnavailableHistoryImport(cdp, origin) {
  mock.capability = CAP_UNAVAILABLE_PUBLIC;
  mock.postMode = "policy409";
  mock.imports = [];
  const postsBefore = mock.posts.length;
  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#incomplete-source-ack", 20000);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "unavailable collection public terms");
  const collectionText = await pageText(cdp);
  const collectionCreate = await buttonState(cdp, "수정안 생성 요청");
  if (billingPanelMatches(collectionText, COST_USAGE_TEXT) && collectionText.includes(UNAVAILABLE_PUBLIC_NOTE)
    && collectionText.includes(COST_LIMITS_TEXT) && collectionCreate.disabled && mock.posts.length === postsBefore) {
    pass("billing-unavailable-collection-displays-public-terms");
  } else fail("billing-unavailable-collection-displays-public-terms", collectionText.slice(0, 240));
  if (collectionText.includes("생성 실패") && collectionText.includes(`제공자 ${HISTORICAL.providerName}`)) {
    pass("billing-unavailable-history-still-listed");
  } else fail("billing-unavailable-history-still-listed", collectionText.slice(0, 240));

  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${FAILED_JOB_ID}`);
  await waitSignedIn(cdp);
  await waitForSelector(cdp, "#retry-heading", 20000);
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "unavailable retry public terms");
  const retryText = await pageText(cdp);
  const retryCreate = await buttonState(cdp, "새 요청으로 다시 생성");
  if (billingPanelMatches(retryText, COST_USAGE_TEXT) && retryText.includes(UNAVAILABLE_PUBLIC_NOTE)
    && retryText.includes(`이 작업의 제공자 ${HISTORICAL.providerName}`) && retryCreate.disabled) {
    pass("billing-unavailable-retry-displays-public-terms");
  } else fail("billing-unavailable-retry-displays-public-terms", retryText.slice(0, 240));

  await navigate(cdp, `${origin}/applications/${APP_ID}/letter-generations/${SUCCEEDED_JOB_ID}`);
  await waitSignedIn(cdp);
  await waitFor(async () => (await pageText(cdp)).includes("수정안 생성 완료 · 가져오기 전"), 20000, "succeeded history job");
  await waitBillingPanel(cdp, COST_USAGE_TEXT, "unavailable succeeded public terms");
  const succeededText = await pageText(cdp);
  const importButton = await buttonState(cdp, "이 수정안을 새 초안으로 가져오기");
  if (succeededText.includes("합성 수정안 답변") && succeededText.includes(UNAVAILABLE_PUBLIC_NOTE)
    && billingPanelMatches(succeededText, COST_USAGE_TEXT) && importButton.present && !importButton.disabled) {
    pass("billing-unavailable-import-still-available");
  } else fail("billing-unavailable-import-still-available", JSON.stringify({ importButton, snippet: succeededText.slice(0, 240) }));
  if (importButton.present && !importButton.disabled) {
    await clickButton(cdp, "이 수정안을 새 초안으로 가져오기");
    await waitFor(() => mock.imports.length === 1, 10000, "unavailable import POST");
  }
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
  await exerciseBillingCollection(cdp, origin);
  await exerciseBillingRetry(cdp, origin);
  await exerciseBlockedNewRequests(cdp, origin);
  await exerciseFrozenReplay(cdp, origin);
  await exerciseUnavailableHistoryImport(cdp, origin);
  if (mock.unexpectedWrites.length === 0) pass("billing-no-unexpected-api-writes");
  else fail("billing-no-unexpected-api-writes", mock.unexpectedWrites.join(", "));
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
  console.log("Legacy 4-field consent cases run first; independent 6-field policy/budget cases follow.");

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
