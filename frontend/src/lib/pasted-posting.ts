export const MAX_PASTED_POSTING_LENGTH = 20000;

const MAX_COMPANY_NAME = 200;
const MAX_POSTING_TITLE = 300;

export type PastedPostingDeadline =
  | { kind: "UNKNOWN" }
  | { kind: "OPEN" }
  | { kind: "DATE"; date: string };

export type PastedPostingCandidate = {
  text: string;
  companyName: string | null;
  postingTitle: string | null;
  jobDescription: string;
  qualifications: string | null;
  deadline: PastedPostingDeadline;
  warnings: string[];
};

export type PastedPostingParseResult =
  | { ok: true; candidate: PastedPostingCandidate }
  | { ok: false; error: string };

const COMPANY_LABELS = ["회사명", "기업명"];
const TITLE_LABELS = ["공고 제목", "공고제목", "공고명"];
const QUALIFICATION_LABELS = ["자격 요건", "자격요건", "지원 자격", "지원자격"];
const DEADLINE_LABELS = ["마감일"];

const SECTION_HEADINGS = [
  "주요 업무", "주요업무", "담당 업무", "담당업무", "상세 업무", "상세업무",
  "업무 내용", "업무내용", "하는 일", "업무",
  "우대 사항", "우대사항", "우대 조건", "우대조건", "우대",
  "근무 조건", "근무조건", "근무 환경", "근무환경", "근무지",
  "고용 형태", "고용형태",
  "복리 후생", "복리후생", "복지 및 혜택", "혜택 및 복지", "복지", "혜택",
  "전형 절차", "전형절차", "채용 절차", "채용절차", "전형 방법", "전형방법", "전형",
  "지원 방법", "지원방법", "접수 방법", "접수방법", "지원 기간", "지원기간",
  ...COMPANY_LABELS,
  ...TITLE_LABELS,
  ...QUALIFICATION_LABELS,
  ...DEADLINE_LABELS,
].sort((left, right) => right.length - left.length);

const ERROR_BLANK = "붙여넣을 공고 본문을 입력해 주세요.";
const ERROR_CONTROL = "본문에 허용하지 않는 제어문자가 있습니다.";
const ERROR_LENGTH = "본문은 20000자까지 붙여넣을 수 있습니다.";

const WARNING_COMPANY_DUPLICATE = "회사명 라벨이 여러 번 있어 후보를 비웠습니다. 직접 확인해 주세요.";
const WARNING_COMPANY_LIMIT = "회사명이 200자를 넘어 후보를 비웠습니다. 직접 확인해 주세요.";
const WARNING_TITLE_DUPLICATE = "공고 제목 라벨이 여러 번 있어 후보를 비웠습니다. 직접 확인해 주세요.";
const WARNING_TITLE_LIMIT = "공고 제목이 300자를 넘어 후보를 비웠습니다. 직접 확인해 주세요.";
const WARNING_QUALIFICATION_MULTIPLE = "자격 요건 구간이 여러 개라 후보를 비웠습니다. 전체 본문을 확인해 주세요.";
const WARNING_DEADLINE_DUPLICATE = "마감일 라벨이 여러 번 있어 직접 확인해 주세요.";
const WARNING_DEADLINE_UNKNOWN = "마감일을 날짜 또는 상시 채용으로 확정하지 못했습니다. 직접 확인해 주세요.";

type LabelHit = {
  rest: string;
  hadColon: boolean;
};

type HeadingHit = {
  name: string;
  rest: string;
  hadColon: boolean;
};

export function parsePastedPosting(text: string): PastedPostingParseResult {
  const normalized = normalizeNewlines(text);
  if (normalized.length > MAX_PASTED_POSTING_LENGTH) {
    return { ok: false, error: ERROR_LENGTH };
  }
  if (hasDisallowedControl(normalized)) {
    return { ok: false, error: ERROR_CONTROL };
  }
  if (isBlank(normalized)) {
    return { ok: false, error: ERROR_BLANK };
  }

  const lines = normalized.split("\n");
  const warnings: string[] = [];
  const companyName = pickLimitedLabel(lines, COMPANY_LABELS, MAX_COMPANY_NAME, WARNING_COMPANY_DUPLICATE, WARNING_COMPANY_LIMIT, warnings);
  const postingTitle = pickLimitedLabel(lines, TITLE_LABELS, MAX_POSTING_TITLE, WARNING_TITLE_DUPLICATE, WARNING_TITLE_LIMIT, warnings);
  const qualifications = pickQualifications(lines, warnings);
  const deadline = pickDeadline(lines, warnings);

  return {
    ok: true,
    candidate: {
      text: normalized,
      companyName,
      postingTitle,
      jobDescription: normalized,
      qualifications,
      deadline,
      warnings,
    },
  };
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function hasDisallowedControl(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 0x09 || code === 0x0A) continue;
    if (code < 0x20 || code === 0x7F || (code >= 0x80 && code <= 0x9F)) return true;
  }
  return false;
}

