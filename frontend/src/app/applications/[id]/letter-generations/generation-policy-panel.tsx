import {
  formatUsdFromMicros, letterGenerationBudgetOf, letterGenerationBudgetPeriodLabel, letterGenerationPolicyOf,
  type LetterGenerationCapability,
} from "@/lib/letter-generation-response";

export function generationTransmissionConsentLabel(capability: LetterGenerationCapability | null, retry: boolean): string {
  if (letterGenerationPolicyOf(capability) && letterGenerationBudgetOf(capability)) {
    return retry
      ? "위에 표시한 현재 제공자·모델·비용·보관 정책과 고정된 입력의 외부 전송에 다시 동의합니다."
      : "위에 표시한 제공자·모델·비용·보관 정책과 파일명·버전·회사·모집명, 검토된 본문·확인 문항을 외부로 보내는 데 동의합니다.";
  }
  return retry
    ? "위에 표시한 현재 제공자·모델과 고정된 입력의 외부 전송에 다시 동의합니다."
    : "위에 표시한 제공자·모델·파일명·버전·회사·모집명과 검토된 본문·확인 문항을 외부로 보내는 데 동의합니다.";
}

export default function GenerationPolicyPanel({
  capability,
}: {
  capability: LetterGenerationCapability | null;
}) {
  const policy = letterGenerationPolicyOf(capability);
  const budget = letterGenerationBudgetOf(capability);
  if (!policy || !budget) return null;
  const monthly = formatUsdFromMicros(policy.monthlyLimitMicros);
  const perCall = formatUsdFromMicros(policy.perCallLimitMicros);
  const spent = formatUsdFromMicros(budget.spentMicros);
  const reserved = formatUsdFromMicros(budget.reservedMicros);
  const remaining = formatUsdFromMicros(budget.remainingMicros);
  if (!monthly || !perCall || !spent || !reserved || !remaining) return null;
  return <section className="status-card" aria-labelledby="generation-policy-heading">
    <h2 id="generation-policy-heading">비용과 보관 정책</h2>
    <p>제공자 {policy.providerName} · 모델 {policy.modelName} · 정책 {policy.version}</p>
    <p>통화 {policy.currency} · {letterGenerationBudgetPeriodLabel(budget.periodStart)}</p>
    <p>앱 월 한도 {monthly} · 호출당 상한 {perCall} · 출력 상한 {policy.maxOutputTokens}토큰</p>
    <p>앱 계산 사용액 {spent} · 예약·보류 {reserved} · 남은 예산 {remaining}</p>
    <p className="note">사용액·예약·남은 예산은 앱이 고정 요금으로 계산한 값입니다. 공급자 청구서나 청구 상한을 보장하지 않습니다.</p>
    {budget.blocked && <p role="status">사용액 확인이 필요해 새 생성 요청이 중단되었습니다. 이전 요청의 결과 확인은 계속할 수 있습니다.</p>}
    <p>API 데이터는 기본적으로 모델 학습에 쓰이지 않습니다. 일부 로그는 최대 30일 보관될 수 있고, 예외가 있습니다.</p>
    <p>응답 저장 설정은 {policy.store ? "저장" : "저장하지 않음"}이며, 모든 보관을 없앤다는 뜻은 아닙니다. 학습 사용 동의는 {policy.trainingOptIn ? "선택됨" : "선택하지 않음"}입니다.</p>
    <p>{policy.retentionNotice}</p>
    <p>
      공식 데이터 정책: <a href={policy.dataPolicyUrl} rel="noopener noreferrer" target="_blank">{policy.dataPolicyUrl}</a>
    </p>
  </section>;
}
