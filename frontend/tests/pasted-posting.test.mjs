import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PASTED_POSTING_LENGTH,
  parsePastedPosting,
} from "../src/lib/pasted-posting.ts";

function parseOk(text) {
  const result = parsePastedPosting(text);
  assert.equal(result.ok, true);
  return result.candidate;
}

function parseError(text) {
  const result = parsePastedPosting(text);
  assert.equal(result.ok, false);
  assert.equal(typeof result.error, "string");
  assert.ok(result.error.length > 0);
  return result.error;
}

test("whitespace-only qualification sections do not produce an applicable value", () => {
  const source = "자격 요건\n  \t\n담당업무\n서비스 개발";
  const candidate = parseOk(source);
  assert.equal(candidate.qualifications, null);
  assert.equal(candidate.jobDescription, source);
});

test("exports the pasted posting length limit and keeps the full normalized body", () => {
  assert.equal(MAX_PASTED_POSTING_LENGTH, 20000);
  const source = [
    "회사명: 한빛소프트",
    "공고 제목: 백엔드 개발자",
    "주요 업무",
    "API와 배치를 개발합니다.",
    "자격 요건",
    "Java와 Spring 경험",
    "우대 사항",
    "클라우드 경험",
    "마감일: 2027-01-15",
  ].join("\n");
  const candidate = parseOk(source);
  assert.equal(candidate.text, source);
  assert.equal(candidate.jobDescription, source);
  assert.equal(candidate.companyName, "한빛소프트");
  assert.equal(candidate.postingTitle, "백엔드 개발자");
  assert.equal(candidate.qualifications, "Java와 Spring 경험");
  assert.deepEqual(candidate.deadline, { kind: "DATE", date: "2027-01-15" });
  assert.deepEqual(candidate.warnings, []);
});

test("normalizes CRLF and CR to LF and preserves the full body in text and jobDescription", () => {
  const candidate = parseOk("회사명: 예시기업\r\n공고명: 서버 개발\r상세 설명\t유지");
  const expected = "회사명: 예시기업\n공고명: 서버 개발\n상세 설명\t유지";
  assert.equal(candidate.text, expected);
  assert.equal(candidate.jobDescription, expected);
  assert.equal(candidate.companyName, "예시기업");
  assert.equal(candidate.postingTitle, "서버 개발");
});

test("allows TAB and LF and keeps surrounding spaces in the stored body", () => {
  const source = "  회사명: 공백유지\n\t자격 요건\n내용\n";
  const candidate = parseOk(source);
  assert.equal(candidate.text, source);
  assert.equal(candidate.jobDescription, source);
  assert.equal(candidate.companyName, "공백유지");
  assert.equal(candidate.qualifications, "내용");
});

test("rejects blank input and whitespace-only input", () => {
  parseError("");
  parseError("   ");
  parseError("\n\t\n");
  parseError("\r\n\r");
});

test("rejects disallowed control characters except LF and TAB", () => {
  parseError("본문\u0000포함");
  parseError("본문\u0007포함");
  parseError("본문\u0008포함");
  parseError("본문\u000B포함");
  parseError("본문\u000C포함");
  parseError("본문\u007F포함");
  parseError("본문\u0085포함");
  parseOk("본문\t탭과\n줄바꿈은 허용");
});

test("rejects normalized length above 20000 UTF-16 units and accepts the exact limit", () => {
  const exact = "가".repeat(MAX_PASTED_POSTING_LENGTH);
  const over = `${exact}나`;
  const candidate = parseOk(exact);
  assert.equal(candidate.text.length, 20000);
  assert.equal(candidate.jobDescription, exact);
  parseError(over);

  const emojiExact = "😀".repeat(10000);
  assert.equal(emojiExact.length, 20000);
  parseOk(emojiExact);
  parseError(`${emojiExact}😀`);

  const crlfWithinLimit = `${"a".repeat(19998)}\r\nb`;
  assert.equal(crlfWithinLimit.length, 20001);
  const normalized = parseOk(crlfWithinLimit);
  assert.equal(normalized.text.length, 20000);
  assert.equal(normalized.text, `${"a".repeat(19998)}\nb`);

  const crlfOverLimit = `${"a".repeat(19999)}\r\nb`;
  assert.equal(crlfOverLimit.replace(/\r\n/g, "\n").length, 20001);
  parseError(crlfOverLimit);
});

