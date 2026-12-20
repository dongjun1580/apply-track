import { type LimitUnit, type SpacePolicy } from "./preparation-response.ts";

export const UNICODE_WHITE_SPACE_CODE_POINTS = [
  0x0009, 0x000A, 0x000B, 0x000C, 0x000D, 0x0020, 0x0085, 0x00A0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200A,
  0x2028, 0x2029, 0x202F, 0x205F, 0x3000,
] as const;

const WHITE_SPACE = new Set<number>(UNICODE_WHITE_SPACE_CODE_POINTS);

export type AnswerCountView = {
  includedCodePoints: number;
  excludedCodePoints: number;
  utf8Bytes: number;
  appliedCodePoints: number | null;
  characterLimit: number | null;
  characterLimitExceeded: boolean;
  blank: boolean;
  warnings: string[];
};

export function isUnicodeWhiteSpace(codePoint: number): boolean {
  return WHITE_SPACE.has(codePoint);
}

export function unicodeCodePoints(text: string): number[] {
  const points: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code !== undefined) points.push(code);
  }
  return points;
}

export function unicodeCodePointCount(text: string): number {
  return unicodeCodePoints(text).length;
}

export function utf8ByteCount(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function stripUnicodeWhiteSpace(text: string): string {
  let result = "";
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code !== undefined && !isUnicodeWhiteSpace(code)) result += char;
  }
  return result;
}

export function isBlankAnswerText(text: string): boolean {
  return stripUnicodeWhiteSpace(text).length === 0;
}

export function characterCount(text: string, spacePolicy: SpacePolicy): number | null {
  if (spacePolicy === "INCLUDED") return unicodeCodePointCount(text);
  if (spacePolicy === "EXCLUDED") return unicodeCodePointCount(stripUnicodeWhiteSpace(text));
  return null;
}

export function knownCharacterLimitExceeded(
  text: string,
  limitValue: number | null,
  limitUnit: LimitUnit,
  spacePolicy: SpacePolicy,
): boolean {
  if (limitUnit !== "CHARACTERS" || limitValue === null) return false;
  const counted = characterCount(text, spacePolicy);
  return counted !== null && counted > limitValue;
}

export function answerCountView(
  text: string,
  limitValue: number | null,
  limitUnit: LimitUnit,
  spacePolicy: SpacePolicy,
): AnswerCountView {
  const includedCodePoints = unicodeCodePointCount(text);
  const excludedCodePoints = unicodeCodePointCount(stripUnicodeWhiteSpace(text));
  const utf8Bytes = utf8ByteCount(text);
  const appliedCodePoints = characterCount(text, spacePolicy);
  const characterLimit = limitUnit === "CHARACTERS" ? limitValue : null;
  const characterLimitExceeded = knownCharacterLimitExceeded(text, limitValue, limitUnit, spacePolicy);
  const warnings: string[] = [];
  if (limitUnit === "BYTES") {
    warnings.push("바이트 제한의 사이트 인코딩은 확인되지 않았습니다. UTF-8 참고 바이트 수만 표시하며 사이트 통과로 판정하지 않습니다.");
  }
  if (limitUnit === "UNKNOWN" || spacePolicy === "UNKNOWN") {
    warnings.push("제한 또는 공백 기준이 미확인입니다. 자동 통과로 보지 않으며 실제 사이트에서 확인해야 합니다.");
  }
  if (limitUnit === "CHARACTERS" && spacePolicy !== "UNKNOWN" && characterLimitExceeded) {
    warnings.push("이 앱의 글자 수 기준으로 제한을 초과했습니다. 중간 저장은 가능하지만 확정은 할 수 없습니다.");
  }
  return {
    includedCodePoints,
    excludedCodePoints,
    utf8Bytes,
    appliedCodePoints,
    characterLimit,
    characterLimitExceeded,
    blank: isBlankAnswerText(text),
    warnings,
  };
}

export function countBasisNote(): string {
  return "이 앱의 글자 수는 유니코드 코드 포인트 개수입니다. 공백 제외는 U+0009~000D, U+0020, U+0085, U+00A0, U+1680, U+2000~200A, U+2028, U+2029, U+202F, U+205F, U+3000을 제거합니다. 저장 전 CRLF는 LF로 바꿉니다.";
}
