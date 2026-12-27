package com.applytrack.lettergeneration.adapter.gemini;
import com.applytrack.lettergeneration.application.*;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.*;
import static org.assertj.core.api.Assertions.*;
class GeminiLetterGenerationProviderTests {
 static final UUID Q = UUID.randomUUID();
 static GenerationPrompt prompt(String reviewed) {
  return new GenerationPrompt(UUID.randomUUID(), UUID.randomUUID(), "gemini-free-v1", "Google Gemini", "gemini-3.5-flash-lite",
   new LetterGenerationPostingView("RAW_COMPANY", "RAW_TITLE", "RAW_URL", "RAW_POSTING", "RAW_QUALIFICATIONS"),
   List.of(new GenerationPromptSource("RESUME",UUID.randomUUID(),UUID.randomUUID(),"RAW_SECRET_SOURCE")),
   List.of(new LetterGenerationQuestionView(Q,1,"RAW_SECRET_QUESTION",500,"CHARACTERS","WITH_SPACES")), reviewed);
 }
 @Test void availabilityRequiresAllThreeSettings() {
  try(var p = new GeminiLetterGenerationProvider(true,"synthetic-key",false)) { assertThat(p.available()).isFalse(); assertThat(p.policy()).isNull(); }
  try(var p = new GeminiLetterGenerationProvider(false,"synthetic-key",true)) { assertThat(p.available()).isFalse(); }
  try(var p = new GeminiLetterGenerationProvider(true,"bad\nkey",true)) { assertThat(p.available()).isFalse(); }
 }
 @Test void sendsOnlyReviewedTextAndMetadataAndNeverRetriesQuota() throws Exception {
  AtomicInteger calls = new AtomicInteger(); AtomicReference<String> body = new AtomicReference<>(); AtomicReference<String> key = new AtomicReference<>();
  HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/", e -> { calls.incrementAndGet(); body.set(new String(e.getRequestBody().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8)); key.set(e.getRequestHeaders().getFirst("x-goog-api-key")); e.sendResponseHeaders(429,-1); e.close(); }); server.start();
  try(var p = new GeminiLetterGenerationProvider(true,"synthetic-key",true,URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"))) {
   assertThatThrownBy(() -> p.generate(prompt(null),Duration.ofSeconds(2))).isInstanceOf(GenerationProviderFailure.class);
   assertThat(calls.get()).isZero();
   assertThatThrownBy(() -> p.generate(prompt("APPROVED_TEXT"),Duration.ofSeconds(2))).isInstanceOfSatisfying(GenerationProviderFailure.class, f -> { assertThat(f.code()).isEqualTo("QUOTA_EXCEEDED"); assertThat(f.outcomeKnown()).isTrue(); });
   assertThat(calls.get()).isEqualTo(1); assertThat(key.get()).isEqualTo("synthetic-key");
   assertThat(body.get()).contains("APPROVED_TEXT","responseJsonSchema","maxOutputTokens").doesNotContain("RAW_","synthetic-key","tools","fileData");
  } finally { server.stop(0); }
 }
 @Test void validatesSuccessRefusalAndWholeBodyTimeout() throws Exception {
  AtomicInteger calls = new AtomicInteger(); AtomicReference<String> response = new AtomicReference<>();
  HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/", e -> { calls.incrementAndGet(); e.getRequestBody().readAllBytes();
   if ("SLOW".equals(response.get())) { e.sendResponseHeaders(200,0); try { Thread.sleep(200); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); } e.close(); return; }
   byte[] bytes = response.get().getBytes(java.nio.charset.StandardCharsets.UTF_8); e.sendResponseHeaders(200,bytes.length); e.getResponseBody().write(bytes); e.close(); }); server.start();
  try(var p = new GeminiLetterGenerationProvider(true,"synthetic-key",true,URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"))) {
   var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
   String answer = mapper.writeValueAsString(Map.of("answers",List.of(Map.of("questionId",Q.toString(),"text","??? ??","usedSourceKinds",List.of("RESUME")))));
   response.set(mapper.writeValueAsString(Map.of("candidates",List.of(Map.of("finishReason","STOP","content",Map.of("parts",List.of(Map.of("text",answer))))))));
   assertThat(p.generate(prompt("APPROVED"),Duration.ofSeconds(2)).answers()).hasSize(1);
   response.set("{\"promptFeedback\":{\"blockReason\":\"SAFETY\"}}");
   assertThatThrownBy(() -> p.generate(prompt("APPROVED"),Duration.ofSeconds(2))).isInstanceOf(GenerationProviderFailure.class);
   response.set("SLOW");
   assertThatThrownBy(() -> p.generate(prompt("APPROVED"),Duration.ofMillis(50))).isInstanceOfSatisfying(GenerationProviderFailure.class, f -> { assertThat(f.code()).isEqualTo("TIMEOUT"); assertThat(f.outcomeKnown()).isFalse(); });
   assertThat(calls.get()).isEqualTo(3);
  } finally { server.stop(0); }
 }
}