test("does not infer company or title without explicit labels", () => {
  const source = "한빛소프트\n백엔드 개발자 채용\nJava 경험자";
  const candidate = parseOk(source);
  assert.equal(candidate.companyName, null);
  assert.equal(candidate.postingTitle, null);
  assert.equal(candidate.jobDescription, source);
  assert.equal(candidate.qualifications, null);
  assert.deepEqual(candidate.deadline, { kind: "UNKNOWN" });
});

test("reads explicit company and title labels including next-line values", () => {
  const sameLine = parseOk("기업명： 다음기업\n공고 제목: 프론트엔드");
  assert.equal(sameLine.companyName, "다음기업");
  assert.equal(sameLine.postingTitle, "프론트엔드");

  const nextLine = parseOk("회사명\n다음줄회사\n공고명:\n다음줄제목");
  assert.equal(nextLine.companyName, "다음줄회사");
  assert.equal(nextLine.postingTitle, "다음줄제목");
});

test("clears company or title and warns when labels repeat even with identical values", () => {
  const identicalCompany = parseOk("회사명: 같은회사\n기업명: 같은회사\n공고명: 개발자");
  assert.equal(identicalCompany.companyName, null);
  assert.equal(identicalCompany.postingTitle, "개발자");
  assert.equal(identicalCompany.warnings.length, 1);

  const differentTitle = parseOk("회사명: 한곳\n공고 제목: 제목A\n공고명: 제목B");
  assert.equal(differentTitle.companyName, "한곳");
  assert.equal(differentTitle.postingTitle, null);
  assert.equal(differentTitle.warnings.length, 1);
});

test("clears company over 200 and title over 300 without truncating the body", () => {
  const companyOk = "회".repeat(200);
  const companyOver = "회".repeat(201);
  const titleOk = "제".repeat(300);
  const titleOver = "제".repeat(301);

  const accepted = parseOk(`회사명: ${companyOk}\n공고 제목: ${titleOk}`);
  assert.equal(accepted.companyName, companyOk);
  assert.equal(accepted.postingTitle, titleOk);

  const rejectedCompany = parseOk(`회사명: ${companyOver}\n공고 제목: ${titleOk}\n본문유지`);
  assert.equal(rejectedCompany.companyName, null);
  assert.equal(rejectedCompany.postingTitle, titleOk);
  assert.equal(rejectedCompany.jobDescription.includes(companyOver), true);
  assert.equal(rejectedCompany.warnings.length, 1);

  const rejectedTitle = parseOk(`회사명: ${companyOk}\n공고명: ${titleOver}`);
  assert.equal(rejectedTitle.companyName, companyOk);
  assert.equal(rejectedTitle.postingTitle, null);
  assert.equal(rejectedTitle.warnings.length, 1);
});

test("extracts one qualification section and stops at recognized headings", () => {
  const source = [
    "회사명: 구간회사",
    "자격 요건:",
    "필수: Java",
    "Spring Boot",
    "",
    "우대 사항",
    "Kotlin",
    "근무조건",
    "주 5일",
  ].join("\n");
  const candidate = parseOk(source);
  assert.equal(candidate.qualifications, "필수: Java\nSpring Boot");
  assert.equal(candidate.text, source);
  assert.equal(candidate.jobDescription, source);

  const inline = parseOk("지원 자격: 학사 이상\n복지\n중식 제공");
  assert.equal(inline.qualifications, "학사 이상");

  const stopsAtApply = parseOk("자격요건\nSQL\n지원 방법\n이메일 접수");
  assert.equal(stopsAtApply.qualifications, "SQL");

  const stopsAtProcess = parseOk("지원자격\n포트폴리오\n전형 절차\n서류 면접");
  assert.equal(stopsAtProcess.qualifications, "포트폴리오");
});

