import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import { isAsciiLongRevision } from "../src/lib/application-trash-query.ts";
import {
  STAGE_LIST_DEFAULTS, apiProgressPath, apiStageCreatePath, apiStageDeletePath, apiStageListPath,
  apiStagePath, isCanonicalStageListPath, parseStageQuery, parseStageRevisionQuery,
  parseUiStageSearchParams, progressHref, withStagePage,
} from "../src/lib/application-progress-query.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const stageId = "22345678-1234-1234-1234-123456789012";

function parse(search) {
  return parseStageQuery(new URLSearchParams(search), STAGE_LIST_DEFAULTS);
}

test("defaults omitted stage query and preserves page in the UI URL", () => {
  assert.deepEqual(parse(""), { ok: true, query: STAGE_LIST_DEFAULTS });
  assert.deepEqual(parseUiStageSearchParams({}), { ok: true, query: STAGE_LIST_DEFAULTS });
  assert.equal(apiStageListPath(applicationId, STAGE_LIST_DEFAULTS), `/api/applications/${applicationId}/stages?page=0&size=20`);
  assert.equal(progressHref(applicationId, STAGE_LIST_DEFAULTS), `/applications/${applicationId}/progress`);
  assert.equal(progressHref(applicationId, withStagePage(STAGE_LIST_DEFAULTS, 2)), `/applications/${applicationId}/progress?page=2`);
  assert.equal(apiProgressPath(applicationId), `/api/applications/${applicationId}/progress`);
  assert.equal(apiStageCreatePath(applicationId), `/api/applications/${applicationId}/stages`);
  assert.equal(apiStagePath(applicationId, stageId), `/api/applications/${applicationId}/stages/${stageId}`);
});

test("rejects duplicate, empty, unknown, and non-ascii stage query values", () => {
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
  assert.equal(parseUiStageSearchParams({ page: ["0", "1"] }).ok, false);
  assert.equal(isCanonicalStageListPath(`/api/applications/${applicationId}/stages?page=0&size=20`), true);
  assert.equal(isCanonicalStageListPath(`/api/applications/${applicationId}/stages?size=20&page=0`), false);
  assert.equal(isCanonicalStageListPath(`/api/applications/${applicationId}/stages`), false);
  assert.equal(isCanonicalStageListPath(`/api/applications/${applicationId}/progress`), false);
});

test("accepts DELETE revision as an ASCII Long via the existing helper", () => {
  assert.equal(isAsciiLongRevision("0"), true);
  assert.equal(isAsciiLongRevision("9223372036854775807"), true);
  assert.equal(parseStageRevisionQuery(new URLSearchParams("revision=3")), "3");
  assert.equal(parseStageRevisionQuery(new URLSearchParams("revision=9223372036854775807")), "9223372036854775807");
  assert.equal(parseStageRevisionQuery(new URLSearchParams("revision=9223372036854775808")), null);
  assert.equal(parseStageRevisionQuery(new URLSearchParams("revision=3&revision=3")), null);
  assert.equal(parseStageRevisionQuery(new URLSearchParams("revision=3&page=0")), null);
  assert.equal(parseStageRevisionQuery(new URLSearchParams("")), null);
  assert.equal(
    apiStageDeletePath(applicationId, stageId, "4"),
    `/api/applications/${applicationId}/stages/${stageId}?revision=4`,
  );
});
