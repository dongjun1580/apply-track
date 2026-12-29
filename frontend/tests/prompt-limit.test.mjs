import { test } from "node:test";
import assert from "node:assert/strict";
import { extractPromptLimit } from "../src/lib/prompt-limit.ts";

test("extracts Korean trailing character and byte limits into trimmed prompt and limit fields", () => {
  assert.deepEqual(extractPromptLimit("지원 동기를 작성해 주세요. (500자)"), {
    prompt: "지원 동기를 작성해 주세요.",
    limitText: "500",
    limitUnit: "CHARACTERS",
  });
  assert.deepEqual(extractPromptLimit("  입사 후 포부를 작성해 주세요. (1,000자 이내)  "), {
    prompt: "입사 후 포부를 작성해 주세요.",
    limitText: "1000",
    limitUnit: "CHARACTERS",
  });
  assert.deepEqual(extractPromptLimit("직무 관련 경험을 작성해 주세요. (700바이트)"), {
    prompt: "직무 관련 경험을 작성해 주세요.",
    limitText: "700",
    limitUnit: "BYTES",
  });
  assert.deepEqual(extractPromptLimit("입사후포부(500자)"), {
    prompt: "입사후포부",
    limitText: "500",
    limitUnit: "CHARACTERS",
  });
  assert.deepEqual(extractPromptLimit("지원 동기를 작성해 주세요. (100000자)"), {
    prompt: "지원 동기를 작성해 주세요.",
    limitText: "100000",
    limitUnit: "CHARACTERS",
  });
});

test("returns null when there is no trailing Korean limit, the value is out of range, or the prompt is empty", () => {
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요."), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. 500자"), null);
  assert.equal(extractPromptLimit("(500자) 지원 동기를 작성해 주세요."), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (0자)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (0바이트)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (100001자)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (100,001자)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (100001바이트)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (500-700자)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (500~700자)"), null);
  assert.equal(extractPromptLimit("지원 동기를 작성해 주세요. (500~1,000자 이내)"), null);
  assert.equal(extractPromptLimit(""), null);
  assert.equal(extractPromptLimit("   "), null);
  assert.equal(extractPromptLimit("(500자)"), null);
  assert.equal(extractPromptLimit("  (1,000자 이내)  "), null);
  assert.equal(extractPromptLimit("(700바이트)"), null);
});
