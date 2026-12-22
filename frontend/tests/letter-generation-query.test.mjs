import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import {
  LETTER_GENERATION_LIST_DEFAULTS, apiLetterGenerationCapabilityPath, apiLetterGenerationCreatePath,
  apiLetterGenerationImportPath, apiLetterGenerationListPath, apiLetterGenerationPath,
  isCanonicalLetterGenerationListPath, isLetterGenerationCapabilityPath, isLetterGenerationCreatePath,
  isLetterGenerationImportPath, isLetterGenerationJobPath, letterGenerationJobHref, letterGenerationListHref,
  parseLetterGenerationListQuery, parseUiLetterGenerationListSearchParams,
} from "../src/lib/letter-generation-query.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const jobId = "22345678-1234-1234-1234-123456789012";

function parseList(search) {
  return parseLetterGenerationListQuery(new URLSearchParams(search), LETTER_GENERATION_LIST_DEFAULTS);
}

test("defaults omitted generation queries and builds canonical paths", () => {
  assert.deepEqual(parseList(""), { ok: true, query: LETTER_GENERATION_LIST_DEFAULTS });
  assert.equal(apiLetterGenerationCapabilityPath(applicationId), `/api/applications/${applicationId}/letter-generations/capability`);
  assert.equal(apiLetterGenerationListPath(applicationId, LETTER_GENERATION_LIST_DEFAULTS), `/api/applications/${applicationId}/letter-generations?page=0&size=20`);
  assert.equal(apiLetterGenerationCreatePath(applicationId), `/api/applications/${applicationId}/letter-generations`);
  assert.equal(apiLetterGenerationPath(applicationId, jobId), `/api/applications/${applicationId}/letter-generations/${jobId}`);
  assert.equal(apiLetterGenerationImportPath(applicationId, jobId), `/api/applications/${applicationId}/letter-generations/${jobId}/import`);
  assert.equal(letterGenerationListHref(applicationId), `/applications/${applicationId}/letter-generations`);
  assert.equal(letterGenerationListHref(applicationId, 2), `/applications/${applicationId}/letter-generations?page=2`);
  assert.equal(letterGenerationJobHref(applicationId, jobId), `/applications/${applicationId}/letter-generations/${jobId}`);
  assert.equal(isCanonicalLetterGenerationListPath(`/api/applications/${applicationId}/letter-generations?page=0&size=20`), true);
  assert.equal(isLetterGenerationCapabilityPath(`/api/applications/${applicationId}/letter-generations/capability`), true);
  assert.equal(isLetterGenerationCreatePath(`/api/applications/${applicationId}/letter-generations`), true);
  assert.equal(isLetterGenerationJobPath(`/api/applications/${applicationId}/letter-generations/${jobId}`), true);
  assert.equal(isLetterGenerationImportPath(`/api/applications/${applicationId}/letter-generations/${jobId}/import`), true);
});

test("rejects duplicate, empty, unknown, and out-of-range generation queries", () => {
  for (const search of ["page=", "size=", "page=0&page=1", "page=0&ownerId=1", "page=-1", "size=0", "size=101", "page=01a", "page=2147483648"]) {
    assert.equal(parseList(search).ok, false, search);
  }
  assert.equal(parseUiLetterGenerationListSearchParams({ page: ["0", "1"] }).ok, false);
  assert.equal(parseUiLetterGenerationListSearchParams({ page: "0", size: "20" }).ok, false);
  assert.equal(isCanonicalLetterGenerationListPath(`/api/applications/${applicationId}/letter-generations?size=20&page=0`), false);
  assert.equal(isCanonicalLetterGenerationListPath(`/api/applications/${applicationId}/letter-generations`), false);
  assert.equal(isLetterGenerationJobPath(`/api/applications/${applicationId}/letter-generations/capability`), false);
  assert.equal(isCanonicalLetterGenerationListPath(`/api/applications/not-a-uuid/letter-generations?page=0&size=20`), false);
  assert.equal(isLetterGenerationJobPath(`/api/applications/${applicationId}/letter-generations/not-a-uuid`), false);
  assert.equal(isLetterGenerationImportPath(`/api/applications/${applicationId}/letter-generations/{${jobId}}/import`), false);
  assert.equal(isLetterGenerationCreatePath(`/api/applications/${applicationId.toUpperCase()}/letter-generations`), true);
});
