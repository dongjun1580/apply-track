import { ocrPrompts } from "@/lib/question-split";
import { MAX_PROMPT_LENGTH, MAX_QUESTIONS } from "@/lib/preparation-response";

export default function QuestionSplit({ text, count, existing, onApply }: {
  text: string;
  count: number;
  existing?: boolean;
  onApply?: (parts: string[]) => void;
}) {
  const parts = ocrPrompts(text);
  if (parts.length < 2) return null;
  if (count + parts.length > MAX_QUESTIONS || parts.some(part => part.length > MAX_PROMPT_LENGTH)) {
    return <p className="note">나누면 문항 수 또는 길이 제한을 넘습니다. 최대 30문항, 문항당 5,000자까지 가능합니다.</p>;
  }
  return <div className="question-split">
    <strong>문항 {parts.length}개가 보여요</strong>
    {!text.trim().startsWith(parts[0]) && <p>첫 문항 앞의 안내 문구는 제외됩니다.</p>}
    <ol>{parts.map((part, i) => <li key={i}>{part}</li>)}</ol>
    {existing && <p className="note">기존 제한과 공백 설정은 첫 문항에 유지됩니다. 나눈 뒤 각 문항을 다시 확인해 주세요.</p>}
    <button type="button" disabled={!onApply} onClick={() => onApply?.(parts)}>
      {parts.length}개 문항으로 {existing ? "나누기" : "나눠서 추가"}
    </button>
  </div>;
}
