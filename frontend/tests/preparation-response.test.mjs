import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captureDownloadPath, isCaptureCreated, isPreparationFileInfo, isPreparationView, isQuestionView,
} from "../src/lib/preparation-response.ts";
import { isFileInfo } from "../src/lib/document-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const captureId = "32345678-1234-1234-1234-123456789012";
const fileId = "42345678-1234-1234-1234-123456789012";
const questionId = "52345678-1234-1234-1234-123456789012";

const file = {
  id: fileId,
  originalName: "question.png",
  mediaType: "image/png",
  size: 2048,
  createdAt: "2026-12-20T01:00:00Z",
};
const capture = { id: captureId, position: 1, file, createdAt: "2026-12-20T01:01:00Z" };
const question = {
  id: questionId,
  position: 1,
  prompt: "지원 동기를 작성해 주세요.",
  limitValue: 500,
  limitUnit: "CHARACTERS",
  spacePolicy: "INCLUDED",
  confirmed: true,
};
const view = {
  applicationId,
  submissionStatus: "PREPARING",
  revision: 0,
  automaticExtractionAvailable: false,
  captures: [capture],
  questions: [question],
};

test("accepts image capture metadata and a closed readonly preparation view", () => {
  assert.equal(isPreparationFileInfo(file), true);
  assert.equal(isPreparationFileInfo({ ...file, mediaType: "image/jpeg", originalName: "question.jpg" }), true);
  assert.equal(isQuestionView(question), true);
  assert.equal(isQuestionView({ ...question, limitValue: null, limitUnit: "UNKNOWN", spacePolicy: "UNKNOWN" }), true);
  assert.equal(isPreparationView(view, applicationId), true);
  assert.equal(isPreparationView({ ...view, submissionStatus: "SUBMITTED", revision: 3 }, applicationId), true);
  assert.equal(isPreparationView({ ...view, captures: [], questions: [] }, applicationId), true);
  assert.equal(isCaptureCreated({ captureId, preparation: view }, applicationId), true);
  assert.equal(captureDownloadPath(fileId), `/api/files/${fileId}`);
});

test("rejects document files, foreign parents, non-boolean extraction flags, and invalid question enums", () => {
  assert.equal(isFileInfo(file), false);
  assert.equal(isPreparationFileInfo({ ...file, mediaType: "application/pdf" }), false);
  assert.equal(isPreparationFileInfo({ ...file, mediaType: "image/webp" }), false);
  assert.equal(isPreparationFileInfo({ ...file, size: 10485761 }), false);
  assert.equal(isPreparationView({ ...view, applicationId: otherApplicationId }, applicationId), false);
  assert.equal(isPreparationView({ ...view, automaticExtractionAvailable: true }, applicationId), true);
  assert.equal(isPreparationView({ ...view, automaticExtractionAvailable: "true" }, applicationId), false);
  assert.equal(isPreparationView({ ...view, submissionStatus: "DRAFT" }, applicationId), false);
  assert.equal(isQuestionView({ ...question, prompt: "  지원 동기  " }), false);
  assert.equal(isQuestionView({ ...question, limitValue: null, limitUnit: "CHARACTERS" }), false);
  assert.equal(isQuestionView({ ...question, limitUnit: "WORDS" }), false);
  assert.equal(isQuestionView({ ...question, spacePolicy: "TRIMMED" }), false);
  assert.equal(isPreparationView({ ...view, questions: [{ ...question, position: 2 }] }, applicationId), false);
  assert.equal(isCaptureCreated({ captureId: questionId, preparation: view }, applicationId), false);
  assert.equal(captureDownloadPath("https://evil.example/file"), null);
});

test("rejects oversized capture or question lists and duplicate capture files", () => {
  const captures = Array.from({ length: 21 }, (_, index) => ({
    ...capture,
    id: `32345678-1234-1234-1234-${String(index).padStart(12, "0")}`,
    position: index + 1,
    file: { ...file, id: `42345678-1234-1234-1234-${String(index).padStart(12, "0")}` },
  }));
  const questions = Array.from({ length: 31 }, (_, index) => ({
    ...question,
    id: `52345678-1234-1234-1234-${String(index).padStart(12, "0")}`,
    position: index + 1,
  }));
  assert.equal(isPreparationView({ ...view, captures }, applicationId), false);
  assert.equal(isPreparationView({ ...view, questions }, applicationId), false);
  assert.equal(isPreparationView({
    ...view,
    captures: [capture, { ...capture, id: questionId, position: 2 }],
  }, applicationId), false);
});
