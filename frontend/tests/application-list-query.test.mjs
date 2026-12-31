import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import {
  API_LIST_DEFAULTS,
  UI_LIST_DEFAULTS,
  apiListPath,
  isCanonicalApiListPath,
  applicationsHref,
  applicationDetailHref,
  applicationNavigationHref,
  listReturnHref,
  parseListQuery,
  parseUiPageSearchParams,
  uiListSearch,
  withListFilters,
  withListPage,
} from "../src/lib/application-list-query.ts";

function parse(search, defaults = API_LIST_DEFAULTS) {
  return parseListQuery(new URLSearchParams(search), defaults);
}

test("omitted API query uses ALL/NEWEST/ALL and omitted UI query uses PREPARING/DEADLINE/ALL", () => {
  assert.deepEqual(parse(""), { ok: true, query: API_LIST_DEFAULTS });
  assert.deepEqual(parseUiPageSearchParams({}), { ok: true, query: UI_LIST_DEFAULTS });
  assert.equal(applicationsHref(UI_LIST_DEFAULTS), "/applications");
  assert.equal(apiListPath(API_LIST_DEFAULTS), "/api/applications?page=0&size=20&submissionStatus=ALL&sort=NEWEST&deadline=ALL");
});

test("decodes and encodes explicit list conditions including ALL and paging", () => {
  const parsed = parse("page=2&size=10&submissionStatus=SUBMITTED&sort=DEADLINE&deadline=SOON");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.query, {
    page: 2, size: 10, submissionStatus: "SUBMITTED", sort: "DEADLINE", deadline: "SOON",
  });
  assert.equal(apiListPath(parsed.query), "/api/applications?page=2&size=10&submissionStatus=SUBMITTED&sort=DEADLINE&deadline=SOON");
  const ui = parseUiPageSearchParams({
    submissionStatus: "ALL", sort: "NEWEST", deadline: "TODAY", page: "1",
  });
  assert.equal(ui.ok, true);
  if (!ui.ok) return;
  assert.equal(uiListSearch(ui.query), "page=1&submissionStatus=ALL&sort=NEWEST&deadline=TODAY");
  assert.equal(applicationsHref(ui.query), "/applications?page=1&submissionStatus=ALL&sort=NEWEST&deadline=TODAY");
});

test("filter changes reset page and page links keep the other conditions", () => {
  const current = {
    page: 3, size: 20, submissionStatus: "PREPARING", sort: "DEADLINE", deadline: "OPEN",
  };
  assert.deepEqual(withListFilters(current, { submissionStatus: "ALL" }), {
    page: 0, size: 20, submissionStatus: "ALL", sort: "DEADLINE", deadline: "OPEN",
  });
  assert.equal(
    applicationsHref(withListPage(current, 4)),
    "/applications?page=4&deadline=OPEN",
  );
});

test("accepts API keys in any order and fills omitted API defaults", () => {
  const parsed = parse("deadline=CLOSED&sort=DEADLINE&submissionStatus=ALL&size=20&page=0");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(apiListPath(parsed.query), "/api/applications?page=0&size=20&submissionStatus=ALL&sort=DEADLINE&deadline=CLOSED");
  assert.deepEqual(parse("page=1&size=20"), {
    ok: true,
    query: { page: 1, size: 20, submissionStatus: "ALL", sort: "NEWEST", deadline: "ALL" },
  });
});

test("rejects empty, invalid, duplicate, unknown, and non-ASCII page values", () => {
  const invalid = [
    "page=",
    "size=",
    "submissionStatus=",
    "page=-1",
    "page=1.5",
    "page=01a",
    "page=2147483648",
    "size=0",
    "size=101",
    "size=20.0",
    "submissionStatus=preparing",
    "submissionStatus=READY",
    "sort=OLDEST",
    "deadline=WEEK",
    "page=0&page=1",
    "deadline=ALL&deadline=TODAY",
    "ownerId=1",
    "now=1",
    "page=0&foo=1",
    "page=１",
  ];
  for (const search of invalid) {
    assert.equal(parse(search).ok, false, search);
  }
  assert.equal(parseUiPageSearchParams({ page: ["0", "1"] }).ok, false);
  assert.equal(parseUiPageSearchParams({ extra: "1" }).ok, false);
  assert.equal(parse("page=2147483647&size=100&submissionStatus=ALL&sort=NEWEST&deadline=UNKNOWN").ok, true);
});

