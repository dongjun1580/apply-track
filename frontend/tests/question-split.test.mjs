import { test } from "node:test";
import assert from "node:assert/strict";
import { splitQuestions } from "../src/lib/question-split.ts";

test("returns an empty list when the text is blank or has fewer than two obvious questions", () => {
  assert.deepEqual(splitQuestions(""), []);
  assert.deepEqual(splitQuestions("   \n\t  "), []);
  assert.deepEqual(splitQuestions("지원 동기를 작성해 주세요."), []);
  assert.deepEqual(splitQuestions("* 지원 동기를 작성해 주세요."), []);
  assert.deepEqual(splitQuestions("1. 지원 동기를 작성해 주세요."), []);
  assert.deepEqual(splitQuestions("지원 동기를 작성해 주세요. (500자)"), []);
});

test("does not split ordinary wrapped lines of a single question", () => {
  const wrapped = [
    "지원 동기를 구체적으로 작성해 주시고",
    "성장 과정과 경험을 함께 적어 주세요.",
  ].join("\n");
  assert.deepEqual(splitQuestions(wrapped), []);

  const numberedLookalike = [
    "경력 3년 이상의 Java 개발 경험과",
    "1.5년 이상의 운영 경험을 기술해 주세요.",
  ].join("\n");
  assert.deepEqual(splitQuestions(numberedLookalike), []);
});

test("splits multiline Korean OCR bullets and keeps markers, preamble, and continuations", () => {
  const raw = [
    "  자기소개서 문항",
    "",
    "* 지원 동기를 작성해 주세요.",
    "  성장 과정을 포함해 주세요.",
    "＊ 입사 후 포부를 작성해 주세요.",
    "• 본인의 강점을 작성해 주세요.  ",
  ].join("\n");

  assert.deepEqual(splitQuestions(raw), [
    "자기소개서 문항\n\n* 지원 동기를 작성해 주세요.\n  성장 과정을 포함해 주세요.",
    "＊ 입사 후 포부를 작성해 주세요.",
    "• 본인의 강점을 작성해 주세요.",
  ]);
});

test("splits numbered questions such as 1. 2) and Q1. without dropping markers", () => {
  assert.deepEqual(
    splitQuestions("아래 문항에 답하세요.\n1. 지원 동기를 작성해 주세요.\n2) 입사 후 포부를 작성해 주세요."),
    [
      "아래 문항에 답하세요.\n1. 지원 동기를 작성해 주세요.",
      "2) 입사 후 포부를 작성해 주세요.",
    ],
  );

  assert.deepEqual(
    splitQuestions("Q1. 지원 동기를 작성해 주세요.\nQ2. 입사 후 포부를 작성해 주세요."),
    [
      "Q1. 지원 동기를 작성해 주세요.",
      "Q2. 입사 후 포부를 작성해 주세요.",
    ],
  );
});

test("keeps wrapped continuation lines with the numbered question they belong to", () => {
  const raw = [
    "1. 지원 동기를 구체적으로",
    "작성해 주세요.",
    "2. 입사 후 포부를",
    "작성해 주세요.",
  ].join("\n");

  assert.deepEqual(splitQuestions(raw), [
    "1. 지원 동기를 구체적으로\n작성해 주세요.",
    "2. 입사 후 포부를\n작성해 주세요.",
  ]);
});

test("splits repeated unmarked questions that end with a character limit", () => {
  const raw = [
    "각 문항에 답해 주세요.",
    "지원 동기를 구체적으로",
    "작성해 주세요. (500자)",
    "입사 후 포부를",
    "작성해 주세요. (700자 이내)",
    "제출 전 다시 확인해 주세요.",
  ].join("\n");

  assert.deepEqual(splitQuestions(raw), [
    "각 문항에 답해 주세요.\n지원 동기를 구체적으로\n작성해 주세요. (500자)",
    "입사 후 포부를\n작성해 주세요. (700자 이내)\n제출 전 다시 확인해 주세요.",
  ]);
});

test("does not treat a single limit line or ordinary wrapped prose as two questions", () => {
  const oneLimit = [
    "지원 동기를 구체적으로",
    "작성해 주세요. (500자)",
    "성장 과정도 포함해 주세요.",
  ].join("\n");
  assert.deepEqual(splitQuestions(oneLimit), []);
});

test("normalizes CRLF input and trims only outer whitespace", () => {
  const raw = "\r\n* 첫째 문항입니다.\r\n  이어지는 설명입니다.\r\n* 둘째 문항입니다.\r\n";
  assert.deepEqual(splitQuestions(raw), [
    "* 첫째 문항입니다.\n  이어지는 설명입니다.",
    "* 둘째 문항입니다.",
  ]);
});
