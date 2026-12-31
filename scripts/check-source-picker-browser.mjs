#!/usr/bin/env node
import assert from "node:assert/strict";
import {
  CdpClient, connectWebSocket, createOwnedProfile, discoverPageSocket, evaluate,
  launchChrome, readDevToolsActivePort, removeOwnedProfile, resolveBrowser,
  stopChrome, waitFor,
} from "./check-pasted-posting-browser.mjs";

const app = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const resumeDoc = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const coverDoc = "11111111-1111-4111-8111-111111111111";
const old = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const latest = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const coverVersion = "22222222-2222-4222-8222-222222222222";
const stamp = "2026-12-30T01:00:00Z";
const resumeFile = id => ({
  id: id === old ? "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" : "ffffffff-ffff-4fff-8fff-ffffffffffff",
  originalName: id === old ? "resume-old.pdf" : "resume-latest.pdf",
  mediaType: "application/pdf", size: 2048, createdAt: stamp,
});
const coverFile = {
  id: "33333333-3333-4333-8333-333333333333", originalName: "cover-letter.pdf",
  mediaType: "application/pdf", size: 1024, createdAt: stamp,
};
const resumeVer = id => ({
  id, documentId: resumeDoc, versionNo: id === old ? 1 : 2, file: resumeFile(id), createdAt: stamp,
});
const coverVer = {
  id: coverVersion, documentId: coverDoc, versionNo: 1, file: coverFile, createdAt: stamp,
};
const savedCoverLetter = {
  kind: "COVER_LETTER", documentId: coverDoc, documentVersionId: coverVersion, versionNo: 1,
  documentTitle: "Synthetic cover letter", inLibrary: true, file: coverFile,
};

let selected = old;
let revision = 0;
let hidden = false;
let readonly = false;
let missingCover = false;
let uploaded = false;
let registered = false;
let historyReads = 0;
let failOnce = true;
let gets = 0;
let errors = 0;
let closing = false;
let passed = 0;
const writes = [];
const cancelled = new Set();

function pass(name) {
  passed++;
  console.log("PASS", name);
}

function resumeSource() {
  return {
    kind: "RESUME", documentId: resumeDoc, documentVersionId: selected,
    versionNo: selected === old ? 1 : 2, documentTitle: "Synthetic resume",
    inLibrary: !hidden, file: resumeFile(selected),
  };
}

function coverSource() {
  return { ...savedCoverLetter, inLibrary: !hidden };
}

function view() {
  return {
    applicationId: app, submissionStatus: readonly ? "SUBMITTED" : "PREPARING",
    revision, sources: missingCover ? [resumeSource()] : [coverSource(), resumeSource()],
  };
}

function page(items, url) {
  return {
    items, page: 0, size: Number(url.searchParams.get("size")),
    totalElements: items.length, totalPages: items.length ? 1 : 0,
  };
}

function libraryDocuments(url) {
  if (hidden) return [];
  const items = [
    ...(missingCover && !registered ? [] : [{
      id: coverDoc, kind: "COVER_LETTER", title: "Synthetic cover letter", inLibrary: true,
      revision: 1, latestVersion: coverVer, createdAt: stamp, updatedAt: stamp,
    }]),
    {
      id: resumeDoc, kind: "RESUME", title: "Synthetic resume", inLibrary: true,
      revision: 1, latestVersion: resumeVer(latest), createdAt: stamp, updatedAt: stamp,
    },
  ];
  const kind = url.searchParams.get("kind");
  return kind ? items.filter(item => item.kind === kind) : items;
}

function sourceByKind(sources, kind) {
  return sources.find(source => source.kind === kind);
}

function assertCoverLetterUnchanged(sources = view().sources) {
  const cover = sourceByKind(sources, "COVER_LETTER");
  assert.ok(cover);
  assert.equal(cover.documentVersionId, coverVersion);
  assert.equal(cover.versionNo, 1);
  assert.equal(cover.documentId, coverDoc);
  assert.deepEqual(cover.file, coverFile);
}

