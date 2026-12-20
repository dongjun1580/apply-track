import { test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import {
  applicationEditPayload, draftFromApplication, editResponseMatches, isApplicationEditRequest, isHttpSourceUrl,
  isPreciseDateTime, isSafeRevision, normalizeEditFields, optionalText, requiredText, sameDateTimeInstant, stripField,
} from "../src/lib/application-edit-request.ts";

const detail = {
  id: "12345678-1234-1234-1234-123456789012",
  companyName: "Example",
  postingTitle: "Engineer",
  deadline: { kind: "DATE_TIME", closesAt: "2027-01-15T18:00:00.123456+09:00" },
  submissionStatus: "PREPARING",
  submittedOn: null,
  revision: 2,
  sourceUrl: "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=1",
  jobDescription: "Build APIs",
  qualifications: null,
  memo: "메모",
  submittedPosting: null,
};

test("normalizes stripped fields and keeps DATE_TIME ISO text including offset and fraction", () => {
  const draft = draftFromApplication(detail);
  assert.equal(draft.closesAt, "2027-01-15T18:00:00.123456+09:00");
  const payload = applicationEditPayload(2, {
    ...draft,
    companyName: " Example ",
    postingTitle: " Engineer ",
    sourceUrl: " https://example.com/jobs/1 ",
    jobDescription: "  ",
    memo: "  메모  ",
  });
  assert.deepEqual(payload, {
    revision: 2,
    companyName: "Example",
    postingTitle: "Engineer",
    sourceUrl: "https://example.com/jobs/1",
    jobDescription: null,
    qualifications: null,
    memo: "메모",
    deadline: { kind: "DATE_TIME", closesAt: "2027-01-15T18:00:00.123456+09:00" },
  });
});

test("rejects unsafe revisions, non-http URLs, and invalid deadlines", () => {
  const draft = draftFromApplication(detail);
  assert.equal(isSafeRevision(0), true);
  assert.equal(isSafeRevision(-1), false);
  assert.equal(isSafeRevision(1.5), false);
  assert.equal(isSafeRevision(Number.MAX_SAFE_INTEGER + 1), false);
  assert.equal(applicationEditPayload(-1, draft), null);
  assert.equal(applicationEditPayload(1.2, draft), null);
  assert.equal(isHttpSourceUrl("file:///tmp"), false);
  assert.equal(isHttpSourceUrl("https://user:pass@example.com/jobs"), false);
  assert.equal(normalizeEditFields({ ...draft, sourceUrl: "ftp://example.com" }), null);
  assert.equal(normalizeEditFields({ ...draft, companyName: "   " }), null);
  assert.equal(isPreciseDateTime("2027-01-15T18:00:00"), false);
  assert.equal(normalizeEditFields({ ...draft, kind: "DATE_TIME", closesAt: "2027-01-15T18:00" }), null);
  assert.equal(normalizeEditFields({ ...draft, kind: "DATE", date: "2027-02-30", closesAt: "" }), null);
});

test("strips Java whitespace only and keeps NBSP, NNBSP, figure space, BOM, and NEL", () => {
  const preserved = "\u00A0Example\u2007\u202F\uFEFF\u0085";
  assert.equal(stripField(`\u0009\u001C ${preserved} \u001F\u3000`), preserved);
  assert.equal(stripField("\u00A0\u2007\u202F\uFEFF\u0085"), "\u00A0\u2007\u202F\uFEFF\u0085");
  assert.equal(stripField("\u001C\u001D\u001E\u001F"), "");
  assert.equal(requiredText("\u00A0Example\uFEFF", 200), "\u00A0Example\uFEFF");
  assert.equal(requiredText("\u001C\u001C", 200), null);
  assert.equal(optionalText("\u00A0", 10000), "\u00A0");
  assert.equal(optionalText("\u001C  \u001F", 10000), null);
  const draft = draftFromApplication({
    ...detail,
    companyName: "\u00A0Example\uFEFF",
    memo: "메모\u00A0",
  });
  const payload = applicationEditPayload(2, draft);
  assert.equal(payload?.companyName, "\u00A0Example\uFEFF");
  assert.equal(payload?.memo, "메모\u00A0");
  assert.equal(applicationEditPayload(2, { ...draft, companyName: "\u001C\u00A0Example\uFEFF\u001C" })?.companyName, "\u00A0Example\uFEFF");
});

test("accepts ZoneOffset through 18:00 and keeps ISO years, micros, and unchanged DATE_TIME text", () => {
  assert.equal(isPreciseDateTime("2027-01-15T18:00:00+18:00"), true);
  assert.equal(isPreciseDateTime("2027-01-15T18:00:00-18:00"), true);
  assert.equal(isPreciseDateTime("2027-01-15T18:00:00+18:01"), false);
  assert.equal(isPreciseDateTime("2027-01-15T18:00:00-18:30"), false);
  assert.equal(isPreciseDateTime("0099-06-01T00:00:00.123456Z"), true);
  assert.equal(sameDateTimeInstant("0099-12-31T23:30:00.123456-01:00", "0100-01-01T00:30:00.123456Z"), true);
  assert.equal(sameDateTimeInstant("0099-12-31T23:30:00.123456-01:00", "0100-01-01T00:30:00.123457Z"), false);
  const payload = applicationEditPayload(2, draftFromApplication(detail));
  assert.equal(payload?.deadline.kind, "DATE_TIME");
  assert.equal(payload?.deadline.closesAt, "2027-01-15T18:00:00.123456+09:00");
});

test("matches a 200 view after UTC rewrite without treating a different instant as success", () => {
  const payload = applicationEditPayload(2, draftFromApplication(detail));
  assert.ok(payload);
  const rewritten = {
    ...detail,
    deadline: { kind: "DATE_TIME", closesAt: "2027-01-15T09:00:00.123456Z" },
  };
  assert.equal(sameDateTimeInstant(detail.deadline.closesAt, rewritten.deadline.closesAt), true);
  assert.equal(editResponseMatches(payload, rewritten, detail.id), true);
  assert.equal(editResponseMatches(payload, { ...rewritten, companyName: "Other" }, detail.id), false);
  assert.equal(editResponseMatches(payload, {
    ...rewritten, deadline: { kind: "DATE_TIME", closesAt: "2027-01-15T09:00:00.123457Z" },
  }, detail.id), false);
  assert.equal(editResponseMatches(payload, rewritten, "22345678-1234-1234-1234-123456789012"), false);
});

test("keeps max-length Korean edit fields valid when escaped JSON exceeds 256KiB", () => {
  const payload = applicationEditPayload(1, {
    companyName: "가".repeat(200),
    postingTitle: "나".repeat(300),
    sourceUrl: "https://example.com/jobs/1",
    jobDescription: "다".repeat(20000),
    qualifications: "라".repeat(20000),
    memo: "마".repeat(10000),
    kind: "UNKNOWN",
    date: "",
    closesAt: "",
  });
  assert.ok(payload);
  const utf8 = Buffer.byteLength(JSON.stringify(payload));
  const escaped = JSON.stringify(payload).replace(/[\u0080-\uffff]/g, char =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
  assert.ok(utf8 < 262144);
  assert.ok(Buffer.byteLength(escaped) > 262144);
  assert.ok(Buffer.byteLength(escaped) <= 1048576);
  assert.equal(isApplicationEditRequest(JSON.parse(escaped)), true);
});
