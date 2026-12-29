import test from "node:test";
import assert from "node:assert/strict";
import { splitDrafts } from "../src/lib/split-drafts.ts";
import { emptyQuestionDraft } from "../src/lib/preparation-request.ts";
import { splitQuestions } from "../src/lib/question-split.ts";

test("combined stored question splits in place and resets confirmation without changing neighbors", () => {
  const source = { ...emptyQuestionDraft("original"), prompt: "＊ 지원 동기 (500자)\n\n＊ 직무 관련 경험 (700자)\n\n＊ 입사후포부(500자)", confirmed: true, limitText: "500" };
  const other = emptyQuestionDraft("other");
  let n = 0;
  const parts = splitQuestions(source.prompt);
  const next = splitDrafts([other,source,other],1,parts,()=>String(++n));
  assert.deepEqual(next.map(q=>q.id), ["other","original","1","2","other"]);
  assert.equal(next[1].limitText,"500");
  assert.equal(next[2].limitText,"700");
  assert.equal(next[2].prompt,"＊ 직무 관련 경험");
  assert.equal(next[2].limitUnit,"CHARACTERS");
  assert.equal(next[3].limitValue,500);
  assert.equal(next[1].limitUnit,"UNKNOWN");
  assert.ok(next.every(q=>!q.confirmed));
  assert.ok(source.confirmed);
  assert.equal(next[4],other);
  assert.equal(splitDrafts([other],1,parts,()=>String(++n)).length,4);
});
test("invalid or oversized split is atomic", () => {
  const fail = () => assert.fail("unexpected allocation");
  for (const parts of [["a"],["a"," "],["a","b".repeat(5001)],Array(31).fill("a")]) {
    assert.equal(splitDrafts([],0,parts,fail), null);
  }
});
