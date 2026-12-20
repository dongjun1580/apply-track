import { test } from "node:test";
import assert from "node:assert/strict";
import { isApplication, isApplicationSummary, isApplicationPage, deadlineDate, isTrashedApplicationSummary, isTrashedApplicationPage } from "../src/lib/application-response.ts";

const summary = {
  id: "12345678-1234-1234-1234-123456789012",
  companyName: "Example",
  postingTitle: "Engineer",
  deadline: { kind: "UNKNOWN" },
  submissionStatus: "PREPARING",
  submittedOn: null,
  revision: 0,
};
const item = {
  ...summary,
  sourceUrl: null,
  jobDescription: null,
  qualifications: null,
  memo: null,
  submittedPosting: null,
};

test("accepts a body-free list summary without treating it as full detail", () => {
  assert.equal("jobDescription" in summary, false);
  assert.equal("qualifications" in summary, false);
  assert.equal("submittedPosting" in summary, false);
  assert.equal("memo" in summary, false);
  assert.equal("sourceUrl" in summary, false);
  assert.equal(isApplicationSummary(summary), true);
  assert.equal(isApplicationPage({ items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isApplication(summary), false);
  assert.equal(isApplication(item), true);
});
test("rejects unknown status, missing revision, and invalid calendar dates before formatting", () => {
  assert.equal(isApplication(item), true);
  assert.equal(isApplication({ ...item, submissionStatus: "OTHER" }), false);
  assert.equal(isApplication({ ...item, deadline: { kind: "DATE", date: "2027-02-30" } }), false);
  assert.equal(isApplication({ ...item, deadline: { kind: "DATE_TIME", closesAt: "bad" } }), false);
  assert.equal(isApplicationSummary({ ...summary, revision: undefined }), false);
  assert.equal(isApplicationSummary({ ...summary, submittedOn: "2026-12-20" }), false);
  assert.equal(isApplicationSummary({ ...summary, submissionStatus: "SUBMITTED", submittedOn: "2026-12-20", revision: 1 }), true);
  assert.equal(isApplication({ ...item, submissionStatus: "SUBMITTED", submittedOn: "2026-12-20", revision: 1, submittedPosting: null }), true);
  assert.equal(isApplication({ ...item, submittedPosting: { companyName: "Example", postingTitle: "Engineer", sourceUrl: null, jobDescription: null, qualifications: null } }), false);
  assert.equal(isApplication({
    ...item, submissionStatus: "SUBMITTED", submittedOn: "2026-12-20", revision: 1,
    submittedPosting: { companyName: "Example", postingTitle: "Engineer", sourceUrl: null, jobDescription: "Build APIs", qualifications: null },
  }), true);
});
test("validates pages and converts precise deadlines to Seoul dates", () => {
  assert.equal(isApplicationPage({ items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isApplicationPage({ items: [item], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isApplicationPage({ items: [summary], page: 0, size: 20, totalElements: 1, totalPages: -1 }), false);
  assert.equal(deadlineDate({ kind: "DATE_TIME", closesAt: "2027-01-01T18:00:00Z" }), "2027-01-02");
});
test("accepts trash summaries without bodies and rejects invalid submittedOn, revision, or trashedAt", () => {
  const trashed = {
    id: summary.id,
    companyName: "Example",
    postingTitle: "Engineer",
    submissionStatus: "PREPARING",
    submittedOn: null,
    revision: 3,
    trashedAt: "2026-12-21T01:02:03.123456Z",
  };
  assert.equal(isTrashedApplicationSummary(trashed), true);
  assert.equal(isTrashedApplicationPage({ items: [trashed], page: 0, size: 20, totalElements: 1, totalPages: 1 }), true);
  assert.equal(isTrashedApplicationSummary({ ...trashed, submittedOn: "2026-12-20" }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, submissionStatus: "SUBMITTED", submittedOn: "2026-12-20" }), true);
  assert.equal(isTrashedApplicationSummary({ ...trashed, submissionStatus: "SUBMITTED", submittedOn: null }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, revision: -1 }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, revision: 1.5 }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, trashedAt: "2026-12-21" }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, jobDescription: "secret" }), false);
  assert.equal(isTrashedApplicationSummary({ ...trashed, memo: "note" }), false);
  assert.equal(isApplicationSummary(trashed), false);
  assert.equal(isApplication(trashed), false);
});
