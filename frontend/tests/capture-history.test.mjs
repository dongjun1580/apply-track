import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCaptureHistoryQuery, captureHistoryPath, isCanonicalCaptureHistoryPath } from "../src/lib/capture-history-query.ts";
import { isCaptureHistoryPage } from "../src/lib/capture-history-response.ts";
import { proxyBackend } from "../src/lib/backend-proxy.ts";
const id = "12345678-1234-1234-1234-123456789012";
const item = { captureId: id, position: 25, sourceHidden: true, createdAt: "2026-12-20T01:00:00Z", file: {id, originalName:"capture.png", mediaType:"image/png", size:2048, createdAt:"2026-12-20T01:00:00Z"} };
const page = {items:[item],page:0,size:20,totalElements:1,totalPages:1};
const query = {page:0,size:20};
test("history query defaults, ASCII, bounds and unique allowed keys",()=>{
 assert.deepEqual(parseCaptureHistoryQuery(new URLSearchParams()),{ok:true,query});
 assert.deepEqual(parseCaptureHistoryQuery(new URLSearchParams("page=2147483647&size=100")),{ok:true,query:{page:2147483647,size:100}});
 for(const text of ["page=", "size=", "page=-1", "page=2147483648", "size=0", "size=101", "page=1.0", "page=+1", "page=%EF%BC%91", "page=0&page=1", "size=20&size=20", "captureId=x", "unknown=x"]){
  assert.equal(parseCaptureHistoryQuery(new URLSearchParams(text)).ok,false,text);
 }
 const path=captureHistoryPath(id,query);
 assert.equal(isCanonicalCaptureHistoryPath(path),true);
 for(const value of [path.replace(id,"------------------------------------"),path+"&extra=1",path.replace("page=0","page=00"),path.replace("size=20","size=101"),path.replace("page=0&size=20","size=20&page=0")]) assert.equal(isCanonicalCaptureHistoryPath(value),false,value);
});
test("history response allows hidden all-time positions and empty pages beyond end",()=>{
 assert.equal(isCaptureHistoryPage(page,query),true);
 assert.equal(isCaptureHistoryPage({...page,items:[],page:5},{page:5,size:20}),true);
 assert.equal(isCaptureHistoryPage({...page,items:[],totalElements:0,totalPages:0},query),true);
 for(const value of [
 {...page,extra:true}, {...page,items:[{...item,extra:true}]},
 {...page,items:[item,item],totalElements:2},
 {...page,items:[{...item,file:{...item.file,mediaType:"application/pdf"}}]},
 {...page,items:[]}, {...page,totalPages:2}, {...page,items:[{...item,position:0}]},
 {...page,items:[{...item,sourceHidden:null}]}, {...page,items:[{...item,captureId:"bad"}]}
 ]) assert.equal(isCaptureHistoryPage(value,query),false);
});
test("history proxy restricts canonical GET scope and validates upstream metadata",async()=>{
 const previous=globalThis.fetch; let calls=0;
 const path=captureHistoryPath(id,query);
 try {
  globalThis.fetch=async()=>{calls++;return Response.json(page);};
  const request=(p,method="GET")=>new Request(`http://localhost:3000${p}`,{method});
  for(const p of [path+"&unknown=1",path.replace("page=0","page=00"),path.replace(id,"------------------------------------")]) assert.equal((await proxyBackend(request(p),p)).status,404);
  assert.equal((await proxyBackend(request(path,"POST"),path)).status,404);
  assert.equal(calls,0);
  const result=await proxyBackend(request(path),path);
  assert.equal(result.status,200); assert.match(result.headers.get("cache-control"),/no-store/); assert.deepEqual(await result.json(),page);
  globalThis.fetch=async()=>Response.json({...page,items:[{...item,extra:"leak"}]});
  assert.equal((await proxyBackend(request(path),path)).status,502);
  globalThis.fetch=async()=>new Response(null,{status:204});
  assert.equal((await proxyBackend(request(path),path)).status,502);
 }finally{globalThis.fetch=previous;}
});
/* global URLSearchParams, Request, Response */
