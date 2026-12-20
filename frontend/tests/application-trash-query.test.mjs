import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import {
  TRASH_LIST_DEFAULTS, apiTrashPath, isAsciiLongRevision, isCanonicalTrashListPath, parseTrashQuery,
  parseTrashRevisionQuery, parseUiTrashSearchParams, trashHref, withTrashPage,
} from "../src/lib/application-trash-query.ts";

function parse(search) {
  return parseTrashQuery(new URLSearchParams(search), TRASH_LIST_DEFAULTS);
}

test("defaults omitted trash query and preserves page in the UI URL", () => {
  assert.deepEqual(parse(""), { ok: true, query: TRASH_LIST_DEFAULTS });
  assert.deepEqual(parseUiTrashSearchParams({}), { ok: true, query: TRASH_LIST_DEFAULTS });
  assert.equal(apiTrashPath(TRASH_LIST_DEFAULTS), "/api/applications/trash?page=0&size=20");
  assert.equal(trashHref(TRASH_LIST_DEFAULTS), "/applications/trash");
  assert.equal(trashHref(withTrashPage(TRASH_LIST_DEFAULTS, 2)), "/applications/trash?page=2");
});

test("rejects duplicate, empty, unknown, and non-ascii trash query values", () => {
  for (const search of [
    "page=",
    "size=",
    "page=0&page=1",
    "size=20&size=10",
    "page=0&ownerId=1",
    "page=-1",
    "page=1.5",
    "size=0",
    "size=101",
    "page=01a",
    "page= 1",
  ]) {
    assert.equal(parse(search).ok, false, search);
  }
  assert.equal(parseUiTrashSearchParams({ page: ["0", "1"] }).ok, false);
  assert.equal(isCanonicalTrashListPath("/api/applications/trash?page=0&size=20"), true);
  assert.equal(isCanonicalTrashListPath("/api/applications/trash?size=20&page=0"), false);
  assert.equal(isCanonicalTrashListPath("/api/applications/trash"), false);
  assert.equal(isCanonicalTrashListPath("/api/applications/12345678-1234-1234-1234-123456789012"), false);
});

test("accepts DELETE revision as an ASCII Long and rejects extra keys", () => {
  assert.equal(isAsciiLongRevision("0"), true);
  assert.equal(isAsciiLongRevision("9223372036854775807"), true);
  assert.equal(isAsciiLongRevision("9223372036854775808"), false);
  assert.equal(isAsciiLongRevision("-1"), false);
  assert.equal(isAsciiLongRevision("1.0"), false);
  assert.equal(parseTrashRevisionQuery(new URLSearchParams("revision=3")), "3");
  assert.equal(parseTrashRevisionQuery(new URLSearchParams("revision=3&revision=3")), null);
  assert.equal(parseTrashRevisionQuery(new URLSearchParams("revision=3&page=0")), null);
  assert.equal(parseTrashRevisionQuery(new URLSearchParams("")), null);
});
