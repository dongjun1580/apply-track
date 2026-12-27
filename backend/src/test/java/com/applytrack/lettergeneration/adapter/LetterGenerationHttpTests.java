package com.applytrack.lettergeneration.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
import com.applytrack.lettergeneration.adapter.web.LetterGenerationRequestSizeFilter;
import com.applytrack.lettergeneration.application.LetterGenerationWorker;
import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "applytrack.letter-generation.polling-enabled=false",
        "applytrack.extraction.polling-enabled=false"
})
class LetterGenerationUnconfiguredHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired LetterGenerationRequestSizeFilter sizeFilter;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();
    private final Map<UUID, String> subjects = new HashMap<>();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(sizeFilter)
                .apply(springSecurity())
                .build();
    }

    @AfterEach
    void cleanup() {
        for (UUID owner : testUsers) {
            jdbc.update("delete from letter_generation_answer where owner_id=?", owner);
            jdbc.update("delete from letter_generation_question where owner_id=?", owner);
            jdbc.update("delete from letter_generation_input where owner_id=?", owner);
            jdbc.update("update letter_generation_job set retry_of=null where owner_id=?", owner);
            jdbc.update("delete from letter_generation_job where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void unconfiguredCreateReturns503AndWritesNoJobRows() throws Exception {
        UUID owner = linkedOwner("generation-unconfigured");
        UUID application = application(owner, "PREPARING");
        UUID requestId = UUID.randomUUID();

        mvc.perform(get(capability(application)).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.policyVersion").value(nullValue()))
                .andExpect(jsonPath("$.providerName").value(nullValue()))
                .andExpect(jsonPath("$.modelName").value(nullValue()));

        mvc.perform(post(base(application))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(requestId, 0, 0, UUID.randomUUID(), UUID.randomUUID(),
                                UUID.randomUUID(), UUID.randomUUID(), true, true)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("LETTER_GENERATION_UNAVAILABLE"));
        mvc.perform(post(base(application))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(UUID.randomUUID(), 0, 0, UUID.randomUUID(), UUID.randomUUID(),
                                UUID.randomUUID(), UUID.randomUUID(), true, true)
                                .replace("\"possibleDuplicateCostAcknowledged\":false}",
                                        "\"possibleDuplicateCostAcknowledged\":false,"
                                                + "\"expectedProviderName\":\"fake-provider\","
                                                + "\"expectedModelName\":\"fake-model\"}")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("LETTER_GENERATION_UNAVAILABLE"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
        assertThat(count("select count(*) from letter_generation_input where owner_id=?", owner)).isZero();
    }

    @Test
    void ownerAndTrashAreHiddenAsApplicationNotFound() throws Exception {
        UUID owner = linkedOwner("generation-unconfigured-owner");
        UUID foreign = linkedOwner("generation-unconfigured-foreign");
        UUID application = application(owner, "PREPARING");
        UUID trashed = application(owner, "PREPARING");
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        mvc.perform(get(capability(application)).with(authentication(foreign)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(capability(trashed)).with(authentication(owner)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(post(base(application))
                        .with(authentication(foreign)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(UUID.randomUUID(), 0, 0, UUID.randomUUID(), UUID.randomUUID(),
                                UUID.randomUUID(), UUID.randomUUID(), true, true)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(base(trashed)).with(authentication(owner)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", foreign)).isZero();
    }

    private RequestPostProcessor authentication(UUID owner) {
        String subject = subjects.get(owner);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(owner, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID linkedOwner(String prefix) {
        String subject = prefix + "-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        subjects.put(id, subject);
        return id;
    }

    private UUID application(UUID owner, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        if ("SUBMITTED".equals(status)) {
            jdbc.update("""
                    update job_application
                       set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                           submitted_company_name='Example', submitted_posting_title='Backend'
                     where id=?
                    """, id);
        }
        return id;
    }

    private int count(String sql, UUID owner) {
        Integer value = jdbc.queryForObject(sql, Integer.class, owner);
        return value == null ? 0 : value;
    }

    private static String base(UUID applicationId) {
        return "/api/applications/" + applicationId + "/letter-generations";
    }

    private static String capability(UUID applicationId) {
        return base(applicationId) + "/capability";
    }

    private static String createBody(
            UUID requestId,
            long applicationRevision,
            long preparationRevision,
            UUID resumeVersion,
            UUID resumeExtraction,
            UUID coverVersion,
            UUID coverExtraction,
            boolean incomplete,
            boolean transmission
    ) {
        return """
                {"requestId":"%s","applicationRevision":%d,"preparationRevision":%d,
                 "inputs":[
                   {"kind":"RESUME","documentVersionId":"%s","extractionId":"%s","reviewRevision":1},
                   {"kind":"COVER_LETTER","documentVersionId":"%s","extractionId":"%s","reviewRevision":1}
                 ],
                 "incompleteSourceAcknowledged":%s,"externalTransmissionConfirmed":%s,
                 "policyVersion":"letter-generation-v1","retryOf":null,"possibleDuplicateCostAcknowledged":false}
                """.formatted(
                requestId, applicationRevision, preparationRevision,
                resumeVersion, resumeExtraction, coverVersion, coverExtraction,
                incomplete, transmission);
    }
}

@SpringBootTest(properties = {
        "applytrack.letter-generation.polling-enabled=false",
        "applytrack.extraction.polling-enabled=false"
})
@Import(FakeLetterGenerationProviderConfiguration.class)
class LetterGenerationHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired LetterGenerationRequestSizeFilter sizeFilter;
    @Autowired FakeLetterGenerationProvider provider;
    @Autowired LetterGenerationWorker worker;
    @Autowired com.applytrack.lettergeneration.application.LetterGenerationStore generationStore;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();
    private final Map<UUID, String> subjects = new HashMap<>();

    @BeforeEach
    void prepare() {
        provider.reset();
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(sizeFilter)
                .apply(springSecurity())
                .build();
    }

    @AfterEach
    void cleanup() {
        provider.reset();
        for (UUID owner : testUsers) {
            jdbc.update("delete from letter_generation_answer where owner_id=?", owner);
            jdbc.update("delete from letter_generation_question where owner_id=?", owner);
            jdbc.update("delete from letter_generation_input where owner_id=?", owner);
            jdbc.update("delete from letter_answer where owner_id=?", owner);
            jdbc.update("delete from letter_input where owner_id=?", owner);
            jdbc.update("delete from letter_version where owner_id=? and parent_letter_id is not null", owner);
            jdbc.update("delete from letter_version where owner_id=?", owner);
            jdbc.update("update letter_generation_job set retry_of=null where owner_id=?", owner);
            jdbc.update("delete from letter_generation_job where owner_id=?", owner);
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from preparation_source where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void capabilityReportsFakeProviderAndHidesForeignOrTrashedApplications() throws Exception {
        UUID owner = linkedOwner("generation-capability");
        UUID foreign = linkedOwner("generation-capability-foreign");
        UUID application = application(owner, "PREPARING");
        UUID trashed = application(owner, "PREPARING");
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        mvc.perform(get(capability(application)).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.policyVersion").value("letter-generation-v1"))
                .andExpect(jsonPath("$.providerName").value("fake-provider"))
                .andExpect(jsonPath("$.modelName").value("fake-model"));
        provider.unavailable();
        mvc.perform(get(capability(application)).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.policyVersion").value(nullValue()))
                .andExpect(jsonPath("$.providerName").value(nullValue()))
                .andExpect(jsonPath("$.modelName").value(nullValue()));
        mvc.perform(get(capability(application)).with(authentication(foreign)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(base(trashed) + "/" + UUID.randomUUID()).with(authentication(owner)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
    }

    @Test
    void createRequiresExactReadyReviewedSourcesConsentRevisionsAndTextLimits() throws Exception {
        UUID owner = linkedOwner("generation-exact");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");

        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID(), true, false)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CONSENT_REQUIRED"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID(), 1, 0)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID(), 0, 0, 2, 1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));

        jdbc.update("update content_extraction set reviewed=false, reviewed_at=null, revision=0 where id=?",
                ready.resumeExtractionId());
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        jdbc.update("""
                update content_extraction
                   set reviewed=true, reviewed_at=current_timestamp, revision=1
                 where id=?
                """, ready.resumeExtractionId());

        jdbc.update("""
                update content_extraction
                   set status='FAILED', extracted_text=null, char_count=null, completeness=null,
                       failure_code='PARSE_FAILED', reviewed=false, reviewed_at=null, revision=0
                 where id=?
                """, ready.coverExtractionId());
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SOURCE_TEXT_MISSING"));
        jdbc.update("""
                update content_extraction
                   set status='SUCCEEDED', extracted_text='자소서 본문', char_count=6, completeness='UNVERIFIED',
                       failure_code=null, reviewed=true, reviewed_at=current_timestamp, revision=1,
                       finished_at=current_timestamp
                 where id=?
                """, ready.coverExtractionId());

        jdbc.update("delete from preparation_source where application_id=? and kind='COVER_LETTER'",
                ready.applicationId());
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SOURCE_REQUIRED"));
        select(owner, ready.applicationId(), "COVER_LETTER", ready.coverDocumentId(), ready.coverVersionId());

        UUID otherVersion = version(owner, ready.resumeDocumentId(), "RESUME", "resume-v2.pdf");
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(
                                UUID.randomUUID(), 0, 0,
                                otherVersion, ready.resumeExtractionId(),
                                ready.coverVersionId(), ready.coverExtractionId(),
                                1, 1, true, true)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SOURCE_REQUIRED"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(
                                UUID.randomUUID(), 0, 0,
                                ready.resumeVersionId(), ready.coverExtractionId(),
                                ready.coverVersionId(), ready.resumeExtractionId(),
                                1, 1, true, true)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));

        String hugeResume = "가".repeat(50_001);
        String hugeCover = "나".repeat(50_000);
        jdbc.update("update content_extraction set extracted_text=?, char_count=? where id=?",
                hugeResume, hugeResume.length(), ready.resumeExtractionId());
        jdbc.update("update content_extraction set extracted_text=?, char_count=? where id=?",
                hugeCover, hugeCover.length(), ready.coverExtractionId());
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("INPUT_TOO_LARGE"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
    }

    @Test
    void reviewedTransmissionSurvivesWorkerReplayAndPreservesEveryOriginal() throws Exception {
        UUID owner = linkedOwner("reviewed-flow");
        ReadyApplication ready = readyApplication(owner, "Original resume text", "Original cover text");
        java.util.Map<String, java.util.List<String>> originals = new java.util.LinkedHashMap<>();
        for (String table : java.util.List.of("file_asset", "document", "document_version", "content_extraction")) {
            originals.put(table, jdbc.queryForList("select to_jsonb(t)::text from " + table
                    + " t where owner_id=? order by id", String.class, owner));
        }
        UUID request = UUID.randomUUID();
        String ordinary = ready.createBody(request).stripTrailing();
        String body = ordinary.substring(0, ordinary.length() - 1)
                + ",\"reviewedTransmission\":{\"text\":\"Synthetic reviewed experience\",\"confirmed\":true}}";
        MvcResult created = mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isAccepted()).andReturn();
        String job = JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        worker.runOnce();
        assertThat(provider.lastPrompt().reviewedTransmissionText()).isEqualTo("Synthetic reviewed experience");
        assertThat(provider.lastPrompt().sources()).isEmpty();
        mvc.perform(get(base(ready.applicationId()) + "/" + job).with(authentication(owner)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.reviewedTransmissionText").value("Synthetic reviewed experience"));
        provider.unavailable();
        mvc.perform(post(base(ready.applicationId())).with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(job));
        mvc.perform(post(base(ready.applicationId())).with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("Synthetic reviewed experience", "Edited experience")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
        assertThat(provider.calls()).isEqualTo(1);
        for (var original : originals.entrySet()) {
            assertThat(jdbc.queryForList("select to_jsonb(t)::text from " + original.getKey()
                    + " t where owner_id=? order by id", String.class, owner)).isEqualTo(original.getValue());
        }
    }

    @Test
    void createAcceptsThenReplaysSameRequestAndRejectsDifferentFingerprint() throws Exception {
        UUID owner = linkedOwner("generation-replay");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        UUID requestId = UUID.randomUUID();

        MvcResult created = mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(requestId)))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andExpect(jsonPath("$.providerName").value("fake-provider"))
                .andExpect(jsonPath("$.modelName").value("fake-model"))
                .andExpect(jsonPath("$.candidate").value(nullValue()))
                .andExpect(jsonPath("$.importedLetterId").value(nullValue()))
                .andReturn();
        String jobId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(requestId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(jobId))
                .andExpect(jsonPath("$.status").value("QUEUED"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(requestId, 0, 1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GENERATION_IN_PROGRESS"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "select provider_name from letter_generation_job where id=?",
                String.class,
                UUID.fromString(jobId))).isEqualTo("fake-provider");
        assertThat(jdbc.queryForObject(
                "select model_name from letter_generation_job where id=?",
                String.class,
                UUID.fromString(jobId))).isEqualTo("fake-model");
        mvc.perform(get(base(ready.applicationId())).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(jobId))
                .andExpect(jsonPath("$.items[0].candidate").doesNotExist())
                .andExpect(jsonPath("$.items[0].inputs").doesNotExist())
                .andExpect(jsonPath("$.items[0].questions").doesNotExist());
    }

    @Test
    void configuredCreateWithoutExpectedNamesRequiresConsentAndWritesNoRows() throws Exception {
        UUID owner = linkedOwner("generation-consent-names");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");

        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.legacyCreateBody(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CONSENT_REQUIRED"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
        assertThat(provider.calls()).isZero();
    }

    @Test
    void mismatchedExpectedTargetRejectsNewRequestWithoutRowsOrCalls() throws Exception {
        UUID owner = linkedOwner("generation-policy-changed");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");

        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\"other-provider\"", "\"fake-model\"")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GENERATION_POLICY_CHANGED"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\"fake-provider\"", "\"other-model\"")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GENERATION_POLICY_CHANGED"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
        assertThat(count("select count(*) from letter_generation_input where owner_id=?", owner)).isZero();
        assertThat(provider.calls()).isZero();
    }

    @Test
    void malformedExpectedNamesAreRejectedAtTheWebBoundary() throws Exception {
        UUID owner = linkedOwner("generation-malformed-names");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        String tooLong = "a".repeat(65);

        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(UUID.randomUUID(), ready, "null", "null")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(UUID.randomUUID(), ready, "null", "\"fake-model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(UUID.randomUUID(), ready, "\"fake-provider\"", "null")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","applicationRevision":0,"preparationRevision":0,
                                 "inputs":[
                                   {"kind":"RESUME","documentVersionId":"%s","extractionId":"%s","reviewRevision":1},
                                   {"kind":"COVER_LETTER","documentVersionId":"%s","extractionId":"%s","reviewRevision":1}
                                 ],
                                 "incompleteSourceAcknowledged":true,"externalTransmissionConfirmed":true,
                                 "policyVersion":"letter-generation-v1","retryOf":null,
                                 "possibleDuplicateCostAcknowledged":false,
                                 "expectedProviderName":"fake-provider"}
                                """.formatted(
                                UUID.randomUUID(),
                                ready.resumeVersionId(), ready.resumeExtractionId(),
                                ready.coverVersionId(), ready.coverExtractionId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\"fake-provider\"", "\"fake\\u0001model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\" fake-provider\"", "\"fake-model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\"\"", "\"fake-model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                UUID.randomUUID(), ready, "\"" + tooLong + "\"", "\"fake-model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(UUID.randomUUID(), ready, "1", "\"fake-model\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isZero();
        assertThat(provider.calls()).isZero();
    }

    @Test
    void replayKeepsLegacyBodyWhenProviderTurnsOffOrApplicationIsSubmitted() throws Exception {
        UUID owner = linkedOwner("generation-legacy-replay");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        UUID requestId = UUID.randomUUID();

        MvcResult created = mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(requestId)))
                .andExpect(status().isAccepted())
                .andReturn();
        String jobId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        provider.unavailable();
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.legacyCreateBody(requestId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(jobId));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(requestId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(jobId));
        mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                requestId, ready, "\"other-provider\"", "\"fake-model\"")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));

        provider.reset();
        worker.runOnce();
        ReadyApplication submitted = readyApplication(owner, "제출 이력서", "제출 자소서");
        UUID submittedRequest = UUID.randomUUID();
        MvcResult submittedCreated = mvc.perform(post(base(submitted.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(submitted.createBody(submittedRequest)))
                .andExpect(status().isAccepted())
                .andReturn();
        String submittedJob = JsonPath.read(submittedCreated.getResponse().getContentAsString(), "$.id");
        jdbc.update("""
                update job_application
                   set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                       submitted_company_name='Example', submitted_posting_title='Backend'
                 where id=?
                """, submitted.applicationId());
        mvc.perform(post(base(submitted.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(submitted.legacyCreateBody(submittedRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(submittedJob));
        mvc.perform(post(base(submitted.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(namedCreateBody(
                                submittedRequest, submitted, "\"fake-provider\"", "\"other-model\"")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isEqualTo(2);
        assertThat(provider.calls()).isEqualTo(1);
    }

    @Test
    void ownerUnfinishedQuotaRejectsASecondApplication() throws Exception {
        UUID owner = linkedOwner("generation-quota");
        ReadyApplication first = readyApplication(owner, "이력서 본문", "자소서 본문");
        ReadyApplication second = readyApplication(owner, "다른 이력서", "다른 자소서");

        mvc.perform(post(base(first.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(first.createBody(UUID.randomUUID())))
                .andExpect(status().isAccepted());
        mvc.perform(post(base(second.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(second.createBody(UUID.randomUUID())))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("GENERATION_RATE_LIMITED"));
        assertThat(count("select count(*) from letter_generation_job where owner_id=?", owner)).isEqualTo(1);
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_generation_job where application_id=?",
                Integer.class,
                second.applicationId())).isZero();
    }

    @Test
    void fakeWorkerStoresCandidateWithoutCreatingALetter() throws Exception {
        UUID owner = linkedOwner("generation-worker");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        String jobId = createJob(owner, ready);

        worker.runOnce();

        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.completedAt").isNotEmpty())
                .andExpect(jsonPath("$.candidate.warnings[0]").value("SOURCE_COMPLETENESS_UNVERIFIED"))
                .andExpect(jsonPath("$.candidate.warnings[1]").value("FACTUALITY_UNVERIFIED"))
                .andExpect(jsonPath("$.candidate.answers[0].text").value("생성 답 1"))
                .andExpect(jsonPath("$.candidate.answers[0].usedSourceKinds[0]").value("COVER_LETTER"))
                .andExpect(jsonPath("$.candidate.answers[0].usedSourceKinds[1]").value("RESUME"))
                .andExpect(jsonPath("$.importedLetterId").value(nullValue()))
                .andExpect(jsonPath("$.engine").doesNotExist())
                .andExpect(jsonPath("$.pipelineVersion").doesNotExist())
                .andExpect(jsonPath("$.dispatchedAt").doesNotExist())
                .andExpect(jsonPath("$.finishedAt").doesNotExist());
        assertThat(provider.calls()).isEqualTo(1);
        assertThat(count("select count(*) from letter_version where owner_id=?", owner)).isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_generation_answer where job_id=?",
                Integer.class,
                UUID.fromString(jobId))).isEqualTo(1);
    }

    @Test
    void selectedSourceSnapshotsStayCanonicalAfterLaterTitleChanges() throws Exception {
        UUID owner = linkedOwner("generation-snapshot");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        UUID requestId = UUID.randomUUID();

        MvcResult created = mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(
                                requestId, 0, 0,
                                ready.coverVersionId(), ready.coverExtractionId(),
                                ready.resumeVersionId(), ready.resumeExtractionId(),
                                1, 1, true, true, true)))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.inputs[0].kind").value("COVER_LETTER"))
                .andExpect(jsonPath("$.inputs[1].kind").value("RESUME"))
                .andExpect(jsonPath("$.inputs[0].documentVersionId").value(ready.coverVersionId().toString()))
                .andExpect(jsonPath("$.inputs[1].documentVersionId").value(ready.resumeVersionId().toString()))
                .andExpect(jsonPath("$.inputs[0].extractionId").value(ready.coverExtractionId().toString()))
                .andExpect(jsonPath("$.inputs[1].extractionId").value(ready.resumeExtractionId().toString()))
                .andExpect(jsonPath("$.inputs[0].documentTitle").value("자기소개서"))
                .andExpect(jsonPath("$.inputs[1].documentTitle").value("이력서"))
                .andExpect(jsonPath("$.inputs[0].reviewRevision").value(1))
                .andExpect(jsonPath("$.posting.companyName").value("Example"))
                .andExpect(jsonPath("$.questions[0].prompt").value("문항"))
                .andReturn();
        String jobId = JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        jdbc.update("update document set title='바뀐 이력서' where id=?", ready.resumeDocumentId());
        jdbc.update("update job_application set company_name='바뀐회사' where id=?", ready.applicationId());
        jdbc.update("update question set prompt='바뀐 문항' where id=?", ready.questionId());

        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inputs[0].kind").value("COVER_LETTER"))
                .andExpect(jsonPath("$.inputs[1].kind").value("RESUME"))
                .andExpect(jsonPath("$.inputs[1].documentTitle").value("이력서"))
                .andExpect(jsonPath("$.inputs[1].documentVersionId").value(ready.resumeVersionId().toString()))
                .andExpect(jsonPath("$.posting.companyName").value("Example"))
                .andExpect(jsonPath("$.questions[0].prompt").value("문항"));
        assertThat(jdbc.queryForObject(
                "select document_title from letter_generation_input where job_id=? and kind='RESUME'",
                String.class,
                UUID.fromString(jobId))).isEqualTo("이력서");
    }

    @Test
    void importCreatesAiDraftThenReplaysAndRejectsStaleSubmittedAndForeign() throws Exception {
        UUID owner = linkedOwner("generation-import");
        UUID foreign = linkedOwner("generation-import-foreign");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        String jobId = succeed(owner, ready);
        UUID importKey = UUID.randomUUID();

        mvc.perform(post(base(ready.applicationId()) + "/" + jobId + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origin").value("AI"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.parentLetterId").value(nullValue()))
                .andExpect(jsonPath("$.answers[0].text").value("생성 답 1"))
                .andExpect(jsonPath("$.generationJobId").doesNotExist());
        String letterId = jdbc.queryForObject(
                "select id::text from letter_version where generation_job_id=? and parent_letter_id is null",
                String.class,
                UUID.fromString(jobId));

        mvc.perform(post(base(ready.applicationId()) + "/" + jobId + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + importKey + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));

        UUID replayApp = readyApplication(owner, "재생 이력서", "재생 자소서").applicationId();
        ReadyApplication replayReady = reload(owner, replayApp);
        String replayJob = succeed(owner, replayReady);
        UUID replayKey = UUID.randomUUID();
        MvcResult imported = mvc.perform(post(base(replayReady.applicationId()) + "/" + replayJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + replayKey + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String importedId = JsonPath.read(imported.getResponse().getContentAsString(), "$.id");
        mvc.perform(post(base(replayReady.applicationId()) + "/" + replayJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + replayKey + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(importedId))
                .andExpect(jsonPath("$.origin").value("AI"));

        jdbc.update("update job_application set revision=revision+1 where id=?", replayReady.applicationId());
        ReadyApplication staleReady = readyApplication(owner, "오래된 이력서", "오래된 자소서");
        String staleJob = succeed(owner, staleReady);
        jdbc.update("update job_application set revision=revision+1 where id=?", staleReady.applicationId());
        mvc.perform(post(base(staleReady.applicationId()) + "/" + staleJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GENERATION_STALE"));

        ReadyApplication submittedReady = readyApplication(owner, "제출 이력서", "제출 자소서");
        String submittedJob = succeed(owner, submittedReady);
        UUID submittedKey = UUID.randomUUID();
        MvcResult submittedImport = mvc.perform(post(base(submittedReady.applicationId()) + "/" + submittedJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + submittedKey + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String submittedLetter = JsonPath.read(submittedImport.getResponse().getContentAsString(), "$.id");
        jdbc.update("""
                update job_application
                   set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                       submitted_company_name='Example', submitted_posting_title='Backend'
                 where id=?
                """, submittedReady.applicationId());
        mvc.perform(post(base(submittedReady.applicationId()) + "/" + submittedJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + submittedKey + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(submittedLetter));
        ReadyApplication closedReady = readyApplication(owner, "마감 이력서", "마감 자소서");
        String closedJob = succeed(owner, closedReady);
        jdbc.update("""
                update job_application
                   set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                       submitted_company_name='Example', submitted_posting_title='Backend'
                 where id=?
                """, closedReady.applicationId());
        mvc.perform(post(base(closedReady.applicationId()) + "/" + closedJob + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PREPARATION_CLOSED"));
        mvc.perform(get(base(closedReady.applicationId()) + "/" + closedJob).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCEEDED"));

        mvc.perform(post(base(ready.applicationId()) + "/" + jobId + "/import")
                        .with(authentication(foreign)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(foreign)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        assertThat(letterId).isNotBlank();
        assertThat(jdbc.queryForObject(
                "select origin from letter_version where id=?",
                String.class,
                UUID.fromString(letterId))).isEqualTo("AI");
    }

    @Test
    void importDoesNotOverwriteAnExistingManualLetter() throws Exception {
        UUID owner = linkedOwner("generation-manual");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        MvcResult manual = mvc.perform(post("/api/applications/" + ready.applicationId() + "/letters")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\",\"preparationRevision\":0}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origin").value("MANUAL"))
                .andReturn();
        String manualId = JsonPath.read(manual.getResponse().getContentAsString(), "$.id");
        mvc.perform(put("/api/applications/" + ready.applicationId() + "/letters/" + manualId + "/answers")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"직접 작성"}]}
                                """.formatted(ready.questionId())))
                .andExpect(status().isOk());

        String jobId = succeed(owner, ready);
        mvc.perform(post(base(ready.applicationId()) + "/" + jobId + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origin").value("AI"))
                .andExpect(jsonPath("$.answers[0].text").value("생성 답 1"));

        mvc.perform(get("/api/applications/" + ready.applicationId() + "/letters/" + manualId)
                        .with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.origin").value("MANUAL"))
                .andExpect(jsonPath("$.answers[0].text").value("직접 작성"))
                .andExpect(jsonPath("$.revision").value(1));
        assertThat(count("select count(*) from letter_version where owner_id=?", owner)).isEqualTo(2);
        assertThat(jdbc.queryForObject(
                "select generation_job_id is null from letter_version where id=?",
                Boolean.class,
                UUID.fromString(manualId))).isTrue();
    }

    @Test
    void aiForkKeepsOriginAndGenerationJobLineage() throws Exception {
        UUID owner = linkedOwner("generation-fork");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        String jobId = succeed(owner, ready);
        MvcResult imported = mvc.perform(post(base(ready.applicationId()) + "/" + jobId + "/import")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String letterId = JsonPath.read(imported.getResponse().getContentAsString(), "$.id");

        mvc.perform(post("/api/applications/" + ready.applicationId() + "/letters/" + letterId + "/confirmation")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"생성 답 1"}],
                                 "reviewed":true,"siteLimitsReviewed":true}
                                """.formatted(ready.questionId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));

        MvcResult forked = mvc.perform(post("/api/applications/" + ready.applicationId() + "/letters/" + letterId + "/fork")
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origin").value("AI"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.parentLetterId").value(letterId))
                .andExpect(jsonPath("$.generationJobId").doesNotExist())
                .andReturn();
        String forkId = JsonPath.read(forked.getResponse().getContentAsString(), "$.id");
        assertThat(jdbc.queryForObject(
                "select generation_job_id from letter_version where id=?",
                UUID.class,
                UUID.fromString(letterId))).isEqualTo(UUID.fromString(jobId));
        assertThat(jdbc.queryForObject(
                "select generation_job_id from letter_version where id=?",
                UUID.class,
                UUID.fromString(forkId))).isEqualTo(UUID.fromString(jobId));
        assertThat(jdbc.queryForObject(
                "select origin from letter_version where id=?",
                String.class,
                UUID.fromString(forkId))).isEqualTo("AI");
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_version where generation_job_id=? and parent_letter_id is null",
                Integer.class,
                UUID.fromString(jobId))).isEqualTo(1);
    }

    @Test
    void expiredDispatchedJobBecomesUnknownWithoutAutomaticRetry() throws Exception {
        UUID owner = linkedOwner("generation-unknown");
        ReadyApplication ready = readyApplication(owner, "이력서 본문", "자소서 본문");
        String jobId = createJob(owner, ready);
        jdbc.update("""
                update letter_generation_job
                   set status='DISPATCHED',
                       claim_token=?,
                       claim_generation=1,
                       attempt_count=1,
                       lease_until=current_timestamp - interval '1 second',
                       started_at=current_timestamp - interval '2 minutes',
                       dispatched_at=current_timestamp - interval '2 minutes'
                 where id=?
                """, UUID.randomUUID(), UUID.fromString(jobId));

        worker.runOnce();
        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OUTCOME_UNKNOWN"))
                .andExpect(jsonPath("$.candidate").value(nullValue()))
                .andExpect(jsonPath("$.failureCode").value(nullValue()));
        worker.runOnce();
        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OUTCOME_UNKNOWN"));
        assertThat(provider.calls()).isZero();
        assertThat(count("select count(*) from letter_version where owner_id=?", owner)).isZero();
        assertThat(jdbc.queryForObject(
                "select attempt_count from letter_generation_job where id=?",
                Integer.class,
                UUID.fromString(jobId))).isEqualTo(1);
    }

    @Test
    void publicationRejectsWrongTokenGenerationAndExpiredLease() throws Exception {
        UUID owner = linkedOwner("generation-fence");
        ReadyApplication ready = readyApplication(owner, "resume text", "cover text");
        String jobId = createJob(owner, ready);
        var now = java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC);
        var claim = generationStore.claimNext(now).orElseThrow();
        assertThat(claim.id()).isEqualTo(UUID.fromString(jobId));
        assertThat(generationStore.markDispatched(claim, now))
                .isEqualTo(com.applytrack.lettergeneration.application.LetterGenerationStore.DispatchMark.DISPATCHED);
        var wrongToken = new com.applytrack.lettergeneration.application.ClaimedGenerationJob(
                claim.id(), claim.applicationId(), claim.ownerId(), UUID.randomUUID(), claim.claimGeneration());
        var wrongGeneration = new com.applytrack.lettergeneration.application.ClaimedGenerationJob(
                claim.id(), claim.applicationId(), claim.ownerId(), claim.claimToken(), claim.claimGeneration() + 1);
        for (var stale : List.of(wrongToken, wrongGeneration)) {
            assertThat(generationStore.completeSuccess(stale, List.of(), List.of(), now)).isFalse();
            assertThat(generationStore.completeUnknown(stale, now)).isFalse();
        }
        jdbc.update("update letter_generation_job set lease_until=? where id=?", now.minusSeconds(1), claim.id());
        assertThat(generationStore.completeSuccess(claim, List.of(), List.of(), now)).isFalse();
        assertThat(generationStore.completeUnknown(claim, now)).isFalse();
        assertThat(jdbc.queryForObject("select status from letter_generation_job where id=?", String.class, claim.id()))
                .isEqualTo("DISPATCHED");
        assertThat(generationStore.claimNext(now)).isEmpty();
        assertThat(jdbc.queryForObject("select status from letter_generation_job where id=?", String.class, claim.id()))
                .isEqualTo("OUTCOME_UNKNOWN");
        assertThat(provider.calls()).isZero();
        assertThat(count("select count(*) from letter_version where owner_id=?", owner)).isZero();
    }

    @Test
    void expiredUnsentClaimsRecoverOnlyThreeTimesAndFenceEarlierClaims() throws Exception {
        UUID owner = linkedOwner("generation-recovery");
        ReadyApplication ready = readyApplication(owner, "resume text", "cover text");
        String jobId = createJob(owner, ready);
        var now = java.time.OffsetDateTime.now(java.time.ZoneOffset.UTC);
        var first = generationStore.claimNext(now).orElseThrow();
        var current = first;
        for (int attempt = 2; attempt <= 3; attempt++) {
            jdbc.update("update letter_generation_job set lease_until=? where id=?", now.minusSeconds(1), current.id());
            current = generationStore.claimNext(now).orElseThrow();
            assertThat(current.id()).isEqualTo(first.id());
            assertThat(current.claimGeneration()).isGreaterThan(first.claimGeneration());
            assertThat(current.claimToken()).isNotEqualTo(first.claimToken());
        }
        assertThat(generationStore.completeFailure(first, "PROVIDER_ERROR", now)).isFalse();
        jdbc.update("update letter_generation_job set lease_until=? where id=?", now.minusSeconds(1), current.id());
        assertThat(generationStore.claimNext(now)).isEmpty();
        assertThat(jdbc.queryForObject("select status from letter_generation_job where id=?", String.class, UUID.fromString(jobId)))
                .isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("select failure_code from letter_generation_job where id=?", String.class, first.id()))
                .isEqualTo("WORKER_INTERRUPTED");
        assertThat(jdbc.queryForObject("select attempt_count from letter_generation_job where id=?", Integer.class, first.id()))
                .isEqualTo(3);
        assertThat(provider.calls()).isZero();
    }

    private String succeed(UUID owner, ReadyApplication ready) throws Exception {
        String jobId = createJob(owner, ready);
        worker.runOnce();
        mvc.perform(get(base(ready.applicationId()) + "/" + jobId).with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCEEDED"));
        return jobId;
    }

    private String createJob(UUID owner, ReadyApplication ready) throws Exception {
        MvcResult created = mvc.perform(post(base(ready.applicationId()))
                        .with(authentication(owner)).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(ready.createBody(UUID.randomUUID())))
                .andExpect(status().isAccepted())
                .andReturn();
        return JsonPath.read(created.getResponse().getContentAsString(), "$.id");
    }

    private ReadyApplication readyApplication(UUID owner, String resumeText, String coverText) {
        UUID application = application(owner, "PREPARING");
        UUID question = question(owner, application);
        Source resume = source(owner, "RESUME", "이력서", "resume.pdf", resumeText);
        Source cover = source(owner, "COVER_LETTER", "자기소개서", "cover.pdf", coverText);
        select(owner, application, "RESUME", resume.documentId(), resume.versionId());
        select(owner, application, "COVER_LETTER", cover.documentId(), cover.versionId());
        return new ReadyApplication(
                application, question,
                resume.documentId(), resume.versionId(), resume.extractionId(),
                cover.documentId(), cover.versionId(), cover.extractionId());
    }

    private ReadyApplication reload(UUID owner, UUID application) {
        UUID question = jdbc.queryForObject(
                "select id from question where application_id=? and owner_id=?",
                UUID.class, application, owner);
        UUID resumeDocument = jdbc.queryForObject(
                "select document_id from preparation_source where application_id=? and kind='RESUME'",
                UUID.class, application);
        UUID resumeVersion = jdbc.queryForObject(
                "select document_version_id from preparation_source where application_id=? and kind='RESUME'",
                UUID.class, application);
        UUID resumeExtraction = jdbc.queryForObject(
                "select id from content_extraction where owner_id=? and document_version_id=?",
                UUID.class, owner, resumeVersion);
        UUID coverDocument = jdbc.queryForObject(
                "select document_id from preparation_source where application_id=? and kind='COVER_LETTER'",
                UUID.class, application);
        UUID coverVersion = jdbc.queryForObject(
                "select document_version_id from preparation_source where application_id=? and kind='COVER_LETTER'",
                UUID.class, application);
        UUID coverExtraction = jdbc.queryForObject(
                "select id from content_extraction where owner_id=? and document_version_id=?",
                UUID.class, owner, coverVersion);
        return new ReadyApplication(
                application, question,
                resumeDocument, resumeVersion, resumeExtraction,
                coverDocument, coverVersion, coverExtraction);
    }

    private Source source(UUID owner, String kind, String title, String fileName, String text) {
        UUID document = UUID.randomUUID();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, creation_fingerprint)
                values (?, ?, ?, ?, ?, ?)
                """, document, owner, UUID.randomUUID(), kind, title, SHA256);
        UUID version = version(owner, document, kind, fileName);
        UUID extraction = extraction(owner, version, text);
        return new Source(document, version, extraction);
    }

    private UUID version(UUID owner, UUID document, String kind, String fileName) {
        UUID file = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, file, owner, UUID.randomUUID(), fileName, "generation-" + file,
                AcceptedDocumentMedia.PDF, SHA256);
        UUID version = UUID.randomUUID();
        Integer next = jdbc.queryForObject(
                "select coalesce(max(version_no), 0) + 1 from document_version where document_id=?",
                Integer.class, document);
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, ?, ?)
                """, version, document, owner, file, next, UUID.randomUUID());
        return version;
    }

    private UUID extraction(UUID owner, UUID version, String text) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into content_extraction(
                    id, owner_id, kind, document_id, document_version_id, file_asset_id, version_no,
                    original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    status, engine, pipeline_version, extracted_text, char_count, completeness,
                    reviewed, revision, reviewed_at, finished_at)
                select ?, ?, 'DOCUMENT_TEXT', v.document_id, v.id, v.file_asset_id, v.version_no,
                       f.original_name, f.media_type, f.size_bytes, f.created_at, ?, ?,
                       'SUCCEEDED', 'pdfbox-3.0.8', 'doc-text-v1', ?, ?, 'UNVERIFIED',
                       true, 1, current_timestamp, current_timestamp
                  from document_version v
                  join file_asset f on f.id = v.file_asset_id
                 where v.id = ?
                """,
                id, owner, UUID.randomUUID(), SHA256, text, text.length(), version);
        return id;
    }

    private void select(UUID owner, UUID application, String kind, UUID document, UUID version) {
        jdbc.update("""
                insert into preparation_source(application_id, owner_id, kind, document_id, document_version_id)
                values (?, ?, ?, ?, ?)
                """, application, owner, kind, document, version);
    }

    private RequestPostProcessor authentication(UUID owner) {
        String subject = subjects.get(owner);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(owner, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID linkedOwner(String prefix) {
        String subject = prefix + "-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        subjects.put(id, subject);
        return id;
    }

    private UUID application(UUID owner, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        if ("SUBMITTED".equals(status)) {
            jdbc.update("""
                    update job_application
                       set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                           submitted_company_name='Example', submitted_posting_title='Backend'
                     where id=?
                    """, id);
        }
        return id;
    }

    private UUID question(UUID owner, UUID application) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into question(
                    id, application_id, owner_id, position, prompt, limit_value, limit_unit, space_policy, confirmed)
                values (?, ?, ?, 1, '문항', null, 'UNKNOWN', 'UNKNOWN', true)
                """, id, application, owner);
        return id;
    }

    private int count(String sql, UUID owner) {
        Integer value = jdbc.queryForObject(sql, Integer.class, owner);
        return value == null ? 0 : value;
    }

    private static String base(UUID applicationId) {
        return "/api/applications/" + applicationId + "/letter-generations";
    }

    private static String capability(UUID applicationId) {
        return base(applicationId) + "/capability";
    }

    private static String createBody(
            UUID requestId,
            long applicationRevision,
            long preparationRevision,
            UUID firstVersion,
            UUID firstExtraction,
            UUID secondVersion,
            UUID secondExtraction,
            long firstReview,
            long secondReview,
            boolean incomplete,
            boolean transmission
    ) {
        return createBody(
                requestId, applicationRevision, preparationRevision,
                firstVersion, firstExtraction, secondVersion, secondExtraction,
                firstReview, secondReview, incomplete, transmission, false);
    }

    private static String createBody(
            UUID requestId,
            long applicationRevision,
            long preparationRevision,
            UUID firstVersion,
            UUID firstExtraction,
            UUID secondVersion,
            UUID secondExtraction,
            long firstReview,
            long secondReview,
            boolean incomplete,
            boolean transmission,
            boolean coverFirst
    ) {
        String firstKind = coverFirst ? "COVER_LETTER" : "RESUME";
        String secondKind = coverFirst ? "RESUME" : "COVER_LETTER";
        return """
                {"requestId":"%s","applicationRevision":%d,"preparationRevision":%d,
                 "inputs":[
                   {"kind":"%s","documentVersionId":"%s","extractionId":"%s","reviewRevision":%d},
                   {"kind":"%s","documentVersionId":"%s","extractionId":"%s","reviewRevision":%d}
                 ],
                 "incompleteSourceAcknowledged":%s,"externalTransmissionConfirmed":%s,
                 "policyVersion":"letter-generation-v1","retryOf":null,"possibleDuplicateCostAcknowledged":false,
                 "expectedProviderName":"fake-provider","expectedModelName":"fake-model"}
                """.formatted(
                requestId, applicationRevision, preparationRevision,
                firstKind, firstVersion, firstExtraction, firstReview,
                secondKind, secondVersion, secondExtraction, secondReview,
                incomplete, transmission);
    }

    private static String legacyCreateBody(
            UUID requestId,
            long applicationRevision,
            long preparationRevision,
            UUID firstVersion,
            UUID firstExtraction,
            UUID secondVersion,
            UUID secondExtraction
    ) {
        return """
                {"requestId":"%s","applicationRevision":%d,"preparationRevision":%d,
                 "inputs":[
                   {"kind":"RESUME","documentVersionId":"%s","extractionId":"%s","reviewRevision":1},
                   {"kind":"COVER_LETTER","documentVersionId":"%s","extractionId":"%s","reviewRevision":1}
                 ],
                 "incompleteSourceAcknowledged":true,"externalTransmissionConfirmed":true,
                 "policyVersion":"letter-generation-v1","retryOf":null,"possibleDuplicateCostAcknowledged":false}
                """.formatted(
                requestId, applicationRevision, preparationRevision,
                firstVersion, firstExtraction, secondVersion, secondExtraction);
    }

    private static String namedCreateBody(
            UUID requestId,
            ReadyApplication ready,
            String expectedProviderNameJson,
            String expectedModelNameJson
    ) {
        return """
                {"requestId":"%s","applicationRevision":0,"preparationRevision":0,
                 "inputs":[
                   {"kind":"RESUME","documentVersionId":"%s","extractionId":"%s","reviewRevision":1},
                   {"kind":"COVER_LETTER","documentVersionId":"%s","extractionId":"%s","reviewRevision":1}
                 ],
                 "incompleteSourceAcknowledged":true,"externalTransmissionConfirmed":true,
                 "policyVersion":"letter-generation-v1","retryOf":null,"possibleDuplicateCostAcknowledged":false,
                 "expectedProviderName":%s,"expectedModelName":%s}
                """.formatted(
                requestId,
                ready.resumeVersionId(), ready.resumeExtractionId(),
                ready.coverVersionId(), ready.coverExtractionId(),
                expectedProviderNameJson, expectedModelNameJson);
    }

    private record Source(UUID documentId, UUID versionId, UUID extractionId) {
    }

    private record ReadyApplication(
            UUID applicationId,
            UUID questionId,
            UUID resumeDocumentId,
            UUID resumeVersionId,
            UUID resumeExtractionId,
            UUID coverDocumentId,
            UUID coverVersionId,
            UUID coverExtractionId
    ) {
        String createBody(UUID requestId) {
            return createBody(requestId, 0, 0);
        }

        String createBody(UUID requestId, boolean incomplete, boolean transmission) {
            return LetterGenerationHttpTests.createBody(
                    requestId, 0, 0,
                    resumeVersionId, resumeExtractionId, coverVersionId, coverExtractionId,
                    1, 1, incomplete, transmission);
        }

        String legacyCreateBody(UUID requestId) {
            return LetterGenerationHttpTests.legacyCreateBody(
                    requestId, 0, 0,
                    resumeVersionId, resumeExtractionId, coverVersionId, coverExtractionId);
        }

        String createBody(UUID requestId, long applicationRevision, long preparationRevision) {
            return createBody(requestId, applicationRevision, preparationRevision, 1, 1);
        }

        String createBody(
                UUID requestId,
                long applicationRevision,
                long preparationRevision,
                long resumeReview,
                long coverReview
        ) {
            return LetterGenerationHttpTests.createBody(
                    requestId, applicationRevision, preparationRevision,
                    resumeVersionId, resumeExtractionId, coverVersionId, coverExtractionId,
                    resumeReview, coverReview, true, true);
        }
    }
}