function isBlank(text: string): boolean {
  return text.trim().length === 0;
}

function pickLimitedLabel(
  lines: string[],
  labels: string[],
  max: number,
  duplicateWarning: string,
  limitWarning: string,
  warnings: string[],
): string | null {
  const hits = collectLabelHits(lines, labels);
  if (hits.length === 0) return null;
  if (hits.length > 1) {
    warnings.push(duplicateWarning);
    return null;
  }
  const value = hits[0];
  if (value.length === 0) return null;
  if (value.length > max) {
    warnings.push(limitWarning);
    return null;
  }
  return value;
}

function collectLabelHits(lines: string[], labels: string[]): string[] {
  const values: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const hit = matchLabelLine(lines[index], labels);
    if (!hit) continue;
    values.push(readLabeledValue(lines, index, hit));
  }
  return values;
}

function matchLabelLine(line: string, labels: string[]): LabelHit | null {
  const trimmed = line.trim();
  const ordered = [...labels].sort((left, right) => right.length - left.length);
  for (const label of ordered) {
    if (trimmed === label) return { rest: "", hadColon: false };
    if (!trimmed.startsWith(label)) continue;
    const after = trimmed.slice(label.length);
    const colon = /^\s*[:：]\s*(.*)$/.exec(after);
    if (colon) return { rest: colon[1], hadColon: true };
  }
  return null;
}

function readLabeledValue(lines: string[], index: number, hit: LabelHit): string {
  const sameLine = hit.rest.trim();
  if (sameLine.length > 0) return sameLine;
  const next = lines[index + 1];
  if (next === undefined) return "";
  const nextTrimmed = next.trim();
  if (nextTrimmed.length === 0 || matchHeadingLine(next)) return "";
  return nextTrimmed;
}

function pickQualifications(lines: string[], warnings: string[]): string | null {
  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (matchLabelLine(lines[index], QUALIFICATION_LABELS)) starts.push(index);
  }
  if (starts.length === 0) return null;
  if (starts.length > 1) {
    warnings.push(WARNING_QUALIFICATION_MULTIPLE);
    return null;
  }

  const start = starts[0];
  const heading = matchLabelLine(lines[start], QUALIFICATION_LABELS);
  const collected: string[] = [];
  if (heading && heading.rest.trim().length > 0) collected.push(heading.rest.trim());

  for (let index = start + 1; index < lines.length; index += 1) {
    if (matchHeadingLine(lines[index])) break;
    collected.push(lines[index]);
  }

  const body = trimBlankEdges(collected.join("\n"));
  return body.trim().length === 0 ? null : body;
}

function matchHeadingLine(line: string): HeadingHit | null {
  const trimmed = line.trim();
  if (trimmed.length === 0) return null;
  for (const heading of SECTION_HEADINGS) {
    if (trimmed === heading) return { name: heading, rest: "", hadColon: false };
    if (!trimmed.startsWith(heading)) continue;
    const after = trimmed.slice(heading.length);
    const colon = /^\s*[:：]\s*(.*)$/.exec(after);
    if (colon) return { name: heading, rest: colon[1], hadColon: true };
  }
  return null;
}

function trimBlankEdges(text: string): string {
  return text.replace(/^\n+/, "").replace(/\n+$/, "");
}

function pickDeadline(lines: string[], warnings: string[]): PastedPostingDeadline {
  const hits = collectLabelHits(lines, DEADLINE_LABELS);
  if (hits.length === 0) return { kind: "UNKNOWN" };
  if (hits.length > 1) {
    warnings.push(WARNING_DEADLINE_DUPLICATE);
    return { kind: "UNKNOWN" };
  }
  const parsed = parseDeadlineValue(hits[0]);
  if (parsed.kind === "UNKNOWN" && hits[0].length > 0) warnings.push(WARNING_DEADLINE_UNKNOWN);
  return parsed;
}

function parseDeadlineValue(value: string): PastedPostingDeadline {
  if (value.length === 0) return { kind: "UNKNOWN" };
  if (/^상시\s*채용$/.test(value) || /^상시\s*모집$/.test(value)) return { kind: "OPEN" };

  const dashed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const dotted = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(value);
  const slashed = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(value);
  const match = dashed ?? dotted ?? slashed;
  if (!match) return { kind: "UNKNOWN" };

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return { kind: "UNKNOWN" };
  return { kind: "DATE", date: `${match[1]}-${match[2]}-${match[3]}` };
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}
