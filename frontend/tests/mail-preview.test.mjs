import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyMail } from "../src/lib/mail-preview.ts";

test("classifies explicit document pass and interview fail sentences", () => {
  assert.equal(classifyMail("서류 전형에 합격하셨습니다"), "PASSED");
  assert.equal(classifyMail("면접 전형에 불합격하셨습니다"), "FAILED");
  assert.equal(
    classifyMail("안녕하세요. 서류 전형에 합격하셨습니다. 이후 일정을 안내드립니다."),
    "PASSED",
  );
});

test("classifies result lookup notices without inferring pass or fail", () => {
  assert.equal(classifyMail("전형 결과를 홈페이지에서 확인해 주세요."), "LOOKUP");
  assert.equal(
    classifyMail("서류 전형 결과를 채용 사이트에서 확인해 주시기 바랍니다."),
    "LOOKUP",
  );
});

test("does not infer from bare keywords or incomplete result phrases", () => {
  assert.equal(classifyMail("합격"), "UNKNOWN");
  assert.equal(classifyMail("불합격"), "UNKNOWN");
  assert.equal(classifyMail("합격하셨습니다"), "UNKNOWN");
  assert.equal(classifyMail("서류 합격"), "UNKNOWN");
  assert.equal(classifyMail("결과를 확인해 주세요."), "UNKNOWN");
  assert.equal(classifyMail("홈페이지에서 확인해 주세요."), "UNKNOWN");
});

test("rejects conditional, negated, quoted, and conflicting statements", () => {
  assert.equal(classifyMail("서류 전형에 합격하시면 면접을 안내드립니다."), "UNKNOWN");
  assert.equal(classifyMail("서류 전형에 합격할 경우 연락드립니다."), "UNKNOWN");
  assert.equal(classifyMail("서류 전형 합격 여부를 확인해 주세요."), "UNKNOWN");
  assert.equal(classifyMail("서류 전형에 합격하지 않으셨습니다."), "UNKNOWN");
  assert.equal(classifyMail("서류 전형에 합격하셨습니다가 아닙니다."), "UNKNOWN");
  assert.equal(classifyMail("\"서류 전형에 합격하셨습니다\""), "UNKNOWN");
  assert.equal(classifyMail("「면접 전형에 불합격하셨습니다」"), "UNKNOWN");
  assert.equal(classifyMail("> 서류 전형에 합격하셨습니다"), "UNKNOWN");
  assert.equal(
    classifyMail("서류 전형에 합격하셨습니다. 면접 전형에 불합격하셨습니다."),
    "UNKNOWN",
  );
  assert.equal(
    classifyMail("서류 전형에 합격하셨습니다. 전형 결과를 홈페이지에서 확인해 주세요."),
    "UNKNOWN",
  );
});

test("returns UNKNOWN for empty, oversized, or unrelated text", () => {
  assert.equal(classifyMail("서류 전형에 합격하셨습니다?"), "UNKNOWN");
  assert.equal(classifyMail("서류 전형에 합격하셨습니다. 발송을 취소합니다."), "UNKNOWN");
  assert.equal(classifyMail("면접 전형에 합격하셨습니다." + " ".repeat(5000)), "UNKNOWN");
  assert.equal(classifyMail(""), "UNKNOWN");
  assert.equal(classifyMail("면접 일정을 안내드립니다."), "UNKNOWN");
  assert.equal(classifyMail("가".repeat(20001)), "UNKNOWN");
});
