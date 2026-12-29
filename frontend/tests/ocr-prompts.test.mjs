import { test } from "node:test";
import assert from "node:assert/strict";
import { ocrPrompts } from "../src/lib/question-split.ts";

const firstPrompt = "＊ 지원 동기를 작성해 주세요. (500자)";
const secondPrompt = "＊ 직무 관련 경험을 작성해 주세요. (700자)";
const thirdPrompt = "＊ 입사 후 포부를 작성해 주세요. (500자)";
const expectedPrompts = [firstPrompt, secondPrompt, thirdPrompt];

test("ocrPrompts returns a string array of three exact fullwidth-star prompts without the preamble", () => {
  const raw = [
    "자기소개서 문항",
    firstPrompt,
    secondPrompt,
    thirdPrompt,
  ].join("\n");

  const prompts = ocrPrompts(raw);
  assert.ok(Array.isArray(prompts));
  assert.deepEqual(prompts, expectedPrompts);
  assert.ok(prompts.every((prompt) => typeof prompt === "string"));
  assert.equal(prompts.some((prompt) => prompt.includes("자기소개서 문항")), false);
});

test("ocrPrompts splits the same Korean sample when fullwidth-star bullets are inline and separated by spaces", () => {
  const raw = [
    "자기소개서 문항",
    firstPrompt,
    secondPrompt,
    thirdPrompt,
  ].join(" ");

  const prompts = ocrPrompts(raw);
  assert.ok(Array.isArray(prompts));
  assert.deepEqual(prompts, expectedPrompts);
  assert.ok(prompts.every((prompt) => typeof prompt === "string"));
  assert.equal(prompts.some((prompt) => prompt.includes("자기소개서 문항")), false);
});

test("ocrPrompts preserves a single ordinary wrapped question", () => {
  const wrapped = [
    "지원 동기를 구체적으로 작성해 주시고",
    "성장 과정과 경험을 함께 적어 주세요.",
  ].join("\n");

  const prompts = ocrPrompts(wrapped);
  assert.ok(Array.isArray(prompts));
  assert.deepEqual(prompts, [wrapped]);
  assert.equal(typeof prompts[0], "string");
});
