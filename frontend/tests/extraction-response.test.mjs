import { test } from "node:test";
import assert from "node:assert/strict";
import { isExtractionResponse } from "../src/lib/extraction-response.ts";
const partial = { sourceUrl: "https://www.saramin.co.kr/", companyName: "회사", postingTitle: "채용", jobDescription: null, qualifications: null, deadline: { kind: "UNKNOWN" }, deadlineLabel: null, active: null, missingFields: ["jobDescription"], warnings: [], reviewRequired: true };
test("partial metadata remains a review candidate", () => assert.equal(isExtractionResponse(partial), true));
test("rejects missing fields and malformed provider data", () => {
  for (const value of [null, {}, { ...partial, companyName: 2 }, { ...partial, warnings: [null] }, { ...partial, reviewRequired: false }, { ...partial, deadline: { kind: "DATE_TIME", closesAt: "2027-01-01T12:00:00" } }]) assert.equal(isExtractionResponse(value), false);
});
test("preserves date-only and offset-aware deadlines", () => {
  assert.equal(isExtractionResponse({ ...partial, deadline: { kind: "DATE", date: "2027-02-30" } }), false);
  assert.equal(isExtractionResponse({ ...partial, deadline: { kind: "DATE", date: "2027-01-01" } }), true);
  assert.equal(isExtractionResponse({ ...partial, deadline: { kind: "DATE_TIME", closesAt: "2027-01-01T12:00:00+09:00" } }), true);
});
