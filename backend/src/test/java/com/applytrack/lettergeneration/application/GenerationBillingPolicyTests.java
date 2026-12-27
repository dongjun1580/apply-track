package com.applytrack.lettergeneration.application;

import static org.junit.jupiter.api.Assertions.*;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class GenerationBillingPolicyTests {
 @Test void computesConservativeFixedRateMicros() {
  var policy = GenerationBillingPolicy.OPENAI;
  assertEquals(36_750L, policy.costMicros(1000, 8000));
  assertEquals(1L, policy.costMicros(1, 0));
  assertEquals(0L, policy.costMicros(0, 0));
  assertEquals(5_000_000L, policy.monthlyLimitMicros());
 }
 @Test void rejectsOversizedCallsAndInvalidUsage() {
  assertTrue(GenerationBillingPolicy.OPENAI.exceedsCallBudget(1_000_000));
  assertThrows(IllegalArgumentException.class, () -> new GenerationUsage(-1, 0));
  assertThrows(IllegalArgumentException.class, () -> new GenerationUsage(0, Long.MAX_VALUE));
 }
 @Test void blockedMonthShowsNoSpendableBalance() {
  var blocked = new GenerationBudgetStatus(LocalDate.of(2099,1,1), 10, 20, 100, true);
  assertEquals(0, blocked.remainingMicros());
  assertTrue(blocked.blocked());
 }
}