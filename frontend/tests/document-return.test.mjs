import { test } from "node:test";
import assert from "node:assert/strict";
import { URL, URLSearchParams } from "node:url";
import { parseDocumentReturn, withDocumentReturn } from "../src/lib/document-return.ts";

const applicationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const list = new URLSearchParams({ page:"2", sort:"NEWEST", q:"C++ & 100% 개발" }).toString();

test("document registration and reading preserve the original application and list", () => {
  for (const kind of ["RESUME", "COVER_LETTER"]) {
    const context = parseDocumentReturn({ applicationId, kind, list });
    assert.equal(context.listHref, "/applications?" + list);
    assert.equal(context.sourcesHref, "/applications/" + applicationId + "/preparation/sources?" + new URLSearchParams({ list }));
    for (const href of ["/document-versions/v/extractions?page=1", "/extractions/job?page=1"]) {
      const target = new URL(withDocumentReturn(href, context), "http://localhost");
      assert.equal(target.searchParams.get("page"), "1");
      assert.deepEqual(parseDocumentReturn(Object.fromEntries(target.searchParams)), context);
    }
    assert.equal(withDocumentReturn("/api/files/123", context), "/api/files/123");
  }
});

test("invalid return data cannot supply an arbitrary destination", () => {
  assert.equal(parseDocumentReturn({}), null);
  assert.equal(parseDocumentReturn({ applicationId, kind: ["RESUME","RESUME"] }), null);
  assert.equal(parseDocumentReturn({ applicationId: "//example.invalid", kind: "RESUME" }), null);
  const context = parseDocumentReturn({ applicationId, kind: "RESUME", list: "returnTo=//example.invalid" });
  assert.equal(context.sourcesHref, "/applications/" + applicationId + "/preparation/sources");
  assert.equal(withDocumentReturn("/extractions/job", null), "/extractions/job");
});