test("accepts long leading-zero page and size and forwards canonical numbers", () => {
  const parsed = parse("page=00000000000&size=00000000000000000020&submissionStatus=PREPARING&sort=DEADLINE&deadline=ALL");
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.deepEqual(parsed.query, {
    page: 0, size: 20, submissionStatus: "PREPARING", sort: "DEADLINE", deadline: "ALL",
  });
  assert.equal(
    apiListPath(parsed.query),
    "/api/applications?page=0&size=20&submissionStatus=PREPARING&sort=DEADLINE&deadline=ALL",
  );
  const maxPage = parse("page=00000000002147483647&size=00000000000000000100");
  assert.equal(maxPage.ok, true);
  if (!maxPage.ok) return;
  assert.equal(maxPage.query.page, 2147483647);
  assert.equal(maxPage.query.size, 100);
  assert.equal(
    apiListPath(maxPage.query),
    "/api/applications?page=2147483647&size=100&submissionStatus=ALL&sort=NEWEST&deadline=ALL",
  );
});

test("rejects oversized numeric page and size even with long leading zeros", () => {
  const invalid = [
    "page=2147483648",
    "page=99999999999",
    "page=00000000002147483648",
    "size=101",
    "size=00000000000000000101",
    "size=1000",
  ];
  for (const search of invalid) {
    assert.equal(parse(search).ok, false, search);
  }
});

test("company or title search round trips with literal reserved characters and resets paging", () => {
  const q = "백엔드 C++ & 100%_#?=개발";
  const parsed = parseUiPageSearchParams({ q: "  " + q + "  ", page: "2", deadline: "SOON" });
  assert.equal(parsed.ok, true);
  const query = parsed.query;
  assert.equal(query.q, q);
  assert.deepEqual(parse(uiListSearch(query), UI_LIST_DEFAULTS), parsed);
  assert.equal(isCanonicalApiListPath(apiListPath(query)), true);
  assert.deepEqual(parse(apiListPath(query).split("?")[1]), parsed);
  assert.equal(withListPage(query, 4).q, q);
  assert.equal(withListFilters(query, { sort: "NEWEST" }).q, q);
  assert.equal(applicationsHref(withListFilters(query, { q: undefined })), "/applications?deadline=SOON");
});

test("rejects duplicate, empty, control and oversized terms, counting Unicode code points", () => {
  for (const q of ["", "  ", "a\n", "\u007f", "x\u0000", "😀".repeat(101)]) {
    assert.equal(parseUiPageSearchParams({ q }).ok, false);
  }
  assert.equal(parse("q=a&q=b").ok, false);
  assert.equal(parseUiPageSearchParams({ q: "😀".repeat(100) }).ok, true);
});

test("detail links preserve list controls and literal search terms across a reload", () => {
  const id = "12345678-1234-1234-1234-123456789012";
  const query = { page: 4, size: 10, submissionStatus: "SUBMITTED", sort: "NEWEST",
    deadline: "TODAY", q: "C++ & 개발#100%?page=3" };
  const detail = applicationDetailHref(id, query);
  assert.equal(detail, "/applications/" + id + "?" + uiListSearch(query));
  const raw = Object.fromEntries(new URLSearchParams(detail.split("?")[1]));
  assert.equal(listReturnHref(raw), applicationsHref(query));
  assert.equal(applicationDetailHref(id, UI_LIST_DEFAULTS), "/applications/" + id);
});

test("direct detail visits and invalid return conditions lead to the default list", () => {
  for (const raw of [{}, { page: "-1" }, { q: ["a", "b"] }, { returnTo: "https://example.invalid" }]) {
    assert.equal(listReturnHref(raw), "/applications");
  }
});

test("application workflow keeps list filters separate from child pagination", () => {
  const id = "12345678-1234-1234-1234-123456789012";
  const detail = "/applications/" + id;
  const search = uiListSearch({ ...UI_LIST_DEFAULTS, page: 5, size: 10, sort: "NEWEST",
    deadline: "TODAY", submissionStatus: "ALL", q: "C++ 100% & 개발#?list=x" });
  const context = new URLSearchParams({ list: search }).toString();
  for (const child of ["edit", "preparation", "preparation/sources", "preparation/capture-history",
    "letters", "letter-generations", "progress", "planning"]) {
    const path = detail + "/" + child;
    assert.equal(applicationNavigationHref(id, detail, search, path), path + "?" + context);
    const back = href => applicationNavigationHref(id, path, "page=1&" + context, href);
    assert.equal(back(detail), detail + "?" + search);
    assert.equal(back("/applications"), "/applications?" + search);
    assert.equal(back(path + "?page=2#top"), path + "?page=2&" + context + "#top");
    assert.equal(back("/documents"), "/documents");
    assert.equal(back("/applications/another"), "/applications/another");
  }
});

test("invalid or absent workflow context does not affect navigation", () => {
  for (const raw of ["", "page=5", "list=q%3Da&list=q%3Db", "list=page%3D-1", "list=https://example.invalid"]) {
    assert.equal(applicationNavigationHref("id", "/applications/id/edit", raw, "/applications"), "/applications");
  }
});
