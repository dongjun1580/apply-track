import { useState, type ReactNode } from "react";
import { classifyMail, MAX_MAIL_TEXT } from "@/lib/mail-preview";
import type { StageView } from "@/lib/application-progress-response";

export default function MailPreview({ stages, disabled, onApply, planningLink }: {
  stages: StageView[];
  disabled: boolean;
  onApply: (target: string, result: "PASSED" | "FAILED") => boolean;
  planningLink: ReactNode;
}) {
  const [text, setText] = useState("");
  const [target, setTarget] = useState("");
  const [result, setResult] = useState<ReturnType<typeof classifyMail> | null>(null);
  const [applied, setApplied] = useState(false);
  function reset() {
    setTarget("");
    setResult(null);
    setApplied(false);
  }
  return <details className="mail-preview status-card">
    <summary>채용 메일에서 전형 결과 확인</summary>
    <p className="note">결과가 적힌 문장만 붙여 넣으세요. Gmail에 접속하지 않고 이 화면에서만 판별합니다. 메일 원문은 저장하거나 전송하지 않습니다.</p>
    <label htmlFor="mail-text">메일 문구</label>
    <textarea id="mail-text" rows={4} value={text} autoComplete="off" spellCheck={false}
      placeholder="예시) 서류 전형에 합격하셨습니다."
      onChange={event => { setText(event.target.value); reset(); }} />
    <div className="actions">
      <button type="button" disabled={text.length > MAX_MAIL_TEXT || !text.trim()} onClick={() => {
        reset(); setResult(classifyMail(text));
      }}>결과 확인</button>
      <button type="button" disabled={!text} onClick={() => { setText(""); reset(); }}>지우기</button>
    </div>
    <div role="status">
      {text.length > MAX_MAIL_TEXT && <p>메일 문구를 {MAX_MAIL_TEXT}자 이내로 줄여 주세요.</p>}
      {result === "UNKNOWN" && <p>결과를 판단하기 어렵습니다. 원문을 확인한 뒤 직접 기록하세요.</p>}
      {result === "LOOKUP" && <p>결과 조회 안내입니다. 합격 여부는 미확인으로 남겨 두세요. {planningLink}</p>}
      {applied && <p>결과를 입력했습니다. 해당 전형에서 저장해 주세요.</p>}
    </div>
    {(result === "PASSED" || result === "FAILED") && <div className="mail-candidate">
      <strong>예상 결과 · {result === "PASSED" ? "합격" : "불합격"}</strong>
      <p>메일과 대조한 뒤 대상 전형을 선택하세요. 전체 최종 결과는 바뀌지 않습니다.</p>
      <label htmlFor="mail-target">입력할 전형</label>
      <div className="actions">
        <select id="mail-target" disabled={disabled} value={target} onChange={event => setTarget(event.target.value)}>
          <option value="">전형 선택</option>
          {stages.map(stage => <option key={stage.id} value={stage.id}>{stage.position}번 · {stage.title}</option>)}
          <option value="new">새 전형 등록란</option>
        </select>
        <button type="button" disabled={disabled || !target || (target !== "new" && !stages.some(s => s.id === target))}
          onClick={() => {
            if (onApply(target, result)) { setText(""); reset(); setApplied(true); }
          }}>전형 결과란에 입력</button>
      </div>
    </div>}
  </details>;
}
