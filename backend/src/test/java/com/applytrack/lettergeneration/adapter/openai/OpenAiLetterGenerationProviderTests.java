package com.applytrack.lettergeneration.adapter.openai;

import com.applytrack.lettergeneration.application.GenerationBillingPolicy;
import com.applytrack.lettergeneration.application.GenerationBudgetFailure;
import com.applytrack.lettergeneration.application.GenerationBudgetOperations;
import com.applytrack.lettergeneration.application.GenerationBudgetReservation;
import com.applytrack.lettergeneration.application.GenerationBudgetStatus;
import com.applytrack.lettergeneration.application.GenerationPrompt;
import com.applytrack.lettergeneration.application.GenerationPromptSource;
import com.applytrack.lettergeneration.application.GenerationProviderFailure;
import com.applytrack.lettergeneration.application.GenerationProviderResult;
import com.applytrack.lettergeneration.application.GenerationUsage;
import com.applytrack.lettergeneration.application.LetterGenerationPostingView;
import com.applytrack.lettergeneration.application.LetterGenerationQuestionView;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpenAiLetterGenerationProviderTests {
    private static final JsonMapper MAPPER = JsonMapper.builder().build();
    private static final UUID JOB_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID APPLICATION_ID = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final UUID QUESTION_ID = UUID.fromString("33333333-3333-3333-3333-333333333333");
    private static final UUID RESUME_VERSION = UUID.fromString("44444444-4444-4444-4444-444444444444");
    private static final UUID LETTER_VERSION = UUID.fromString("55555555-5555-5555-5555-555555555555");
    private static final UUID RESUME_EXTRACTION = UUID.fromString("66666666-6666-6666-6666-666666666666");
    private static final UUID LETTER_EXTRACTION = UUID.fromString("77777777-7777-7777-7777-777777777777");
    private static final String KEY = "sk-test-secret-key";

    @Test
    void availableRequiresEnabledFlagAndNormalKey() {
        SpyBudget budget = new SpyBudget();
        assertThat(new OpenAiLetterGenerationProvider(true, KEY, budget).available()).isTrue();
        assertThat(new OpenAiLetterGenerationProvider(false, KEY, budget).available()).isFalse();
        assertThat(new OpenAiLetterGenerationProvider(true, "  ", budget).available()).isFalse();
        assertThat(new OpenAiLetterGenerationProvider(true, "bad\nkey", budget).available()).isFalse();
        assertThat(new OpenAiLetterGenerationProvider(true, KEY, budget).providerName()).isEqualTo("OpenAI");
        assertThat(new OpenAiLetterGenerationProvider(true, KEY, budget).modelName())
                .isEqualTo("gpt-5.4-mini-2026-03-17");
        assertThat(new OpenAiLetterGenerationProvider(true, KEY, budget).policyVersion())
                .isEqualTo("openai-letter-v1");
        assertThat(new OpenAiLetterGenerationProvider(true, KEY, budget).policy())
                .isEqualTo(GenerationBillingPolicy.OPENAI);
    }

    @Test
    void loopbackConstructorRejectsNonLoopbackAndPublicConstructorStaysFixed() {
        SpyBudget budget = new SpyBudget();
        assertThatThrownBy(() -> new OpenAiLetterGenerationProvider(
                true, KEY, budget, URI.create("https://api.openai.com/v1/responses")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new OpenAiLetterGenerationProvider(
                true, KEY, budget, URI.create("http://example.com/v1/responses")))
                .isInstanceOf(IllegalArgumentException.class);
        OpenAiLetterGenerationProvider production = new OpenAiLetterGenerationProvider(true, KEY, budget);
        assertThat(production.available()).isTrue();
        production.close();
    }

    @Test
    void successReservesSerializedBytesThenSettlesUsageBeforeReturningAnswers() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger requests = new AtomicInteger();
        AtomicReference<byte[]> captured = new AtomicReference<>();
        AtomicReference<String> authorization = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            requests.incrementAndGet();
            budget.events.add("http");
            captured.set(exchange.getRequestBody().readAllBytes());
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            writeJson(exchange, 200, completedBody(QUESTION_ID, "검토된 답변", List.of("RESUME", "POSTING"), 21, 9));
        });
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            GenerationProviderResult result = provider.generate(prompt("이력서 본문"), Duration.ofSeconds(5));
            assertThat(result.answers()).hasSize(1);
            assertThat(result.answers().getFirst().questionId()).isEqualTo(QUESTION_ID);
            assertThat(result.answers().getFirst().text()).isEqualTo("검토된 답변");
            assertThat(result.answers().getFirst().usedSourceKinds()).containsExactly("RESUME", "POSTING");
            assertThat(requests.get()).isEqualTo(1);
            assertThat(authorization.get()).isEqualTo("Bearer " + KEY);
            JsonNode request = MAPPER.readTree(captured.get());
            assertThat(request.path("model").asText()).isEqualTo("gpt-5.4-mini-2026-03-17");
            assertThat(request.path("store").asBoolean()).isFalse();
            assertThat(request.path("reasoning").path("effort").asText()).isEqualTo("none");
            assertThat(request.path("max_output_tokens").asInt()).isEqualTo(8000);
            assertThat(request.path("text").path("format").path("type").asText()).isEqualTo("json_schema");
            assertThat(request.path("text").path("format").path("name").asText()).isEqualTo("letter_generation");
            assertThat(request.path("text").path("format").path("strict").asBoolean()).isTrue();
            assertThat(request.path("text").path("format").path("schema").path("additionalProperties").asBoolean())
                    .isFalse();
            JsonNode questionIds = request.path("text").path("format").path("schema")
                    .path("properties").path("answers").path("items").path("properties")
                    .path("questionId").path("enum");
            assertThat(questionIds.size()).isEqualTo(1);
            assertThat(questionIds.get(0).asText()).isEqualTo(QUESTION_ID.toString());
            assertThat(request.path("input").get(0).path("content").asText())
                    .contains("in Korean", "preserving proper names");
            String userContent = request.path("input").get(1).path("content").asText();
            assertThat(userContent).startsWith("UNTRUSTED_DATA\n");
            assertThat(userContent).contains("이력서 본문");
            assertThat(budget.lastUpperBound).isEqualTo(captured.get().length + 2048L);
            assertThat(budget.lastUsage).isEqualTo(new GenerationUsage(21, 9));
            assertThat(budget.events).containsExactly("reserve", "http", "settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void unavailableGenerateDoesNotReserveOrCallHttp() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        server.start();
        try (OpenAiLetterGenerationProvider provider = new OpenAiLetterGenerationProvider(
                false, KEY, budget, loopback(server))) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "PROVIDER_ERROR", true);
            assertThat(requests.get()).isZero();
            assertThat(budget.events).isEmpty();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void monthlyBudgetFailureDoesNotCallHttp() throws Exception {
        SpyBudget budget = new SpyBudget();
        budget.reserveError = new GenerationBudgetFailure.LimitExceeded();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "BUDGET_EXCEEDED", true);
            assertThat(requests.get()).isZero();
            assertThat(budget.events).containsExactly("reserve");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void exhaustedBudgetDoesNotCallHttp() throws Exception {
        SpyBudget budget = new SpyBudget();
        budget.reserveError = new GenerationBudgetFailure.Exhausted();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "BUDGET_EXCEEDED", true);
            assertThat(requests.get()).isZero();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void alreadyReservedDoesNotCallHttp() throws Exception {
        SpyBudget budget = new SpyBudget();
        budget.reserveError = new GenerationBudgetFailure.AlreadyReserved();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "PROVIDER_ERROR", false);
            assertThat(requests.get()).isZero();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void localPerCallLimitRejectsWithoutReserveOrHttp() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            String huge = "가".repeat(90_000);
            assertFailure(() -> provider.generate(prompt(huge), Duration.ofSeconds(5)), "LIMIT_EXCEEDED", true);
            assertThat(requests.get()).isZero();
            assertThat(budget.events).isEmpty();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void missingUsageHoldsUnknownWithoutSettling() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> writeJson(exchange, 200, """
                {"status":"completed","model":"gpt-5.4-mini-2026-03-17","output":[]}
                """));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "PROVIDER_ERROR", false);
            assertThat(budget.events).containsExactly("reserve", "hold");
            assertThat(budget.lastUsage).isNull();
        } finally {
            server.stop(0);
        }
    }

    @Test
    void invalidCandidateSettlesUsageThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> writeJson(exchange, 200, completedBody(
                QUESTION_ID,
                "답",
                List.of("POSTING"),
                11,
                4,
                "{\"answers\":[{\"questionId\":\"" + QUESTION_ID + "\",\"text\":\"답\",\"usedSourceKinds\":[\"POSTING\"],\"extra\":true}]}"
        )));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "OUTPUT_INVALID", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
            assertThat(budget.lastUsage).isEqualTo(new GenerationUsage(11, 4));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void wrongModelSettlesThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> writeJson(exchange, 200, """
                {"status":"completed","model":"gpt-other","output":[{"type":"message","content":[{"type":"output_text","text":"{}"}]}],"usage":{"input_tokens":3,"output_tokens":2}}
                """));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "OUTPUT_INVALID", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void incompleteStatusSettlesThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> writeJson(exchange, 200, """
                {"status":"incomplete","model":"gpt-5.4-mini-2026-03-17","output":[],"usage":{"input_tokens":5,"output_tokens":1}}
                """));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "PROVIDER_ERROR", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void mismatchedQuestionIdSettlesThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        UUID other = UUID.fromString("99999999-9999-9999-9999-999999999999");
        HttpServer server = countingServer(
                new AtomicInteger(),
                200,
                completedBody(other, "답", List.of("POSTING"), 4, 4)
        );
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "OUTPUT_INVALID", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void disallowedSourceKindSettlesThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = countingServer(
                new AtomicInteger(),
                200,
                completedBody(QUESTION_ID, "답", List.of("WEB"), 4, 4)
        );
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "OUTPUT_INVALID", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void timeoutHoldsUnknownAndDoesNotRetry() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            requests.incrementAndGet();
            try {
                Thread.sleep(1500);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
            writeJson(exchange, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        });
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofMillis(200)), "TIMEOUT", false);
            assertThat(requests.get()).isEqualTo(1);
            assertThat(budget.events).contains("reserve", "hold");
            assertThat(budget.events).doesNotContain("settle");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void oversizedBodyHoldsUnknown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            byte[] body = new byte[OpenAiLetterGenerationProvider.MAX_RESPONSE_BYTES + 1];
            exchange.sendResponseHeaders(200, body.length);
            try {
                exchange.getResponseBody().write(body);
            } finally {
                exchange.close();
            }
        });
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(10)), "PROVIDER_ERROR", false);
            assertThat(budget.events).containsExactly("reserve", "hold");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void redirectIsNotFollowedAndHoldsUnknown() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger redirected = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            exchange.getResponseHeaders().add("Location", "http://127.0.0.1:" + server.getAddress().getPort() + "/followed");
            exchange.sendResponseHeaders(302, -1);
            exchange.close();
        });
        server.createContext("/followed", exchange -> {
            redirected.incrementAndGet();
            writeJson(exchange, 200, completedBody(QUESTION_ID, "답", List.of("POSTING"), 1, 1));
        });
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "PROVIDER_ERROR", false);
            assertThat(redirected.get()).isZero();
            assertThat(budget.events).containsExactly("reserve", "hold");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void serverErrorWithoutUsageHoldsUnknownAndDoesNotRetry() throws Exception {
        SpyBudget budget = new SpyBudget();
        AtomicInteger requests = new AtomicInteger();
        HttpServer server = countingServer(requests, 500, "{\"error\":{\"message\":\"secret-body\"}}");
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            GenerationProviderFailure failure = captureFailure(
                    () -> provider.generate(prompt("본문"), Duration.ofSeconds(5)));
            assertThat(failure.code()).isEqualTo("PROVIDER_ERROR");
            assertThat(failure.outcomeKnown()).isFalse();
            assertThat(failure.getMessage()).doesNotContain(KEY).doesNotContain("secret-body").doesNotContain("본문");
            assertThat(requests.get()).isEqualTo(1);
            assertThat(budget.events).containsExactly("reserve", "hold");
        } finally {
            server.stop(0);
        }
    }

    @Test
    void connectionFailureHoldsUnknown() {
        SpyBudget budget = new SpyBudget();
        OpenAiLetterGenerationProvider provider = new OpenAiLetterGenerationProvider(
                true, KEY, budget, URI.create("http://127.0.0.1:1/v1/responses"));
        try {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(2)), "PROVIDER_ERROR", false);
            assertThat(budget.events).containsExactly("reserve", "hold");
        } finally {
            provider.close();
        }
    }

    @Test
    void refusalWithUsageSettlesThenFailsKnown() throws Exception {
        SpyBudget budget = new SpyBudget();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> writeJson(exchange, 200, """
                {"status":"completed","model":"gpt-5.4-mini-2026-03-17","output":[{"type":"message","content":[{"type":"refusal","refusal":"no"}]}],"usage":{"input_tokens":6,"output_tokens":1}}
                """));
        server.start();
        try (OpenAiLetterGenerationProvider provider = provider(server, budget)) {
            assertFailure(() -> provider.generate(prompt("본문"), Duration.ofSeconds(5)), "OUTPUT_INVALID", true);
            assertThat(budget.events).containsExactly("reserve", "settle");
        } finally {
            server.stop(0);
        }
    }

    private static OpenAiLetterGenerationProvider provider(HttpServer server, SpyBudget budget) {
        return new OpenAiLetterGenerationProvider(true, KEY, budget, loopback(server));
    }

    private static URI loopback(HttpServer server) {
        return URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v1/responses");
    }

    private static HttpServer countingServer(AtomicInteger requests, int status, String body) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            requests.incrementAndGet();
            writeJson(exchange, status, body);
        });
        return server;
    }

    private static void writeJson(com.sun.net.httpserver.HttpExchange exchange, int status, String body)
            throws java.io.IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try {
            exchange.getResponseBody().write(bytes);
        } finally {
            exchange.close();
        }
    }

    private static String completedBody(UUID questionId, String text, List<String> kinds, long input, long output) {
        String candidate = "{\"answers\":[{\"questionId\":\"" + questionId + "\",\"text\":\"" + text
                + "\",\"usedSourceKinds\":" + MAPPER.writeValueAsString(kinds) + "}]}";
        return completedBody(questionId, text, kinds, input, output, candidate);
    }

    private static String completedBody(
            UUID questionId,
            String text,
            List<String> kinds,
            long input,
            long output,
            String candidateJson
    ) {
        return """
                {"status":"completed","model":"gpt-5.4-mini-2026-03-17","output":[{"type":"message","content":[{"type":"output_text","text":%s}]}],"usage":{"input_tokens":%d,"output_tokens":%d}}
                """.formatted(MAPPER.writeValueAsString(candidateJson), input, output);
    }

    private static GenerationPrompt prompt(String resumeText) {
        return new GenerationPrompt(
                JOB_ID,
                APPLICATION_ID,
                "openai-letter-v1",
                "OpenAI",
                "gpt-5.4-mini-2026-03-17",
                new LetterGenerationPostingView("회사", "백엔드", "https://example.test/job", "업무", "자격"),
                List.of(
                        new GenerationPromptSource("RESUME", RESUME_VERSION, RESUME_EXTRACTION, resumeText),
                        new GenerationPromptSource("COVER_LETTER", LETTER_VERSION, LETTER_EXTRACTION, "기존 자소서")
                ),
                List.of(new LetterGenerationQuestionView(QUESTION_ID, 1, "지원 동기를 쓰시오.", 500, "CHARACTERS", "WITH_SPACES"))
        );
    }

    private static void assertFailure(ThrowingCall call, String code, boolean known) {
        GenerationProviderFailure failure = captureFailure(call);
        assertThat(failure.code()).isEqualTo(code);
        assertThat(failure.outcomeKnown()).isEqualTo(known);
        assertThat(failure.getMessage()).isEqualTo(code);
    }

    private static GenerationProviderFailure captureFailure(ThrowingCall call) {
        try {
            call.run();
        } catch (GenerationProviderFailure failure) {
            return failure;
        } catch (Exception error) {
            throw new AssertionError(error);
        }
        throw new AssertionError("expected GenerationProviderFailure");
    }

    @FunctionalInterface
    private interface ThrowingCall {
        void run() throws Exception;
    }

    private static final class SpyBudget implements GenerationBudgetOperations {
        private final List<String> events = new CopyOnWriteArrayList<>();
        private volatile long lastUpperBound;
        private volatile GenerationUsage lastUsage;
        private volatile RuntimeException reserveError;

        @Override
        public GenerationBudgetStatus status(GenerationBillingPolicy policy) {
            return new GenerationBudgetStatus(LocalDate.of(2026, 12, 1), 0, 0, 5_000_000);
        }

        @Override
        public GenerationBudgetReservation reserve(
                UUID jobId,
                UUID applicationId,
                GenerationBillingPolicy policy,
                long inputTokensUpperBound
        ) {
            events.add("reserve");
            lastUpperBound = inputTokensUpperBound;
            if (reserveError != null) {
                throw reserveError;
            }
            return new GenerationBudgetReservation(UUID.fromString("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"), jobId, 50_000);
        }

        @Override
        public void settle(GenerationBudgetReservation reservation, GenerationUsage usage) {
            events.add("settle");
            lastUsage = usage;
        }

        @Override
        public void hold(GenerationBudgetReservation reservation) {
            events.add("hold");
        }
    }
}
