"use client";

import { useState } from "react";
import { MAX_PASTED_POSTING_LENGTH, parsePastedPosting } from "@/lib/pasted-posting";
import {
  defaultPastedPostingSelection, emptyPastedPostingSelection, hasSelectedApplicablePastedPostingField,
  isPastedPostingFieldApplicable, mergePastedPostingSelection, pastedPostingApplyWouldOverwrite,
  pastedPostingDeadlineLabel, shouldApplyPastedPostingPreview,
  type PastedPostingCandidate, type PastedPostingCurrent, type PastedPostingFieldKey, type PastedPostingSelection,
} from "@/lib/pasted-posting-draft";

const fieldLabels: Record<PastedPostingFieldKey, string> = {
  companyName: "회사명",
  postingTitle: "공고 제목",
  jobDescription: "상세 업무",
  qualifications: "자격 요건",
  deadline: "마감 정보",
};

function candidateText(candidate: PastedPostingCandidate, field: PastedPostingFieldKey): string {
  if (field === "deadline") return pastedPostingDeadlineLabel(candidate.deadline);
  if (field === "jobDescription") return candidate.jobDescription;
  const value = candidate[field];
  return value ?? "";
}

export default function PastedPostingPanel({
  disabled,
  raw,
  current,
  onRawChange,
  onActivity,
  onApply,
}: {
  disabled: boolean;
  raw: string;
  current: PastedPostingCurrent;
  onRawChange: (value: string) => void;
  onActivity: () => void;
  onApply: (next: PastedPostingCurrent) => void;
}) {
  const [preview, setPreview] = useState<PastedPostingCandidate | null>(null);
  const [previewRaw, setPreviewRaw] = useState("");
  const [previewGeneration, setPreviewGeneration] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [selection, setSelection] = useState<PastedPostingSelection>(emptyPastedPostingSelection);
  const [reviewedOriginal, setReviewedOriginal] = useState(false);
  const [panelMessage, setPanelMessage] = useState("");

  function invalidatePreview() {
    setGeneration(value => value + 1);
    setPreview(null);
    setPreviewRaw("");
    setSelection(emptyPastedPostingSelection);
    setReviewedOriginal(false);
  }

  function changeRaw(value: string) {
    onActivity();
    onRawChange(value);
    invalidatePreview();
    setPanelMessage(value ? "본문이 바뀌었습니다. 후보를 다시 미리보기 해 주세요." : "");
  }

  function showPreview() {
    onActivity();
    const nextGeneration = generation + 1;
    setGeneration(nextGeneration);
    setReviewedOriginal(false);
    const parsed = parsePastedPosting(raw);
    if (!parsed.ok) {
      setPreview(null);
      setPreviewRaw("");
      setSelection(emptyPastedPostingSelection);
      setPanelMessage(parsed.error);
      return;
    }
    setPreview(parsed.candidate);
    setPreviewRaw(raw);
    setPreviewGeneration(nextGeneration);
    setSelection(defaultPastedPostingSelection(current, parsed.candidate));
    setPanelMessage("후보를 확인한 뒤 반영할 항목과 원문 확인을 선택해 주세요.");
  }

  function applySelection() {
    onActivity();
    if (!preview || !shouldApplyPastedPostingPreview({
      previewRaw,
      currentRaw: raw,
      previewGeneration,
      currentGeneration: generation,
      reviewedOriginal,
      hasPreview: true,
    })) {
      setPanelMessage(preview
        ? "원문 확인을 표시하고, 본문이 바뀌지 않은 미리보기에서만 반영할 수 있습니다."
        : "먼저 후보를 미리보기 해 주세요.");
      return;
    }
    if (!hasSelectedApplicablePastedPostingField(preview, selection)) {
      setPanelMessage("반영할 수 있는 후보 항목을 하나 이상 선택해 주세요. 빈 후보와 직접 확인 마감은 현재 값을 유지합니다.");
      return;
    }
    if (pastedPostingApplyWouldOverwrite(current, preview, selection)
      && !window.confirm("선택한 후보로 현재 입력된 항목을 바꿀까요?")) {
      setPanelMessage("반영을 취소했습니다. 현재 입력은 유지됩니다.");
      return;
    }
    onApply(mergePastedPostingSelection(current, preview, selection));
    setReviewedOriginal(false);
    setPanelMessage("선택한 후보를 반영했습니다. 저장 전에 내용을 확인해 주세요.");
  }

  return <fieldset disabled={disabled}>
    <legend>공고 본문 붙여넣기</legend>
    <p>공고 본문을 붙여 넣고 후보를 확인한 뒤, 선택한 항목만 아래 편집란에 반영합니다. 미리보기는 외부로 전송하지 않으며, 반영한 항목은 준비 중으로 저장할 때 서버에 보관됩니다.</p>
    <p>
      <label htmlFor="pasted-posting-body">공고 본문</label>
      <textarea
        id="pasted-posting-body"
        value={raw}
        onChange={event => changeRaw(event.target.value)}
        style={{ display: "block", width: "100%", minHeight: "8rem" }}
      />
    </p>
    <p>최대 {MAX_PASTED_POSTING_LENGTH}자입니다. 미리보기는 버튼을 눌러야 만들며, 길이 초과나 잘못된 본문은 오류로 안내하고 기존 입력은 유지합니다.</p>
    <button id="pasted-posting-preview" type="button" onClick={showPreview}>후보 미리보기</button>
    {panelMessage && <p role="status">{panelMessage}</p>}
    {preview && <>
      <p>아래 후보는 미리보기입니다. 반영하기 전에는 편집란이 바뀌지 않습니다.</p>
      {(Object.keys(fieldLabels) as PastedPostingFieldKey[]).map(field => <div key={field}>
        <p>{fieldLabels[field]} 후보</p>
        {isPastedPostingFieldApplicable(preview, field)
          ? <p style={{ whiteSpace: "pre-wrap" }}>{candidateText(preview, field)}</p>
          : <p>후보 없음 — 현재 값을 유지합니다.</p>}
      </div>)}
      {preview.warnings.length > 0 && <>
        <p>붙여넣은 본문의 확인 사항</p>
        <ul>{preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
      </>}
      <p>반영할 항목</p>
      {(Object.keys(fieldLabels) as PastedPostingFieldKey[]).map(field => <p key={field}>
        <label>
          <input
            type="checkbox"
            id={`pasted-field-${field}`}
            checked={selection[field]}
            disabled={!isPastedPostingFieldApplicable(preview, field)}
            onChange={event => setSelection(previous => ({ ...previous, [field]: event.target.checked }))}
          />
          {fieldLabels[field]} 반영
        </label>
      </p>)}
      <p>
        <label>
          <input
            type="checkbox"
            checked={reviewedOriginal}
            id="pasted-posting-reviewed"
            onChange={event => setReviewedOriginal(event.target.checked)}
          />
          붙여넣은 원문을 확인했습니다
        </label>
      </p>
      <button id="pasted-posting-apply" type="button" onClick={applySelection}>선택한 후보 반영</button>
    </>}
  </fieldset>;
}
