"use client";

import {
  reviewedTransmissionHasSuggestedMasks, reviewedTransmissionPrivacyHints, suggestReviewedTransmissionMasks,
} from "@/lib/letter-generation-transmission";
import {
  letterGenerationTransmissionPolicyOf, reviewedTransmissionMaxChars, type LetterGenerationCapability,
} from "@/lib/letter-generation-response";

export default function ReviewedTransmissionPanel({
  capability,
  text,
  privacyAck,
  disabled,
  loading,
  loadFailed,
  loadMessage,
  missingStoredText,
  onTextChange,
  onPrivacyAckChange,
  onReload,
}: {
  capability: LetterGenerationCapability | null;
  text: string;
  privacyAck: boolean;
  disabled: boolean;
  loading: boolean;
  loadFailed: boolean;
  loadMessage: string;
  missingStoredText: boolean;
  onTextChange: (value: string) => void;
  onPrivacyAckChange: (value: boolean) => void;
  onReload?: () => void;
}) {
  const policy = letterGenerationTransmissionPolicyOf(capability);
  const maxChars = reviewedTransmissionMaxChars(capability);
  const suggestion = suggestReviewedTransmissionMasks(text);
  const hints = reviewedTransmissionPrivacyHints(text);
  const overLimit = text.length > maxChars;
  return <section className="status-card" aria-labelledby="reviewed-transmission-heading">
    <h2 id="reviewed-transmission-heading">전송할 글 검토</h2>
    <p className="note">원본 문서와 읽기 결과는 바꾸지 않습니다. 전송 전 편집 글은 화면 메모리에 보관합니다. 생성 요청을 보내면 확인한 글이 작업 입력으로 서버에 저장되고 Gemini에 전송됩니다.</p>
    <p className="note">파일명·문서 번호·개인 메타데이터는 기본 전송 글에 넣지 않습니다. 회사·공고 본문·자격 요건·문항은 포함하니 식별 정보가 있으면 직접 지워 주세요.</p>
    {missingStoredText && <p role="status">이전 작업에는 저장된 검토 전송문이 없습니다. 원문을 자동으로 넣지 않습니다. 전송할 글을 직접 작성하거나 목록에서 새 생성 흐름으로 다시 구성해 주세요.</p>}
    {loadMessage && <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>}
    {loadFailed && onReload && <p><button type="button" disabled={disabled} onClick={onReload}>전송 글 다시 불러오기</button></p>}
    <p>
      <label htmlFor="reviewed-transmission-text">전송할 글</label>
    </p>
    <p>
      <textarea id="reviewed-transmission-text" value={text} disabled={disabled || loading}
        rows={16} style={{ width: "100%", whiteSpace: "pre-wrap" }}
        onChange={event => onTextChange(event.target.value)} />
    </p>
    <p className="note">{text.length}자 · 최대 {maxChars}자{overLimit ? " · 허용 길이를 넘었습니다." : ""}</p>
    {reviewedTransmissionHasSuggestedMasks(suggestion) && <p className="note">
      이메일 {suggestion.emailCount}곳 · 전화번호 {suggestion.phoneCount}곳 · 주민등록번호 {suggestion.rrnCount}곳을 찾았습니다. 가림은 제안이며 최종 글은 직접 확인해야 합니다.
    </p>}
    {reviewedTransmissionHasSuggestedMasks(suggestion) && <p>
      <button type="button" disabled={disabled || loading} onClick={() => onTextChange(suggestion.text)}>
        이메일·전화번호·주민등록번호 가림 제안 적용
      </button>
    </p>}
    {(hints.email || hints.phone || hints.rrn || hints.secret) && <p className="note">
      아직 이메일·전화번호·주민등록번호 또는 비밀키처럼 보이는 값이 남아 있을 수 있습니다. 일치한 값은 오류 안내에 넣지 않습니다.
    </p>}
    <p className="note">이름, 주소, 생년월일, 식별 가능한 경력, 회사 기밀, 비밀값은 자동으로 찾지 못할 수 있으니 직접 확인하고 제거해 주세요.</p>
    {policy?.requiresReviewedText && <p>
      <label htmlFor="reviewed-transmission-privacy-ack">
        <input id="reviewed-transmission-privacy-ack" type="checkbox" checked={privacyAck} disabled={disabled || loading}
          onChange={event => onPrivacyAckChange(event.target.checked)} />
        {" "}개인정보·민감정보·기밀정보를 제거했고, 전송할 글을 직접 확인했습니다.
      </label>
    </p>}
  </section>;
}
