#!/usr/bin/env node
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LOCAL_DIR = path.join(ROOT, ".local");
const PROFILE_PREFIX = "pasted-posting-browser-";
const DEFAULT_URL = "http://localhost:3000/applications/new";
const MAX_PASTED_POSTING_LENGTH = 20000;
const FIELD_IDS = [
  "companyName",
  "postingTitle",
  "jobDescription",
  "qualifications",
  "deadline",
];
const FIXTURE = {
  companyName: "한빛소프트",
  postingTitle: "백엔드 개발자",
  qualifications: "Java와 Spring 경험",
  deadlineDate: "2027-01-15",
  body: [
    "회사명: 한빛소프트",
    "공고 제목: 백엔드 개발자",
    "주요 업무",
    "API와 배치를 개발합니다.",
    "자격 요건",
    "Java와 Spring 경험",
    "우대 사항",
    "클라우드 경험",
    "마감일: 2027-01-15",
  ].join("\n"),
};

const counters = { pass: 0, fail: 0 };

function usage() {
  return [
    "Usage: node scripts/check-pasted-posting-browser.mjs [--url URL] [--browser PATH]",
    "  --url       localhost page URL (default http://localhost:3000/applications/new)",
    "  --browser   Chrome executable path",
  ].join("\n");
}

function parseArgs(argv) {
  const options = { url: DEFAULT_URL, browser: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--url" || arg === "--browser") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error(`${arg} requires a value`);
      }
      options[arg.slice(2)] = value;
      index += 1;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

export function assertLocalhostUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http(s) localhost URLs are allowed");
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
    throw new Error("Only localhost URLs are allowed");
  }
  return parsed.toString();
}

function isWindowsChrome(browserPath) {
  return browserPath.toLowerCase().endsWith(".exe") || browserPath.includes("/mnt/c/") || /^[a-zA-Z]:[\\/]/.test(browserPath);
}

function toWindowsPath(linuxPath) {
  const resolved = path.resolve(linuxPath);
  const match = /^\/mnt\/([a-zA-Z])\/(.*)$/.exec(resolved);
  if (match) {
    return `${match[1].toUpperCase()}:\\${match[2].replaceAll("/", "\\")}`;
  }
  return resolved;
}

function candidateBrowsers(explicit) {
  if (explicit) return [explicit];
  const home = os.homedir();
  return [
    "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    "/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    path.join("/mnt/c/Users", os.userInfo().username, "AppData/Local/Google/Chrome/Application/chrome.exe"),
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(home, "AppData/Local/Google/Chrome/Application/chrome.exe"),
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
}

export function resolveBrowser(explicit) {
  for (const candidate of candidateBrowsers(explicit)) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error(explicit ? `Browser not found: ${explicit}` : "Existing Chrome executable was not found");
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitFor(predicate, timeoutMs, label) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    try {
      const value = await predicate();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(100);
  }
  const suffix = lastError instanceof Error ? `: ${lastError.message}` : "";
  throw new Error(`Timed out waiting for ${label}${suffix}`);
}

function pass(name) {
  counters.pass += 1;
  console.log(`PASS ${name}`);
}

function fail(name, detail) {
  counters.fail += 1;
  console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
}

export function isOwnedProfile(profileDir, prefix = PROFILE_PREFIX) {
  const resolved = path.resolve(profileDir);
  const localResolved = path.resolve(LOCAL_DIR);
  return resolved.startsWith(localResolved + path.sep) && path.basename(resolved).startsWith(prefix);
}

export function createOwnedProfile(prefix = PROFILE_PREFIX) {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const profileDir = path.join(LOCAL_DIR, `${prefix}${process.pid}-${randomUUID()}`);
  if (!isOwnedProfile(profileDir, prefix)) {
    throw new Error("Refusing to create a browser profile outside the repo .local directory");
  }
  fs.mkdirSync(profileDir, { recursive: false });
  return profileDir;
}

export async function removeOwnedProfile(profileDir, prefix = PROFILE_PREFIX) {
  if (!profileDir || !isOwnedProfile(profileDir, prefix)) return;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
      if (!fs.existsSync(profileDir)) return;
    } catch {
      // Chrome may keep Windows profile files locked briefly.
    }
    await sleep(200);
  }
}

export class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(typeof event.data === "string" ? event.data : Buffer.from(event.data).toString("utf8"));
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)));
        else resolve(message.result ?? {});
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
    socket.addEventListener("close", () => {
      for (const { reject } of this.pending.values()) reject(new Error("CDP socket closed"));
      this.pending.clear();
    });
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING) {
      this.socket.close();
    }
  }
}

