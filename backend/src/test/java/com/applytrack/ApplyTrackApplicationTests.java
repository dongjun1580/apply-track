package com.applytrack;

import java.net.URI;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "applytrack.saramin.access-key=",
        "applytrack.google.client-id=",
        "applytrack.google.client-secret="
})
class ApplyTrackApplicationTests {

    @LocalServerPort
    private int port;

    @Test
    void readinessRequiresTheConfiguredPostgresConnection() throws Exception {
        try (var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()) {
            var request = HttpRequest.newBuilder()
                    .uri(URI.create("http://localhost:" + port + "/actuator/health/readiness"))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();

            var response = client.send(request, HttpResponse.BodyHandlers.ofString());

            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).contains("\"status\":\"UP\"");
        }
    }

    @Test
    void publicExtractionRetainsCsrfAndReturnsAnHonestMissingKeyError() throws Exception {
        var cookies = new CookieManager(null, CookiePolicy.ACCEPT_ALL);
        try (var client = HttpClient.newBuilder().cookieHandler(cookies).build()) {
            var requestBody = "{\"sourceUrl\":\"https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345\"}";
            var rejected = client.send(post("/api/job-extractions", requestBody).build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(rejected.statusCode()).isEqualTo(403);

            var csrf = client.send(HttpRequest.newBuilder(address("/api/auth/csrf")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(csrf.statusCode()).isEqualTo(200);
            var json = JsonMapper.builder().build().readTree(csrf.body());
            String header = json.path("headerName").asText();
            String token = json.path("token").asText();
            assertThat(token).isNotBlank();

            var unavailable = client.send(post("/api/job-extractions", requestBody).header(header, token).build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(unavailable.statusCode()).isEqualTo(503);
            assertThat(unavailable.body()).contains("PROVIDER_NOT_CONFIGURED");

            var malformed = client.send(post("/api/job-extractions", "{\"sourceUrl\":\"https://example.com/job\"}")
                    .header(header, token).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(malformed.statusCode()).isEqualTo(400);
            assertThat(malformed.body()).contains("INVALID_SOURCE_URL");
        }
    }

    @Test
    void anUnconfiguredProviderDoesNotEnableAUserSession() throws Exception {
        try (var client = HttpClient.newHttpClient()) {
            var status = client.send(HttpRequest.newBuilder(address("/api/auth/status")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(status.statusCode()).isEqualTo(200);
            assertThat(status.body()).contains("\"googleConfigured\":false");
            var session = client.send(HttpRequest.newBuilder(address("/api/auth/session")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(session.statusCode()).isEqualTo(401);
        }
    }

    private HttpRequest.Builder post(String path, String body) {
        return HttpRequest.newBuilder(address(path)).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
    }

    private URI address(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
