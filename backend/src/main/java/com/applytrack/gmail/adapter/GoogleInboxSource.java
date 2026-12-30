package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailConsent;
import com.applytrack.gmail.application.GmailInbox;
import com.applytrack.gmail.application.GmailInbox.Page;
import com.applytrack.gmail.application.GmailInbox.Sample;
import org.springframework.stereotype.Component;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.http.HttpResponse.BodySubscribers;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Component
final class GoogleInboxSource implements GmailInbox.Source, AutoCloseable {
    private static final String MESSAGES = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
    private static final int PAGE_SIZE = 5;
    private static final int MAX_BYTES = 64 * 1024;
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY).build();
    private final HttpClient client;

    GoogleInboxSource() {
        this(HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(Duration.ofSeconds(3)).build());
    }

    GoogleInboxSource(HttpClient client) {
        this.client = client;
    }

    @Override
    public Page fetch(GmailConsent.Access access, String pageToken, Instant after, Instant before) {
        return search(access, pageToken, after, before,
                "-in:sent -in:drafts {채용 서류전형 면접 합격 불합격 전형결과 코딩테스트}");
    }

    @Override
    public Page fetchCompany(GmailConsent.Access access, String company, Instant after, Instant before) {
        return search(access, null, after, before, "-in:sent -in:drafts \"" + safeCompany(company) + "\"");
    }

    private Page search(GmailConsent.Access access, String pageToken, Instant after, Instant before, String terms) {
        long deadline = System.nanoTime() + Duration.ofSeconds(11).toNanos();
        try {
            if (!after.isBefore(before)) throw unavailable();
            String token = ((GoogleAccess) access).token().getTokenValue();
            // Gmail filters in seconds. Overlap the lower edge for id-based deduplication.
            String query = terms + " after:" + (after.getEpochSecond() - 1) + " before:" + before.getEpochSecond();
            String path = "?maxResults=" + PAGE_SIZE + "&fields=messages(id),nextPageToken,resultSizeEstimate&q=" + encode(query)
                    + (pageToken == null ? "" : "&pageToken=" + encode(validToken(pageToken)));
            JsonNode list = get(path, token, deadline);
            String next = list.has("nextPageToken") ? validToken(list.path("nextPageToken").stringValue()) : null;
            if (next != null && next.equals(pageToken)) throw unavailable();
            JsonNode messages = list.path("messages");
            if (messages.isMissingNode() && list.path("resultSizeEstimate").isIntegralNumber()
                    && list.path("resultSizeEstimate").asLong() == 0 && next == null) return new Page(java.util.List.of(), null);
            if (!messages.isArray() || messages.size() > PAGE_SIZE) throw unavailable();
            var samples = new ArrayList<Sample>();
            for (JsonNode message : messages) {
                String id = message.path("id").stringValue();
                if (id == null || !id.matches("[A-Za-z0-9_-]{1,64}")) throw unavailable();
                JsonNode detail = get("/" + id + "?format=metadata&metadataHeaders=Subject&fields=id,snippet,payload(headers(name,value))",
                        token, deadline);
                if (!id.equals(detail.path("id").stringValue())) throw unavailable();
                String snippet = detail.has("snippet") ? detail.path("snippet").stringValue() : "";
                if (snippet == null) throw unavailable();
                samples.add(new Sample(id, subject(detail), snippet));
            }
            return new Page(java.util.List.copyOf(samples), next);
        } catch (GmailInbox.GrantRejected rejected) {
            throw rejected;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (ExecutionException | TimeoutException | RuntimeException failed) {
            // Never propagate response contents, request query strings or credentials.
            throw unavailable();
        }
    }

    private JsonNode get(String suffix, String token, long deadline)
            throws InterruptedException, ExecutionException, TimeoutException {
        long remaining = deadline - System.nanoTime();
        if (remaining <= 0) throw unavailable();
        var request = HttpRequest.newBuilder(URI.create(MESSAGES + suffix))
                .header("Accept", "application/json").header("Authorization", "Bearer " + token)
                .timeout(Duration.ofNanos(remaining)).GET().build();
        var limited = BodyHandlers.limiting(BodyHandlers.ofByteArray(), MAX_BYTES);
        var future = client.sendAsync(request, info -> info.statusCode() == 401
                ? BodySubscribers.replacing(new byte[0]) : limited.apply(info));
        try {
            var response = future.get(remaining, TimeUnit.NANOSECONDS);
            if (response.statusCode() == 401) throw new GmailInbox.GrantRejected();
            if (response.statusCode() != 200 || response.body().length > MAX_BYTES) throw unavailable();
            JsonNode body = JSON.readTree(response.body());
            if (!body.isObject()) throw unavailable();
            return body;
        } finally {
            future.cancel(true);
        }
    }

    private static String subject(JsonNode detail) {
        JsonNode headers = detail.path("payload").path("headers");
        if (headers.isMissingNode()) return "제목 없음";
        if (!headers.isArray()) throw unavailable();
        String subject = null;
        for (JsonNode header : headers) {
            if (!"subject".equalsIgnoreCase(header.path("name").stringValue())) continue;
            if (subject != null || !header.path("value").isTextual()) throw unavailable();
            subject = header.path("value").asText().strip();
        }
        return subject == null || subject.isEmpty() ? "제목 없음" : subject;
    }

    private static String validToken(String token) {
        if (token == null || token.isBlank() || token.length() > 2048) throw unavailable();
        return token;
    }

    private static String safeCompany(String company) {
        if (company == null || company.isEmpty() || company.length() > 100) throw new GmailInbox.InvalidCompany();
        boolean letterOrDigit = false;
        for (int i = 0; i < company.length(); ) {
            int cp = company.codePointAt(i);
            i += Character.charCount(cp);
            if (Character.isLetter(cp) || Character.isDigit(cp)) {
                letterOrDigit = true;
                continue;
            }
            if (cp == '㈜' || cp == ' ' || cp == '(' || cp == ')' || cp == '.' || cp == '&' || cp == '-' || cp == ',') continue;
            throw new GmailInbox.InvalidCompany();
        }
        if (!letterOrDigit) throw new GmailInbox.InvalidCompany();
        return company;
    }

    private static String encode(String text) {
        return URLEncoder.encode(text, StandardCharsets.UTF_8);
    }

    private static IllegalStateException unavailable() {
        return new IllegalStateException("GMAIL_FETCH_FAILED");
    }

    @Override
    public void close() { client.close(); }
}