export async function connectWebSocket(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`CDP socket timeout: ${url}`)), 10000);
    socket.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error(`CDP socket failed: ${url}`));
    });
  });
  return socket;
}

function debugHosts() {
  const hosts = ["127.0.0.1", "localhost"];
  try {
    const resolv = fs.readFileSync("/etc/resolv.conf", "utf8");
    const match = /^nameserver\s+([0-9.]+)\s*$/m.exec(resolv);
    if (match && !hosts.includes(match[1])) hosts.push(match[1]);
  } catch {
    // Optional WSL host fallback for the local Chrome debugging port.
  }
  return hosts;
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

export async function discoverPageSocket(port) {
  return waitFor(async () => {
    let lastError;
    for (const host of debugHosts()) {
      try {
        const targets = await fetchJson(`http://${host}:${port}/json/list`);
        const page = Array.isArray(targets)
          ? targets.find((target) => target.type === "page" && typeof target.webSocketDebuggerUrl === "string")
          : null;
        if (!page) continue;
        const socketUrl = new URL(page.webSocketDebuggerUrl);
        socketUrl.hostname = host;
        return socketUrl.toString();
      } catch (error) {
        lastError = error;
      }
    }
    if (lastError) throw lastError;
    return null;
  }, 15000, "Chrome page target");
}

export async function readDevToolsActivePort(profileDir) {
  const filePath = path.join(profileDir, "DevToolsActivePort");
  const text = await waitFor(() => {
    if (!fs.existsSync(filePath)) return null;
    const content = fs.readFileSync(filePath, "utf8").trim();
    return content || null;
  }, 20000, "DevToolsActivePort");
  const [portLine] = text.split(/\r?\n/);
  const port = Number(portLine);
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid DevToolsActivePort contents: ${text}`);
  }
  return port;
}

export function launchChrome(browserPath, profileDir) {
  const windowsChrome = isWindowsChrome(browserPath);
  const userDataDir = windowsChrome && process.platform !== "win32" ? toWindowsPath(profileDir) : profileDir;
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-sync",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-default-apps",
    "--disable-popup-blocking",
    "--metrics-recording-only",
    "--password-store=basic",
    `--user-data-dir=${userDataDir}`,
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "about:blank",
  ];
  return spawn(browserPath, args, {
    windowsHide: true,
    stdio: "ignore",
    detached: false,
  });
}

export async function stopChrome(child, cdp) {
  if (cdp) {
    try {
      await Promise.race([cdp.send("Browser.close"), sleep(2000)]);
    } catch {
      // The browser may already be gone.
    }
    cdp.close();
  }
  if (!child || child.exitCode !== null) return;
  child.kill();
  const exited = await Promise.race([
    new Promise((resolve) => child.once("exit", () => resolve(true))),
    sleep(3000).then(() => false),
  ]);
  if (!exited && child.pid) {
    try {
      if (process.platform === "win32" || isWindowsChrome(child.spawnfile ?? "")) {
        spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      } else {
        child.kill("SIGKILL");
      }
    } catch {
      child.kill("SIGKILL");
    }
    await Promise.race([
      new Promise((resolve) => child.once("exit", resolve)),
      sleep(3000),
    ]);
  }
}

export async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    const text = result.exceptionDetails.text || result.exceptionDetails.exception?.description || "Runtime.evaluate failed";
    throw new Error(text);
  }
  return result.result?.value;
}

export async function waitForSelector(cdp, selector, timeoutMs = 15000) {
  await waitFor(
    () => evaluate(cdp, `Boolean(document.querySelector(${JSON.stringify(selector)}))`),
    timeoutMs,
    selector,
  );
}

export async function clickId(cdp, id) {
  const clicked = await evaluate(
    cdp,
    `(() => {
      const element = document.getElementById(${JSON.stringify(id)});
      if (!element) return false;
      element.click();
      return true;
    })()`,
  );
  if (!clicked) throw new Error(`Missing element #${id}`);
}

async function readForm(cdp) {
  return evaluate(
    cdp,
    `(() => ({
      companyName: document.getElementById("companyName")?.value ?? null,
      postingTitle: document.getElementById("postingTitle")?.value ?? null,
      jobDescription: document.getElementById("jobDescription")?.value ?? null,
      qualifications: document.getElementById("qualifications")?.value ?? null,
      deadlineKind: document.getElementById("deadline-kind")?.value ?? null,
      deadlineDate: document.getElementById("deadline-value")?.value ?? "",
      raw: document.getElementById("pasted-posting-body")?.value ?? null,
      previewVisible: Boolean(document.getElementById("pasted-posting-apply")),
      reviewed: Boolean(document.getElementById("pasted-posting-reviewed")?.checked),
      saveDisabled: (() => {
        const button = [...document.querySelectorAll("button")].find((item) => (item.textContent || "").includes("준비 중으로 저장"));
        return button ? button.disabled : null;
      })(),
      statusText: [...document.querySelectorAll("[role='status']")].map((item) => item.textContent || "").join("\\n"),
    }))()`,
  );
}

function emptyForm(form) {
  return form.companyName === ""
    && form.postingTitle === ""
    && form.jobDescription === ""
    && form.qualifications === ""
    && form.deadlineKind === "UNKNOWN"
    && (form.deadlineDate === "" || form.deadlineDate == null);
}

function filledForm(form) {
  return form.companyName === FIXTURE.companyName
    && form.postingTitle === FIXTURE.postingTitle
    && form.jobDescription === FIXTURE.body
    && form.qualifications === FIXTURE.qualifications
    && form.deadlineKind === "DATE"
    && form.deadlineDate === FIXTURE.deadlineDate;
}

async function insertRawText(cdp, text) {
  await waitForSelector(cdp, "#pasted-posting-body");
  const focused = await evaluate(
    cdp,
    `(() => {
      const element = document.getElementById("pasted-posting-body");
      if (!element) return false;
      element.focus();
      element.select();
      return document.activeElement === element;
    })()`,
  );
  if (!focused) throw new Error("Could not focus #pasted-posting-body");
  await cdp.send("Input.insertText", { text });
  await waitFor(
    async () => {
      const form = await readForm(cdp);
      return form.raw === text;
    },
    10000,
    "pasted body value",
  );
}

async function ensureChecked(cdp, id) {
  await waitForSelector(cdp, `#${id}`);
  const checked = await evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`);
  if (!checked) await clickId(cdp, id);
  await waitFor(
    () => evaluate(cdp, `Boolean(document.getElementById(${JSON.stringify(id)})?.checked)`),
    5000,
    `#${id} checked`,
  );
}

function isJobExtractionUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.pathname.includes("/api/job-extractions") || parsed.pathname.includes("/job-extractions");
  } catch {
    return String(url).includes("job-extractions");
  }
}

// React may abort an intercepted read before Chrome receives its response.
// Require a matching network event; never suppress failed mutations.
export function trackCancelledReads(cdp) {
  const cancelled = new Set();
  cdp.on(({ method, params }) => {
    if (method === "Network.loadingFailed" && params.canceled) cancelled.add(params.requestId);
  });
  return async (params, error) => {
    if (!["GET", "HEAD"].includes(params.request.method) || !params.networkId
      || !error.message?.includes("Invalid InterceptionId")) return false;
    try {
      await waitFor(() => cancelled.has(params.networkId), 1000, "Chrome cancellation");
      return cancelled.delete(params.networkId);
    } catch { return false; }
  };
}

async function exercise(cdp, pageUrl) {
  const wasCancelled = trackCancelledReads(cdp);
  let pending = 0;
  const extractionRequests = [];
  let extractionFailures = 0;
  const stopMocks = cdp.on(message => {
    if (message.method !== "Fetch.requestPaused") return;
    const params = message.params;
    const pathname = new URL(params.request.url).pathname;
    const response = pathname === "/api/auth/status" ? [200, { googleConfigured: false }]
      : pathname === "/api/auth/session" ? [401, { authenticated: false }]
      : pathname === "/api/auth/csrf" ? [200, { token: "synthetic-csrf", headerName: "X-CSRF-TOKEN" }]
      : [503, { code: "PROVIDER_NOT_CONFIGURED", detail: "지금은 주소로 정보를 가져올 수 없습니다." }];
    if (pathname === "/api/job-extractions") extractionFailures += 1;
    pending++;
    void cdp.send("Fetch.fulfillRequest", {
      requestId: params.requestId, responseCode: response[0],
      responseHeaders: [{ name: "Content-Type", value: "application/json" }],
      body: Buffer.from(JSON.stringify(response[1])).toString("base64"),
    }).catch(async error => {
      if (!await wasCancelled(params, error)) fail("synthetic-api-response", error.message);
    }).finally(() => { pending--; });
  });
  const stop = cdp.on((message) => {
    if (message.method === "Network.requestWillBeSent") {
      const url = message.params?.request?.url;
      if (typeof url === "string" && isJobExtractionUrl(url)) extractionRequests.push(url);
    }
  });

  try {
    await cdp.send("Network.enable");
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Fetch.enable", { patterns: [
      { urlPattern: "*/api/auth/*", requestStage: "Request" },
      { urlPattern: "*/api/job-extractions", requestStage: "Request" },
    ] });
    const navigated = await cdp.send("Page.navigate", { url: pageUrl });
    if (navigated.errorText) throw new Error(`Navigation failed: ${navigated.errorText}`);
    await waitForSelector(cdp, "#pasted-posting-body", 20000);
    await waitFor(() => evaluate(cdp, `(() => {
      const status = document.getElementById("login-status")?.textContent || "";
      return status.length > 0 && !status.includes("로그인 상태를 확인하는 중");
    })()`), 20000, "hydrated login status");
    await waitFor(
      async () => {
        const form = await readForm(cdp);
        return form.saveDisabled === true;
      },
      10000,
      "signed-out save button",
    );

    const initial = await readForm(cdp);
    if (initial.saveDisabled === true) pass("signedout-save-disabled");
    else fail("signedout-save-disabled", "save button was not disabled");

    const entry = await evaluate(cdp, `(() => {
      const options = document.getElementById("posting-url-options");
      const paste = document.getElementById("pasted-posting-body");
      const source = document.getElementById("sourceUrl");
      return { closed: options?.open === false, optional: source?.required === false,
        pasteFirst: Boolean(paste && options && (paste.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING)),
        url: source?.value };
    })()`);
    if (entry.closed && entry.optional && entry.pasteFirst && entry.url === "") pass("paste-primary-url-optional-auto-collapsed");
    else fail("paste-primary-url-optional-auto-collapsed", JSON.stringify(entry));

    await insertRawText(cdp, FIXTURE.body);
    await clickId(cdp, "pasted-posting-preview");
    await waitForSelector(cdp, "#pasted-posting-apply");
    const afterPreview = await readForm(cdp);
    const previewHasFixture = afterPreview.statusText.includes(FIXTURE.companyName)
      || (await evaluate(cdp, `document.body.innerText.includes(${JSON.stringify(FIXTURE.companyName)})`));
    if (afterPreview.previewVisible && emptyForm(afterPreview) && previewHasFixture) {
      pass("preview-no-autofill");
    } else {
      fail("preview-no-autofill", JSON.stringify(afterPreview));
    }

    await clickId(cdp, "pasted-posting-apply");
    await sleep(200);
    const afterUnreviewedApply = await readForm(cdp);
    if (emptyForm(afterUnreviewedApply) && afterUnreviewedApply.previewVisible) {
      pass("review-required-apply");
    } else {
      fail("review-required-apply", JSON.stringify(afterUnreviewedApply));
    }

    for (const field of FIELD_IDS) {
      await ensureChecked(cdp, `pasted-field-${field}`);
    }
    await ensureChecked(cdp, "pasted-posting-reviewed");
    await clickId(cdp, "pasted-posting-apply");
    await waitFor(async () => filledForm(await readForm(cdp)), 10000, "fields filled after apply");
    const afterApply = await readForm(cdp);
    if (filledForm(afterApply)) pass("fields-fill-after-apply");
    else fail("fields-fill-after-apply", JSON.stringify(afterApply));

    await insertRawText(cdp, `${FIXTURE.body}\n추가 확인`);
    await waitFor(async () => {
      const form = await readForm(cdp);
      return form.previewVisible === false;
    }, 5000, "preview invalidation");
    const afterRawEdit = await readForm(cdp);
    if (!afterRawEdit.previewVisible && filledForm(afterRawEdit)) pass("rawedit-invalidates-preview");
    else fail("rawedit-invalidates-preview", JSON.stringify(afterRawEdit));

    const oversized = "가".repeat(MAX_PASTED_POSTING_LENGTH + 1);
    await insertRawText(cdp, oversized);
    await clickId(cdp, "pasted-posting-preview");
    await waitFor(async () => {
      const form = await readForm(cdp);
      return form.previewVisible === false && form.statusText.includes("20000");
    }, 5000, "oversized rejection");
    const afterOversized = await readForm(cdp);
    if (!afterOversized.previewVisible && filledForm(afterOversized) && afterOversized.raw === oversized) {
      pass("oversized-20001-rejected");
    } else {
      fail("oversized-20001-rejected", JSON.stringify({
        previewVisible: afterOversized.previewVisible,
        rawLength: afterOversized.raw?.length,
        companyName: afterOversized.companyName,
      }));
    }

    await evaluate(cdp, `(() => { const el = document.getElementById('companyName'); el.focus(); el.select(); })()`);
    await cdp.send("Input.insertText", { text: "Manually edited company" });
    await insertRawText(cdp, FIXTURE.body);
    await clickId(cdp, "pasted-posting-preview");
    await waitForSelector(cdp, "#pasted-posting-reviewed");
    await ensureChecked(cdp, "pasted-field-companyName");
    await ensureChecked(cdp, "pasted-posting-reviewed");
    await evaluate(cdp, "window.confirm = () => false");
    await clickId(cdp, "pasted-posting-apply");
    const afterCancel = await readForm(cdp);
    if (afterCancel.companyName === "Manually edited company" && afterCancel.jobDescription === FIXTURE.body) pass("overwrite-cancel-preserves-manual");
    else fail("overwrite-cancel-preserves-manual", JSON.stringify(afterCancel));
    await evaluate(cdp, "window.confirm = () => true");
    await clickId(cdp, "pasted-posting-apply");
    await waitFor(async () => (await readForm(cdp)).companyName === FIXTURE.companyName, 5000, "confirmed overwrite");
    pass("overwrite-confirm-applies-selected-company");

    const literal = '<script>window.__pastedExecuted = true</script>\n<img onerror="window.__pastedExecuted = true">';
    await evaluate(cdp, "window.__pastedExecuted = false");
    await insertRawText(cdp, literal);
    await clickId(cdp, "pasted-posting-preview");
    await waitForSelector(cdp, "#pasted-posting-reviewed");
    await ensureChecked(cdp, "pasted-field-jobDescription");
    await ensureChecked(cdp, "pasted-posting-reviewed");
    await clickId(cdp, "pasted-posting-apply");
    await waitFor(async () => (await readForm(cdp)).jobDescription === literal, 5000, "literal text applied");
    if (await evaluate(cdp, "window.__pastedExecuted === false")) pass("html-remains-literal-without-execution");
    else fail("html-remains-literal-without-execution", "HTML executed");

    const afterAll = await readForm(cdp);
    if (afterAll.saveDisabled === true) pass("signedout-save-still-disabled");
    else fail("signedout-save-still-disabled", "save button became enabled");

    if (extractionRequests.length === 0) pass("no-job-extraction-requests");
    else fail("no-job-extraction-requests", extractionRequests.join(", "));

    await evaluate(cdp, `document.getElementById("sourceUrl").focus()`);
    const referenceUrl = "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345678";
    await cdp.send("Input.insertText", { text: referenceUrl });
    await evaluate(cdp, `document.querySelector("#posting-url-options summary").click()`);
    await evaluate(cdp, `document.querySelector("#posting-url-extraction button[type='submit']").click()`);
    await waitFor(async () => (await readForm(cdp)).statusText.includes("지금은 주소로 정보를 가져올 수 없습니다."), 10000, "optional extraction unavailable");
    const afterUnavailable = await readForm(cdp);
    const keptKeys = ["companyName", "postingTitle", "jobDescription", "qualifications", "deadlineKind", "deadlineDate", "raw"];
    if (extractionFailures === 1 && keptKeys.every(key => afterUnavailable[key] === afterAll[key])) {
      pass("optional-url-failure-preserves-input");
    } else fail("optional-url-failure-preserves-input", "edited posting changed after unavailable response");
    await clickId(cdp, "continue-with-paste");
    await waitFor(() => evaluate(cdp, `document.activeElement?.id === "pasted-posting-body"`), 5000, "continue paste focus");
    const afterContinue = await readForm(cdp);
    const keptUrl = await evaluate(cdp, `document.getElementById("sourceUrl").value`);
    if (keptKeys.every(key => afterContinue[key] === afterAll[key]) && keptUrl === referenceUrl && afterContinue.saveDisabled) {
      pass("continue-paste-preserves-body-fields-and-reference");
    } else fail("continue-paste-preserves-body-fields-and-reference", "fallback lost data or enabled unauthenticated save");
  } finally {
    stop();
    stopMocks();
    await waitFor(() => pending === 0, 5000, "mock responses");
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }
  if (typeof WebSocket !== "function") {
    throw new Error("This script requires the Node WebSocket builtin");
  }

  const pageUrl = assertLocalhostUrl(options.url);
  console.log("SCOPE synthetic signed-out auth and unavailable extraction; no real Google/Saramin calls or application writes.");
  const browserPath = resolveBrowser(options.browser);
  const profileDir = createOwnedProfile(PROFILE_PREFIX);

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
    await exercise(cdp, pageUrl);
  } finally {
    await stopChrome(child, cdp);
    await removeOwnedProfile(profileDir);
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
