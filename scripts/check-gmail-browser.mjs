import assert from "node:assert/strict";
import {
  CdpClient, connectWebSocket, createOwnedProfile, discoverPageSocket, evaluate, launchChrome,
  readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome, waitFor,
} from "./check-pasted-posting-browser.mjs";

const prefix = "gmail-browser-";
const profile = createOwnedProfile(prefix);
const base = "http://localhost:3000";
let child, cdp, failure, count = 0;
let state = { enabled: false, connected: false, expiresAt: null };
const auto = {enabled:false, running:false, failures:0, nextCheckAt:null};
let connects = 0, syncs = 0;
const inbox = { failed: false, hasMore: false, lastSuccessAt: null, messages: [] };
async function intercept({requestId, request}) {
  const url = new URL(request.url);
  if (url.origin !== base) {
    await cdp.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
    throw new Error("External navigation blocked");
  }
  if (!url.pathname.startsWith("/api/")) return cdp.send("Fetch.continueRequest", {requestId});
  let data = state;
  if (request.method === "GET" && url.pathname === "/api/auth/csrf") {
    data = { headerName: "X-CSRF-TOKEN", token: "synthetic" };
  } else if (request.method === "GET" && url.pathname === "/api/gmail/inbox") {
    data = inbox;
  } else if (request.method === "GET" && url.pathname === "/api/gmail/auto") {
    data = auto;
  } else if (request.method === "POST") {
    assert.equal(request.headers["X-CSRF-TOKEN"] ?? request.headers["x-csrf-token"], "synthetic");
    assert.ok(!request.postData);
    if (url.pathname === "/api/gmail/auto/enable" || url.pathname === "/api/gmail/auto/disable") {
      auto.enabled = url.pathname.endsWith("/enable");
      auto.nextCheckAt = auto.enabled ? "2026-12-30T00:30:00Z" : null;
      auto.failures = 0;
      data = auto;
    } else if (url.pathname === "/api/gmail/sync") {
      if (!state.connected) {
        return cdp.send("Fetch.fulfillRequest",{requestId,responseCode:409,body:Buffer.from("{}").toString("base64")});
      }
      syncs++;
      inbox.failed = syncs === 2;
      inbox.hasMore = syncs < 3;
      if (syncs === 1) inbox.messages.push({id:"m1",subject:"합성 서류 결과",result:"PASSED",ignored:false,applicationId:null});
      if (syncs === 3) {
        inbox.lastSuccessAt = "2026-12-29T02:00:00Z";
        inbox.messages.push({id:"m2",subject:"합성 면접 결과",result:"LOOKUP",ignored:false,applicationId:null});
      }
      data = inbox;
    } else if (url.pathname === "/api/gmail/messages/m1/ignore") {
      inbox.messages[0].ignored = true;
      data = inbox;
    } else if (url.pathname === "/api/gmail/connect") {
      connects++;
      data = {authorizationUrl:"https://example.invalid/untrusted"};
    } else {
      assert.equal(url.pathname, "/api/gmail/disconnect");
      data = state = {enabled:true,connected:false,expiresAt:null};
    }
  } else assert.equal(url.pathname, "/api/gmail/status");
  await cdp.send("Fetch.fulfillRequest", {requestId, responseCode:200,
    responseHeaders:[{name:"content-type",value:"application/json"}],
    body:Buffer.from(JSON.stringify(data)).toString("base64")});
}
async function see(text) {
  await waitFor(async () => {
    if (failure) throw failure;
    return evaluate(cdp, "document.body.innerText.includes(" + JSON.stringify(text) + ")");
  },20000,text);
  count++;
}
async function click(text) {
  assert.ok(await evaluate(cdp, "(() => { const b = [...document.querySelectorAll('button')].find(el=>el.innerText.trim()===" + JSON.stringify(text) + "); if(!b || b.disabled) return false; b.click(); return true; })()"));
}
const open = result => cdp.send("Page.navigate",{url:base+"/gmail?result="+result});
try {
  child = launchChrome(resolveBrowser(),profile);
  const port = await readDevToolsActivePort(profile);
  cdp = new CdpClient(await connectWebSocket(await discoverPageSocket(port)));
  const cancelled = new Set();
  const interrupted = [];
  cdp.on(({method,params}) => {
    if (method === "Network.loadingFailed" && params.canceled) cancelled.add(params.requestId);
    if (method === "Fetch.requestPaused") void intercept(params).catch(e => {
      if (params.request.method === "GET" && params.networkId && e.message.includes("Invalid InterceptionId")) {
        interrupted.push(params.networkId);
      } else failure = e;
    });
  });
  await cdp.send("Network.enable");
  await cdp.send("Fetch.enable",{patterns:[{urlPattern:"*"}]});
  await open("connected");
  await see("설정 필요");
  state.enabled = true;
  await click("상태 다시 확인");
  await see("연결 안 됨");
  await open("cancelled");
  await see("연결을 취소했습니다");
  await open("failed");
  await see("연결하지 못했습니다");
  await click("Google에서 권한 확인");
  await waitFor(async () => connects === 1 && await evaluate(cdp, "!!document.querySelector('[role=alert]')"),8000,"unsafe redirect");
  assert.equal(await evaluate(cdp,"location.origin"),base);
  count++;
  state.connected = true;
  state.expiresAt = new Date(Date.now()+300000).toISOString();
  await click("상태 다시 확인");
  await see("연결 해제");
  await see("곧 연결이 만료됩니다");
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-expiry time").dateTime'), state.expiresAt);
  await see("자동 확인 켜기");
  assert.equal(auto.enabled,false);
  await click("자동 확인 켜기");
  await see("자동 확인 끄기");
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-auto time").dateTime'),auto.nextCheckAt);
  auto.failures = 1;
  await click("자동 확인 상태 새로고침");
  await see("재시도 대기");
  await click("자동 확인 끄기");
  await see("자동 확인 켜기");
  assert.equal(auto.enabled,false);
  assert.equal(syncs,0);
  await evaluate(cdp,'document.querySelector("#gmail-inbox summary").click()');
  await see("채용 메일 확인");
  await see("아직 메일을 확인하지 않았습니다");
  await cdp.send("Emulation.setDeviceMetricsOverride",{width:375,height:812,deviceScaleFactor:1,mobile:true});
  await evaluate(cdp,'document.querySelector("#gmail-inbox details summary").click()');
  await see("보낸편지함과 임시보관함은 제외합니다");
  assert.equal(await evaluate(cdp,'document.querySelectorAll("#gmail-inbox details li").length'),7);
  assert.ok(await evaluate(cdp,'document.documentElement.scrollWidth <= window.innerWidth'));
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  inbox.lastSuccessAt = "2026-12-27T02:00:00Z";
  await click("목록 새로고침");
  await see("검색 조건에 맞는 메일이 없습니다");
  inbox.hasMore = true;
  await click("목록 새로고침");
  await see("아직 확인할 메일이 남아 있습니다");
  inbox.failed = true;
  await click("목록 새로고침");
  await see("메일 확인에 실패했습니다");
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-inbox [data-empty]")'),null);
  inbox.hasMore = inbox.failed = false;
  inbox.messages.push({id:"old",subject:"제외된 제목",result:"UNKNOWN",ignored:true,applicationId:null});
  await click("목록 새로고침");
  await see("검토할 메일을 모두 제외했습니다");
  assert.ok(await evaluate(cdp,'!document.body.innerText.includes("제외된 제목")'));
  inbox.messages = [];
  inbox.lastSuccessAt = null;
  await click("목록 새로고침");
  await see("아직 메일을 확인하지 않았습니다");
  assert.equal(syncs,0);
  await click("채용 메일 확인");
  await see("합성 서류 결과");
  await click("다음 페이지 확인");
  await see("메일 확인에 실패했습니다");
  await click("다시 시도");
  await see("합성 면접 결과");
  assert.equal(await evaluate(cdp,'document.querySelectorAll("[data-gmail-id]").length'),2);
  await click("무시");
  await waitFor(() => inbox.messages[0].ignored,5000,"ignore");
  count++;
  await click("연결 해제");
  await see("연결을 해제했습니다");
  assert.equal(state.connected,false);
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-reconnect") === null'),true);
  state.connected = true;
  state.expiresAt = new Date(Date.now()+300000).toISOString();
  await click("상태 다시 확인");
  await see("자동 확인 켜기");
  await click("자동 확인 켜기");
  await see("자동 확인 끄기");
  state.connected = false;
  state.expiresAt = null;
  auto.enabled = false;
  auto.nextCheckAt = null;
  await click("자동 확인 상태 새로고침");
  await see("연결 안 됨");
  assert.equal(await evaluate(cdp, 'document.querySelector("#gmail-auto") === null'), true);
  if (failure) throw failure;
  await see("Gmail 다시 연결");
  await see("자동 확인을 다시 켜 주세요");
  // A new consent must not restore the previous automatic check setting.
  state = {enabled:true,connected:true,expiresAt:new Date(Date.now()+3600000).toISOString()};
  await click("상태 다시 확인");
  await see("자동 확인 켜기");
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-reconnect") === null'),true);
  await evaluate(cdp,'document.querySelector("#gmail-inbox summary").click()');
  await see("채용 메일 확인");
  state = {enabled:true,connected:false,expiresAt:null};
  await click("채용 메일 확인");
  await see("Gmail 다시 연결");
  assert.equal(await evaluate(cdp,'document.querySelector("#gmail-inbox") === null'), true);
  // Server reports expiry during idle use, with automatic checks off.
  state = {enabled:true,connected:true,expiresAt:new Date(Date.now()+3000).toISOString()};
  await click("상태 다시 확인");
  await see("곧 연결이 만료됩니다");
  state = {enabled:true,connected:false,expiresAt:null};
  await see("Gmail 다시 연결");
  assert.equal(connects,1);
  await waitFor(() => interrupted.every(id => cancelled.has(id)), 2000, "confirmed cancelled reads");
  if (failure) throw failure;
  console.log("PASS",count);
  console.log("FAIL 0");
} finally {
  await stopChrome(child,cdp);
  await removeOwnedProfile(profile,prefix);
}
