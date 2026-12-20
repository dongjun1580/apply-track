import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerCountView, characterCount, isBlankAnswerText, isUnicodeWhiteSpace, knownCharacterLimitExceeded,
  stripUnicodeWhiteSpace, unicodeCodePointCount, utf8ByteCount,
} from "../src/lib/letter-count.ts";

test("counts unicode code points and the exact White_Space set, including supplementary characters", () => {
  assert.equal(unicodeCodePointCount("가😀"), 2);
  assert.equal("가😀".length, 3);
  assert.equal(utf8ByteCount("가"), 3);
  assert.equal(utf8ByteCount("😀"), 4);
  for (const code of [0x0009, 0x000A, 0x000D, 0x0020, 0x00A0, 0x1680, 0x2000, 0x200A, 0x2028, 0x202F, 0x205F, 0x3000]) {
    assert.equal(isUnicodeWhiteSpace(code), true);
  }
  assert.equal(isUnicodeWhiteSpace(0x200B), false);
  assert.equal(isUnicodeWhiteSpace(0x180E), false);
  assert.equal(stripUnicodeWhiteSpace("가\u3000나\u00A0다"), "가나다");
  assert.equal(characterCount("가 나", "INCLUDED"), 3);
  assert.equal(characterCount("가 나", "EXCLUDED"), 2);
  assert.equal(characterCount("가 나", "UNKNOWN"), null);
  assert.equal(isBlankAnswerText(" \n\t\u3000"), true);
  assert.equal(isBlankAnswerText("가"), false);
});

test("enforces known CHARACTERS limits and does not treat BYTES or UNKNOWN as a pass", () => {
  assert.equal(knownCharacterLimitExceeded("가나다", 2, "CHARACTERS", "INCLUDED"), true);
  assert.equal(knownCharacterLimitExceeded("가 나", 2, "CHARACTERS", "EXCLUDED"), false);
  assert.equal(knownCharacterLimitExceeded("가 나", 2, "CHARACTERS", "INCLUDED"), true);
  assert.equal(knownCharacterLimitExceeded("가나다라", 1, "BYTES", "INCLUDED"), false);
  assert.equal(knownCharacterLimitExceeded("가나다라", null, "UNKNOWN", "UNKNOWN"), false);
  const bytes = answerCountView("가나", 1, "BYTES", "INCLUDED");
  assert.equal(bytes.utf8Bytes, 6);
  assert.equal(bytes.characterLimitExceeded, false);
  assert.match(bytes.warnings.join(" "), /UTF-8/);
  const unknown = answerCountView("가나", null, "UNKNOWN", "UNKNOWN");
  assert.match(unknown.warnings.join(" "), /자동 통과/);
  const exceeded = answerCountView("가나다", 2, "CHARACTERS", "INCLUDED");
  assert.equal(exceeded.characterLimitExceeded, true);
  assert.equal(exceeded.appliedCodePoints, 3);
});
