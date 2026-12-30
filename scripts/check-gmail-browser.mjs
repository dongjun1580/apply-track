import assert from "node:assert/strict";
import {
  CdpClient, connectWebSocket, createOwnedProfile, discoverPageSocket, evaluate, launchChrome,
  readDevToolsActivePort, removeOwnedProfile, resolveBrowser, stopChrome, waitFor,
} from "./check-pasted-posting-browser.mjs";

const prefix = "gmail-browser-";
const profile = createOwnedProfile(prefix);
const base = "http://localhost:3000";
let child, cdp, failure, count = 0;
let state = { enabled: false, connected: false };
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
  } else if (request.method === "POST") {
    assert.equal(request.headers["X-CSRF-TOKEN"] ?? request.headers["x-csrf-token"], "synthetic");
    assert.ok(!request.postData);
    if (url.pathname === "/api/gmail/sync") {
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
      data = state = {enabled:true,connected:false};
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
  cdp.on(({method,params}) => {
    if (method === "Fetch.requestPaused") void intercept(params).catch(e => { failure = e; });
  });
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
  await click("상태 다시 확인");
  await see("연결 해제");
  await evaluate(cdp,'document.querySelector("#gmail-inbox summary").click()');
  await see("채용 메일 확인");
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
  if (failure) throw failure;
  console.log("PASS",count);
  console.log("FAIL 0");
} finally {
  await stopChrome(child,cdp);
  await removeOwnedProfile(profile,prefix);
}
