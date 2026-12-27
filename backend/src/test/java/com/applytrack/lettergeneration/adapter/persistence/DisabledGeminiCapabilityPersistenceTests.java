package com.applytrack.lettergeneration.adapter.persistence;

import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.lettergeneration.application.GenerationTransmissionPolicy;
import com.applytrack.lettergeneration.application.LetterGenerationOperations;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
 "OPENAI_LETTER_GENERATION_ENABLED=true",
 "OPENAI_API_KEY=unused-test-key",
 "GEMINI_LETTER_GENERATION_ENABLED=false",
 "applytrack.letter-generation.polling-enabled=false",
 "applytrack.extraction.polling-enabled=false"
})
class DisabledGeminiCapabilityPersistenceTests {
 @Autowired LetterGenerationOperations operations;
 @Autowired LinkExternalIdentity identities;
 @Autowired JdbcTemplate jdbc;

 @Test void disabledCapabilityPublishesPolicyWithoutCreatingBudgetMonth() {
  UUID owner = identities.link("google", "disabled-openai-budget-" + UUID.randomUUID());
  UUID application = UUID.randomUUID();
  try {
   jdbc.update("""
    insert into job_application(id,owner_id,request_id,company_name,posting_title,deadline_kind,submission_status)
    values(?,?,?,'Example','Backend','UNKNOWN','PREPARING')
    """, application, owner, UUID.randomUUID());
   LocalDate month = LocalDate.now(ZoneOffset.UTC).withDayOfMonth(1);
   Integer before = jdbc.queryForObject("select count(*) from generation_budget_month where period_start=?", Integer.class, month);
   var capability = operations.capability(owner, application);
   assertThat(capability.available()).isFalse();
   assertThat(capability.policyVersion()).isNull();
   assertThat(capability.providerName()).isNull();
   assertThat(capability.modelName()).isNull();
   assertThat(capability.policy()).isNull();
   assertThat(capability.budget()).isNull();
   assertThat(capability.transmissionPolicy()).isEqualTo(GenerationTransmissionPolicy.GEMINI_FREE);
   assertThat(jdbc.queryForObject("select count(*) from generation_budget_month where period_start=?", Integer.class, month)).isEqualTo(before);
  } finally {
   jdbc.update("delete from job_application where id=? and owner_id=?", application, owner);
   jdbc.update("delete from external_identity where user_id=?", owner);
   jdbc.update("delete from app_user where id=?", owner);
  }
 }
}