test("does not merge multiple qualification sections", () => {
  const source = "자격 요건\nJava\n지원 자격\nSpring\n우대\nKotlin";
  const candidate = parseOk(source);
  assert.equal(candidate.qualifications, null);
  assert.equal(candidate.jobDescription, source);
  assert.equal(candidate.warnings.length, 1);
});

test("accepts only a full explicit calendar date or full OPEN deadline", () => {
  assert.deepEqual(parseOk("마감일: 2027-03-01").deadline, { kind: "DATE", date: "2027-03-01" });
  assert.deepEqual(parseOk("마감일: 2027.03.01").deadline, { kind: "DATE", date: "2027-03-01" });
  assert.deepEqual(parseOk("마감일: 2027/03/01").deadline, { kind: "DATE", date: "2027-03-01" });
  assert.deepEqual(parseOk("마감일: 2024-02-29").deadline, { kind: "DATE", date: "2024-02-29" });
  assert.deepEqual(parseOk("마감일: 0099-02-28").deadline, { kind: "DATE", date: "0099-02-28" });
  assert.deepEqual(parseOk("마감일: 0000-01-01").deadline, { kind: "UNKNOWN" });
  assert.deepEqual(parseOk("마감일: 상시 채용").deadline, { kind: "OPEN" });
  assert.deepEqual(parseOk("마감일: 상시 모집").deadline, { kind: "OPEN" });
  assert.deepEqual(parseOk("마감일:\n2027-03-01").deadline, { kind: "DATE", date: "2027-03-01" });
});

test("keeps timed, ranged, relative, until-hired, and partial deadlines unknown without truncation", () => {
  const unknownValues = [
    "2027-03-01 18:00",
    "2027.03.01 18:00:00",
    "2027/03/01T09:00",
    "2027-03-01 ~ 2027-03-31",
    "2027-03-01까지",
    "내일",
    "다음 주",
    "채용시 마감",
    "채용시까지",
    "상시 채용입니다",
    "2027-3-1",
    "2027-02-29",
    "2027-13-01",
    "2027-00-10",
    "03-01-2027",
  ];
  for (const value of unknownValues) {
    const source = `마감일: ${value}\n본문 전체 보존`;
    const candidate = parseOk(source);
    assert.deepEqual(candidate.deadline, { kind: "UNKNOWN" }, value);
    assert.equal(candidate.jobDescription, source);
    assert.equal(candidate.text.includes(value), true);
    assert.equal(candidate.warnings.length, 1, value);
  }
});

test("treats missing deadline as unknown and duplicate deadline labels as unknown with a warning", () => {
  const missing = parseOk("회사명: 마감없음\n본문");
  assert.deepEqual(missing.deadline, { kind: "UNKNOWN" });
  assert.deepEqual(missing.warnings, []);

  const duplicate = parseOk("마감일: 2027-03-01\n마감일: 2027-03-01");
  assert.deepEqual(duplicate.deadline, { kind: "UNKNOWN" });
  assert.equal(duplicate.warnings.length, 1);
});

test("does not treat unlabeled dates or heading-like sentences as extracted fields", () => {
  const source = "지원 마감은 2027-03-01입니다.\n자격 요건을 확인해 주세요.\n회사명은 본문에만 있습니다.";
  const candidate = parseOk(source);
  assert.equal(candidate.companyName, null);
  assert.equal(candidate.postingTitle, null);
  assert.equal(candidate.qualifications, null);
  assert.deepEqual(candidate.deadline, { kind: "UNKNOWN" });
  assert.equal(candidate.jobDescription, source);
});