function resumeVersionId(sources) {
  return sourceByKind(sources, "RESUME")?.documentVersionId;
}

const prefix = "source-picker-check-";
const profile = createOwnedProfile(prefix);
let child, cdp;
try {
  child = launchChrome(resolveBrowser(""), profile);
  cdp = new CdpClient(await connectWebSocket(await discoverPageSocket(await readDevToolsActivePort(profile))));
  cdp.on(message => {
    try {
      if (message.method === "Network.loadingFailed" && message.params.canceled) {
        cancelled.add(message.params.requestId);
        return;
      }
      if (message.method !== "Fetch.requestPaused" || closing) return;
      const paused = message.params;
      const url = new URL(paused.request.url);
      let status = 200;
      let body;
      if (url.pathname === "/api/auth/status") body = { googleConfigured: true };
      else if (url.pathname === "/api/auth/session") body = { authenticated: true, displayName: "Synthetic user" };
      else if (url.pathname === "/api/auth/csrf") body = { token: "synthetic", headerName: "X-CSRF-TOKEN" };
      else if (url.pathname === `/api/applications/${app}/preparation/sources`) {
        if (paused.request.method === "PUT") {
          const input = JSON.parse(paused.request.postData);
          writes.push(input);
          if (readonly) throw new Error("readonly mutation");
          assert.equal(input.revision, revision);
          assert.equal(input.sources.length, 2);
          assert.equal(sourceByKind(input.sources, "COVER_LETTER").documentVersionId, coverVersion);
          if (failOnce) {
            status = 400;
            body = { code: "INVALID_SOURCE_SELECTION" };
            failOnce = false;
          } else {
            if (missingCover) {
              assert.ok(registered);
              assert.equal(resumeVersionId(input.sources), old);
              missingCover = false;
            }
            selected = resumeVersionId(input.sources);
            revision++;
            body = view();
            assertCoverLetterUnchanged();
          }
        } else {
          gets++;
          body = view();
          if (!missingCover) assertCoverLetterUnchanged(body.sources);
        }
      } else if (url.pathname === `/api/document-versions/${coverVersion}/extractions`) {
        assert.equal(paused.request.method, "GET");
        assert.deepEqual([...url.searchParams.keys()].sort(), ["page", "size"]);
        historyReads++;
        body = page([], url);
      } else if (missingCover && paused.request.method === "POST" &&
          ["/api/files", "/api/documents"].includes(url.pathname)) {
        assert.equal(url.search, "");
        const token = Object.entries(paused.request.headers).find(([k]) => k.toLowerCase() === "x-csrf-token");
        assert.equal(token?.[1], "synthetic");
        status = 201;
        if (url.pathname === "/api/files") {
          assert.equal(uploaded, false);
          uploaded = true;
          body = coverFile;
        } else {
          assert.ok(uploaded && !registered);
          const payload = JSON.parse(paused.request.postData);
          assert.equal(payload.kind, "COVER_LETTER");
          assert.equal(payload.fileId, coverFile.id);
          assert.equal(payload.title, "Synthetic cover letter");
          registered = true;
          body = libraryDocuments(url).find(doc => doc.kind === "COVER_LETTER");
        }
      } else if (url.pathname === "/api/documents") {
        if (paused.request.method !== "GET") throw new Error("unexpected document write");
        body = page(libraryDocuments(url), url);
      }
      else if (url.pathname === `/api/documents/${resumeDoc}/versions`) {
        body = page([resumeVer(latest), resumeVer(old)], url);
      } else if (url.pathname === `/api/documents/${coverDoc}/versions`) {
        body = page([coverVer], url);
      } else {
        errors++;
        status = 404;
        body = { code: "NOT_FOUND" };
      }
      void cdp.send("Fetch.fulfillRequest", {
        requestId: paused.requestId, responseCode: status,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: Buffer.from(JSON.stringify(body)).toString("base64"),
      }).catch(async error => {
        if (closing) return;
        if (paused.request.method === "GET" && error.message.includes("Invalid InterceptionId")) {
          try {
            await waitFor(() => cancelled.has(paused.networkId), 1000, "cancelled read");
            return;
          } catch {}
        }
        errors++;
      });
    } catch (error) {
      errors++;
      console.error("Synthetic API assertion failed:", error.message);
      void cdp.send("Fetch.failRequest", { requestId: message.params.requestId, errorReason: "Failed" }).catch(() => {});
    }
  });

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/*", requestStage: "Request" }] });
  await cdp.send("Page.navigate", { url: `http://localhost:3000/applications/${app}/preparation/sources` });

  const text = () => evaluate(cdp, "document.body.innerText");
  const click = (label, marker) => evaluate(cdp, `(() => {
    const label = ${JSON.stringify(label)};
    const marker = ${JSON.stringify(marker ?? "")};
    const buttons = [...document.querySelectorAll("button")].filter(
      button => button.textContent.trim() === label && !button.disabled,
    );
    const button = marker
      ? buttons.find(item => item.closest(".source-file-row")?.textContent.includes(marker))
      : buttons[0];
    if (!button) throw new Error("Button missing: " + label);
    button.click();
  })()`);
  const clickLink = label => evaluate(cdp, `(() => {
    const label = ${JSON.stringify(label)};
    const link = [...document.querySelectorAll("a")].find(item => item.textContent.trim() === label);
    if (!link) throw new Error("Link missing: " + label);
    link.click();
  })()`);
  const locationUrl = async () => new URL(await evaluate(cdp, "location.href"));

  await waitFor(async () => (await text()).includes("resume-latest.pdf") && (await text()).includes("Synthetic user"), 15000, "source page");
  assert.equal(writes.length, 0);
  assert.equal(selected, old);
  assertCoverLetterUnchanged();
  await click("이 파일 선택", "resume-latest.pdf");
  await waitFor(async () => (await text()).includes("저장 전"), 5000, "unsaved latest selection");
  assert.equal(writes.length, 0);
  assertCoverLetterUnchanged();
  pass("explicit-latest-selection-no-auto-write");

  await click("선택 저장");
  await waitFor(async () => (await text()).includes("기본 문서 선택을 확인해 주세요"), 5000, "save failure");
  assert.equal(selected, old);
  assert.equal(resumeVersionId(writes[0].sources), latest);
  assert.equal(sourceByKind(writes[0].sources, "COVER_LETTER").documentVersionId, coverVersion);
  assertCoverLetterUnchanged();
  pass("save-failure-retains-selection");

  await click("선택 저장");
  await waitFor(() => selected === latest, 5000, "latest saved");
  assert.deepEqual(writes[0], writes[1]);
  assert.equal(sourceByKind(writes[1].sources, "COVER_LETTER").documentVersionId, coverVersion);
  assertCoverLetterUnchanged();
  await waitFor(() => evaluate(cdp, `[...document.querySelectorAll("button")].some(x => x.textContent.trim() === "선택 저장" && !x.disabled)`), 5000, "save settled");
  await waitFor(async () => (await text()).includes("저장됨"), 5000, "saved label");
  pass("exact-retry-saves-latest");

  await click("이전 파일 보기", "Synthetic resume");
  await waitFor(async () => (await text()).includes("resume-old.pdf"), 5000, "old file list");
  await evaluate(cdp, `(() => {
    const button = [...document.querySelectorAll(".source-history-item button")].find(item =>
      !item.disabled && item.textContent.includes("선택")
      && item.closest(".source-history-item")?.textContent.includes("resume-old.pdf"));
    if (!button) throw new Error("old file button missing");
    button.click();
  })()`);
  await click("선택 저장");
  await waitFor(() => selected === old && revision === 2, 5000, "old file saved");
  assert.equal(resumeVersionId(writes[2].sources), old);
  assert.equal(sourceByKind(writes[2].sources, "COVER_LETTER").documentVersionId, coverVersion);
  assertCoverLetterUnchanged();
  await waitFor(() => evaluate(cdp, `[...document.querySelectorAll("button")].some(x => x.textContent.trim() === "선택 저장" && !x.disabled)`), 5000, "old save settled");
  pass("old-file-selection");

  let before = gets;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(async () => gets > before && (await text()).includes("저장됨") && (await text()).includes("resume-old.pdf"), 15000, "old selection reload");
  assert.equal(selected, old);
  assert.equal(writes.length, 3);
  assertCoverLetterUnchanged();
  pass("reload-restores-old-selection");
  pass("cover-letter-version-unchanged-on-resume-changes");

  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate(cdp, "document.documentElement.scrollWidth <= innerWidth + 1"));
  pass("mobile-no-overflow");

  hidden = true;
  readonly = true;
  before = gets;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(async () => gets > before && (await text()).includes("resume-old.pdf") && (await text()).includes("지원 완료"), 15000, "hidden readonly selection");
  assert.equal(await evaluate(cdp, `[...document.querySelectorAll("button")].some(x => ["선택 저장", "이 파일 선택"].includes(x.textContent.trim()))`), false);
  assert.equal(writes.length, 3);
  assertCoverLetterUnchanged();
  pass("hidden-readonly-preservation");

  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate(cdp, "document.documentElement.scrollWidth <= innerWidth + 1"));
  pass("mobile-no-overflow-readonly");
  assert.equal(errors, 0);
  pass("unexpected-api-0");

  hidden = false;
  readonly = false;
  missingCover = true;
  const writesBeforeReturn = writes.length;
  const listValue = new URLSearchParams({ page: "2", sort: "NEWEST" }).toString();
  const sourcesPath = `/applications/${app}/preparation/sources`;
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  before = gets;
  await cdp.send("Page.navigate", {
    url: `http://localhost:3000${sourcesPath}?${new URLSearchParams({ list: listValue })}`,
  });
  await waitFor(async () => gets > before && (await text()).includes("자기소개서 등록하기")
    && (await text()).includes("resume-old.pdf"), 15000, "missing cover sources");
  assert.equal(writes.length, writesBeforeReturn);
  assert.equal(selected, old);
  const registerHref = await evaluate(cdp, `(() => {
    const link = [...document.querySelectorAll("a")].find(item => item.textContent.trim() === "자기소개서 등록하기");
    return link ? link.getAttribute("href") : "";
  })()`);
  const registerUrl = new URL(registerHref, "http://localhost:3000");
  assert.equal(registerUrl.pathname, "/documents");
  assert.equal(registerUrl.searchParams.get("applicationId"), app);
  assert.equal(registerUrl.searchParams.get("kind"), "COVER_LETTER");
  assert.equal(registerUrl.searchParams.get("list"), listValue);
  pass("missing-cover-register-href-keeps-list");

  await clickLink("자기소개서 등록하기");
  await waitFor(async () => {
    const url = await locationUrl();
    return url.pathname === "/documents" && (await text()).includes("기본 서류 등록");
  }, 15000, "documents register page");
  let documentsUrl = await locationUrl();
  assert.equal(documentsUrl.searchParams.get("applicationId"), app);
  assert.equal(documentsUrl.searchParams.get("kind"), "COVER_LETTER");
  assert.equal(documentsUrl.searchParams.get("list"), listValue);
  assert.equal(await evaluate(cdp, `document.querySelector("#document-kind")?.value`), "COVER_LETTER");
  assert.equal(writes.length, writesBeforeReturn);
  pass("register-opens-cover-letter-kind");

  const beforeDocumentReload = await evaluate(cdp, "performance.timeOrigin");
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(async () => await evaluate(cdp, "performance.timeOrigin") !== beforeDocumentReload && (await text()).includes("기본 문서 선택으로 돌아가기")
    && (await evaluate(cdp, `document.querySelector("#document-kind")?.value`)) === "COVER_LETTER", 15000, "documents reload");
  documentsUrl = await locationUrl();
  assert.equal(documentsUrl.pathname, "/documents");
  assert.equal(documentsUrl.searchParams.get("applicationId"), app);
  assert.equal(documentsUrl.searchParams.get("kind"), "COVER_LETTER");
  assert.equal(documentsUrl.searchParams.get("list"), listValue);
  assert.equal(writes.length, writesBeforeReturn);
  pass("documents-reload-keeps-cover-letter-kind");

  await waitFor(async () => (await text()).includes("Synthetic user"), 15000, "signed in");
  await evaluate(cdp, `(() => {
    const data = new DataTransfer();
    data.items.add(new File(["%PDF-1.4 synthetic"], "cover-letter.pdf", {type:"application/pdf"}));
    const file = document.querySelector("#document-file");
    file.files = data.files;
    file.dispatchEvent(new Event("change", { bubbles:true }));
    const title = document.querySelector("#document-title");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(title, "Synthetic cover letter");
    title.dispatchEvent(new Event("input", { bubbles:true }));
  })()`);
  await click("기본 서류 저장");
  await waitFor(async () => registered && (await text()).includes("기본 서류를 목록에 저장했습니다."), 10000, "document saved");
  pass("synthetic-cover-letter-registration");
  before = gets;
  await clickLink("기본 문서 선택으로 돌아가기");
  await waitFor(async () => {
    const url = await locationUrl();
    return url.pathname === sourcesPath && gets > before
      && (await text()).includes("resume-old.pdf")
      && (await text()).includes("cover-letter.pdf")
      && (await text()).includes("선택한 자기소개서가 없습니다.");
  }, 15000, "return to sources");
  const returned = await locationUrl();
  assert.equal(returned.searchParams.get("list"), listValue);
  assert.equal(writes.length, writesBeforeReturn);
  assert.equal(selected, old);
  assert.equal(sourceByKind(view().sources, "COVER_LETTER"), undefined);
  pass("return-keeps-sources-list-query");
  pass("no-automatic-selection-or-writes");

  await evaluate(cdp, `document.querySelector('a[href^="/document-versions/${coverVersion}/extractions"]').click()`);
  await waitFor(async () => historyReads > 0 && (await text()).includes("기본 문서 선택으로 돌아가기"), 15000, "reading history");
  assert.equal((await locationUrl()).searchParams.get("list"), listValue);
  before = gets;
  await clickLink("기본 문서 선택으로 돌아가기");
  await waitFor(async () => gets > before && (await text()).includes("cover-letter.pdf"), 15000, "reading return");
  assert.equal((await locationUrl()).href, returned.href);
  assert.equal(writes.length, writesBeforeReturn);
  pass("reading-history-preserves-application-and-list");

  await click("이 파일 선택", "cover-letter.pdf");
  await waitFor(async () => (await text()).includes("저장 전"), 5000, "new cover chosen");
  assert.equal(writes.length, writesBeforeReturn);
  const cancelledRead = await evaluate(cdp, `(() => {
    const original = window.confirm;
    let warned = false;
    window.confirm = () => { warned = true; return false; };
    try {
      document.querySelector('a[href^="/document-versions/${coverVersion}/extractions"]').click();
      return warned;
    } finally { window.confirm = original; }
  })()`);
  assert.equal(cancelledRead, true);
  assert.equal((await locationUrl()).href, returned.href);
  pass("cancel-reading-keeps-unsaved-selection");
  await click("선택 저장");
  await waitFor(async () => !missingCover && !(await text()).includes("저장 전"), 10000, "new cover saved");
  before = gets;
  await cdp.send("Page.reload", { ignoreCache: true });
  await waitFor(async () => gets > before && (await text()).includes("cover-letter.pdf")
    && (await text()).includes("resume-old.pdf"), 15000, "saved pair");
  assert.equal(writes.length, writesBeforeReturn + 1);
  assert.equal(selected, old);
  assertCoverLetterUnchanged();
  pass("registered-cover-explicit-save-preserves-resume");
  assert.equal(errors, 0);
  pass("unexpected-api-0-after-return");

  console.log(`PASS ${passed}\nFAIL 0`);
} finally {
  closing = true;
  await stopChrome(child, cdp);
  await removeOwnedProfile(profile, prefix);
}
