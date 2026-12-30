// Synthetic data shared by generation and submission browser checks.
export const APP_ID = "12345678-1234-1234-1234-123456789012";
export const SUCCEEDED_JOB_ID = "f2345678-1234-1234-1234-123456789012";
export const IMPORTED_LETTER_ID = "02345678-1234-1234-1234-123456789012";
export const QUESTION_ID = "42345678-1234-1234-1234-123456789012";
export const RESUME_DOC_ID = "52345678-1234-1234-1234-123456789012";
export const COVER_DOC_ID = "62345678-1234-1234-1234-123456789012";
export const RESUME_VER_ID = "72345678-1234-1234-1234-123456789012";
export const COVER_VER_ID = "82345678-1234-1234-1234-123456789012";
export const RESUME_FILE_ID = "92345678-1234-1234-1234-123456789012";
export const COVER_FILE_ID = "a2345678-1234-1234-1234-123456789012";
export const RESUME_EXT_B = "c2345678-1234-1234-1234-123456789012";
export const COVER_EXT_B = "e2345678-1234-1234-1234-123456789012";
export const STAMP = "2026-12-22T01:00:00Z";
export const EDITED_AI_ANSWER = "검토 후 직접 수정한 합성 답변입니다.";
export const resumeFile = fileInfo(RESUME_FILE_ID, "resume.pdf");
export const coverFile = fileInfo(COVER_FILE_ID, "cover.pdf");
export const JOB_INPUTS = [
  {
    kind: "RESUME", documentId: RESUME_DOC_ID, documentVersionId: RESUME_VER_ID, versionNo: 1,
    documentTitle: "기본 이력서", file: resumeFile, extractionId: RESUME_EXT_B, reviewRevision: 2,
  },
  {
    kind: "COVER_LETTER", documentId: COVER_DOC_ID, documentVersionId: COVER_VER_ID, versionNo: 2,
    documentTitle: "기본 자기소개서", file: coverFile, extractionId: COVER_EXT_B, reviewRevision: 3,
  },
];
export const POSTING = {
  companyName: "테스트회사", postingTitle: "백엔드", sourceUrl: null,
  jobDescription: "서버 개발", qualifications: null,
};

function fileInfo(id, name) {
  return { id, originalName: name, mediaType: "application/pdf", size: 2048, createdAt: STAMP };
}

export function importedLetterView() {
  return {
    id: IMPORTED_LETTER_ID, applicationId: APP_ID, origin: "AI", status: "DRAFT", revision: 0,
    preparationRevision: 7, confirmedAt: null, parentLetterId: null, generationJobId: SUCCEEDED_JOB_ID,
    posting: POSTING,
    inputs: JOB_INPUTS.map((input) => ({
      kind: input.kind, documentId: input.documentId, documentVersionId: input.documentVersionId,
      versionNo: input.versionNo, documentTitle: input.documentTitle, file: input.file,
    })),
    answers: [{
      questionId: QUESTION_ID, position: 1, prompt: "지원 동기를 작성해 주세요.",
      limitValue: 500, limitUnit: "CHARACTERS", spacePolicy: "INCLUDED", text: "합성 수정안 답변",
    }],
    createdAt: STAMP, updatedAt: STAMP,
  };
}

const draft = importedLetterView();
export const AI_LETTER = {
  ...draft, status: "CONFIRMED", revision: 2,
  confirmedAt: "2026-12-22T02:00:00Z", updatedAt: "2026-12-22T02:00:00Z",
  answers: [{ ...draft.answers[0], text: EDITED_AI_ANSWER }],
};
