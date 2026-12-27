import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import process from "node:process";
import { proxyBackend } from "../src/lib/backend-proxy.ts";

async function withUpstream(fetchResponse, check) {
  const previousFetch = globalThis.fetch;
  const previousOrigin = process.env.FRONTEND_URL;
  const previousBackend = process.env.BACKEND_URL;
  process.env.FRONTEND_URL = "http://localhost:3000";
  process.env.BACKEND_URL = "http://localhost:8080";
  globalThis.fetch = fetchResponse;
  try { await check(); }
  finally {
    globalThis.fetch = previousFetch;
    if (previousOrigin === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previousOrigin;
    if (previousBackend === undefined) delete process.env.BACKEND_URL;
    else process.env.BACKEND_URL = previousBackend;
  }
}

const applicationId = "12345678-1234-1234-1234-123456789012";
const jobId = "22345678-1234-1234-1234-123456789012";
const letterId = "32345678-1234-1234-1234-123456789012";
const questionId = "42345678-1234-1234-1234-123456789012";
const requestId = "52345678-1234-1234-1234-123456789012";
const resumeVersionId = "62345678-1234-1234-1234-123456789012";
const coverVersionId = "72345678-1234-1234-1234-123456789012";
const resumeExtractionId = "82345678-1234-1234-1234-123456789012";
const coverExtractionId = "92345678-1234-1234-1234-123456789012";

function jsonRequest(path, method = "GET", origin = "http://localhost:3000", body) {
  const headers = { origin, cookie: "JSESSIONID=synthetic", "x-csrf-token": "synthetic-token" };
  if (body) headers["content-type"] = "application/json";
  return new globalThis.Request(`http://0.0.0.0:3000${path}`, { method, body, headers });
}

const file = (id, name) => ({
  id, originalName: name, mediaType: "application/pdf", size: 2048, createdAt: "2026-12-21T01:00:00Z",
});
const capability = { available: false, policyVersion: null, providerName: null, modelName: null };
const transmissionCapability = {
  available: false,
  policyVersion: null,
  providerName: null,
  modelName: null,
  policy: null,
  budget: null,
  transmissionPolicy: {
    version: "gemini-free-v1",
    providerName: "Google Gemini",
    modelName: "gemini-3.5-flash-lite",
    requiresReviewedText: true,
    maxChars: 60000,
    dataPolicyUrl: "https://ai.google.dev/gemini-api/terms",
    notice: "무료 서비스는 제품 개선과 사람 검토에 쓰일 수 있습니다.",
    freeTierOnly: true,
  },
};
const billedCapability = {
  available: false,
  policyVersion: null,
  providerName: null,
  modelName: null,
  policy: {
    version: "openai-letter-v1", providerName: "OpenAI", modelName: "gpt-5.4-mini-2026-03-17", currency: "USD",
    monthlyLimitMicros: 5000000, perCallLimitMicros: 100000, inputRateMicrosPerMillion: 750000,
    outputRateMicrosPerMillion: 4500000, maxOutputTokens: 8000, store: false, trainingOptIn: false,
    dataPolicyUrl: "https://developers.openai.com/api/docs/guides/your-data",
    retentionNotice: "기본 비학습, 일부 로그 최대 30일, 예외 있음",
  },
  budget: { periodStart: "2026-12-01", blocked: false, spentMicros: 0, reservedMicros: 0, remainingMicros: 5000000 },
};
const summary = {
  id: jobId,
  applicationId,
  status: "SUCCEEDED",
  applicationRevision: 4,
  preparationRevision: 7,
  policyVersion: "policy-v1",
  providerName: "stub",
  modelName: "stub-model",
  retryOf: null,
  importedLetterId: null,
  failureCode: null,
  createdAt: "2026-12-22T01:00:00Z",
  startedAt: "2026-12-22T01:00:01Z",
  completedAt: "2026-12-22T01:00:08Z",
};
const job = {
  ...summary,
  posting: {
    companyName: "테스트회사", postingTitle: "백엔드", sourceUrl: null, jobDescription: "서버 개발", qualifications: null,
  },
  inputs: [
    {
      kind: "RESUME", documentId: "a2345678-1234-1234-1234-123456789012", documentVersionId: resumeVersionId,
      versionNo: 1, documentTitle: "기본 이력서", file: file("b2345678-1234-1234-1234-123456789012", "resume.pdf"),
      extractionId: resumeExtractionId, reviewRevision: 1,
    },
    {
      kind: "COVER_LETTER", documentId: "c2345678-1234-1234-1234-123456789012", documentVersionId: coverVersionId,
      versionNo: 1, documentTitle: "기본 자기소개서", file: file("d2345678-1234-1234-1234-123456789012", "cover.pdf"),
      extractionId: coverExtractionId, reviewRevision: 1,
    },
  ],
  questions: [{
    questionId, position: 1, prompt: "지원 동기를 작성해 주세요.", limitValue: null, limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN",
  }],
  candidate: {
    answers: [{ questionId, text: "지원 동기 초안", usedSourceKinds: ["RESUME", "QUESTION"] }],
    warnings: [],
  },
};
const letter = {
  id: letterId,
  applicationId,
  origin: "AI",
  status: "DRAFT",
  revision: 0,
  preparationRevision: 7,
  confirmedAt: null,
  parentLetterId: null,
  generationJobId: jobId,
  posting: job.posting,
  inputs: job.inputs.map(input => ({
    kind: input.kind, documentId: input.documentId, documentVersionId: input.documentVersionId,
    versionNo: input.versionNo, documentTitle: input.documentTitle, file: input.file,
  })),
  answers: [{
    questionId, position: 1, prompt: "지원 동기를 작성해 주세요.", limitValue: null, limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN", text: "지원 동기 초안",
  }],
  createdAt: "2026-12-22T01:01:00Z",
  updatedAt: "2026-12-22T01:01:00Z",
};
const createBody = JSON.stringify({
  requestId,
  applicationRevision: 4,
  preparationRevision: 7,
  inputs: [
    { kind: "RESUME", documentVersionId: resumeVersionId, extractionId: resumeExtractionId, reviewRevision: 1 },
    { kind: "COVER_LETTER", documentVersionId: coverVersionId, extractionId: coverExtractionId, reviewRevision: 1 },
  ],
  incompleteSourceAcknowledged: true,
  externalTransmissionConfirmed: true,
  policyVersion: "policy-v1",
  retryOf: null,
  possibleDuplicateCostAcknowledged: false,
});
const namedCreateBody = JSON.stringify({
  ...JSON.parse(createBody),
  expectedProviderName: "stub",
  expectedModelName: "stub-model",
});
const reviewedCreateBody = JSON.stringify({
  ...JSON.parse(namedCreateBody),
  reviewedTransmission: { text: "검토한 전송 글", confirmed: true },
});

test("proxies generation capability, list summaries, create, job, and import with CSRF", async () => {
  await withUpstream(async (url, options) => {
    assert.equal(options.headers.get("cookie"), "JSESSIONID=synthetic");
    if (options.method === "POST") assert.equal(options.headers.get("x-csrf-token"), "synthetic-token");
    if (String(url).endsWith("/capability")) return globalThis.Response.json(capability);
    if (String(url).includes("/letter-generations?")) {
      return globalThis.Response.json({ items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1 });
    }
    if (String(url).endsWith("/letter-generations") && options.method === "POST") {
      return globalThis.Response.json({ ...job, status: "QUEUED", startedAt: null, completedAt: null, candidate: null }, { status: 202 });
    }
    if (String(url).endsWith("/import")) return globalThis.Response.json(letter);
    return globalThis.Response.json(job);
  }, async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/capability`),
      `/api/applications/${applicationId}/letter-generations/capability`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations?page=0&size=20`),
      `/api/applications/${applicationId}/letter-generations?page=0&size=20`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", createBody),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 202);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", namedCreateBody),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 202);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", reviewedCreateBody),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 202);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}`),
      `/api/applications/${applicationId}/letter-generations/${jobId}`,
    )).status, 200);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}/import`, "POST", "http://localhost:3000", JSON.stringify({ requestId })),
      `/api/applications/${applicationId}/letter-generations/${jobId}/import`,
    )).status, 200);
  });
});

test("rejects invalid generation methods, queries, bodies, 204, list bodies, and oversized payloads", async () => {
  await withUpstream(() => { assert.fail("upstream must not be called"); }, async () => {
    const invalid = [
      [`/api/applications/${applicationId}/letter-generations/capability?page=0`, "GET"],
      [`/api/applications/${applicationId}/letter-generations`, "GET"],
      [`/api/applications/${applicationId}/letter-generations?page=0&size=20`, "POST"],
      [`/api/applications/${applicationId}/letter-generations/${jobId}`, "POST"],
      [`/api/applications/${applicationId}/letter-generations/${jobId}/import`, "GET"],
      [`/api/applications/not-a-uuid/letter-generations?page=0&size=20`, "GET"],
      [`/api/applications/${applicationId}/letter-generations/not-a-uuid`, "GET"],
    ];
    for (const [path, method] of invalid) {
      assert.equal((await proxyBackend(
        jsonRequest(path, method, "http://localhost:3000", method === "GET" ? undefined : "{}"),
        path,
      )).status, 404);
    }
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", "{}"),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", JSON.stringify({
        ...JSON.parse(createBody), expectedProviderName: "stub",
      })),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", JSON.stringify({
        ...JSON.parse(namedCreateBody), expectedModelName: null,
      })),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", JSON.stringify({
        ...JSON.parse(namedCreateBody), reviewedTransmission: { text: "검토한 전송 글", confirmed: false },
      })),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 400);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "https://foreign.example", createBody),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 403);
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations`, "POST", "http://localhost:3000", "x".repeat(1048577)),
      `/api/applications/${applicationId}/letter-generations`,
    )).status, 413);
  });
  await withUpstream(async () => new globalThis.Response(null, { status: 204 }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}`),
      `/api/applications/${applicationId}/letter-generations/${jobId}`,
    )).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({ available: false }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/capability`),
      `/api/applications/${applicationId}/letter-generations/capability`,
    )).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json(billedCapability), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/capability`),
      `/api/applications/${applicationId}/letter-generations/capability`,
    )).status, 200);
  });
  await withUpstream(async () => globalThis.Response.json(transmissionCapability), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/capability`),
      `/api/applications/${applicationId}/letter-generations/capability`,
    )).status, 200);
  });
  await withUpstream(async () => globalThis.Response.json({
    ...job, reviewedTransmissionText: "검토한 전송 글",
  }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}`),
      `/api/applications/${applicationId}/letter-generations/${jobId}`,
    )).status, 200);
  });
  await withUpstream(async () => globalThis.Response.json({
    ...billedCapability, budget: { ...billedCapability.budget, remainingMicros: 1 },
  }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/capability`),
      `/api/applications/${applicationId}/letter-generations/capability`,
    )).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({
    items: [job], page: 0, size: 20, totalElements: 1, totalPages: 1,
  }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations?page=0&size=20`),
      `/api/applications/${applicationId}/letter-generations?page=0&size=20`,
    )).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({
    ...letter, generationJobId: "not-a-uuid",
  }), async () => {
    assert.equal((await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}/import`, "POST", "http://localhost:3000", JSON.stringify({ requestId })),
      `/api/applications/${applicationId}/letter-generations/${jobId}/import`,
    )).status, 502);
  });
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(400000) }), async () => {
    const response = await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations?page=0&size=20`),
      `/api/applications/${applicationId}/letter-generations?page=0&size=20`,
    );
    assert.equal(response.status, 502);
    assert.ok(Buffer.byteLength(JSON.stringify({ text: "가".repeat(400000) })) > 1048576);
  });
  await withUpstream(async () => globalThis.Response.json({ text: "가".repeat(3000000) }), async () => {
    const response = await proxyBackend(
      jsonRequest(`/api/applications/${applicationId}/letter-generations/${jobId}`),
      `/api/applications/${applicationId}/letter-generations/${jobId}`,
    );
    assert.equal(response.status, 502);
    assert.ok(Buffer.byteLength(JSON.stringify({ text: "가".repeat(3000000) })) > 8388608);
  });
});
