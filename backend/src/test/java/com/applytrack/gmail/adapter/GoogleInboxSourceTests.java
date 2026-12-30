package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailInbox;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2AccessToken;

import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GoogleInboxSourceTests {
    private final Instant start = Instant.ofEpochSecond(1000);
    private final Instant end = Instant.ofEpochSecond(2000);
    private final GoogleAccess access = new GoogleAccess(new OAuth2AccessToken(
            OAuth2AccessToken.TokenType.BEARER, "fake-token", start, end));
    private final List<HttpRequest> requests = new ArrayList<>();

    @SuppressWarnings("unchecked")
    private GoogleInboxSource source(int status, String... responses) {
        var client = mock(HttpClient.class);
        when(client.<byte[]>sendAsync(any(HttpRequest.class), any())).thenAnswer(call -> {
            int index = requests.size();
            requests.add(call.getArgument(0));
            HttpResponse<byte[]> reply = mock(HttpResponse.class);
            when(reply.statusCode()).thenReturn(status);
            when(reply.body()).thenReturn(responses[index].getBytes(StandardCharsets.UTF_8));
            return CompletableFuture.completedFuture(reply);
        });
        return new GoogleInboxSource(client);
    }

    @Test
    void onlyUnauthorizedRejectsGrantWithoutIncludingProviderResponse() {
        var rejection = assertThrows(GmailInbox.GrantRejected.class,
                () -> source(401, "private").fetch(access, null, start, end));
        assertNull(rejection.getMessage());
        assertNull(rejection.getCause());
        requests.clear();
        var companyRejection = assertThrows(GmailInbox.GrantRejected.class,
                () -> source(401, "private").fetchCompany(access, "Acme", start, end));
        assertNull(companyRejection.getMessage());
        assertNull(companyRejection.getCause());
        for (int status : List.of(403, 429, 500, 503)) {
            requests.clear();
            assertThrows(IllegalStateException.class,
                    () -> source(status, "private").fetch(access, null, start, end));
        }
    }

    @Test
    void requestsOnlyCandidateMetadataAndEscapesOpaquePageToken() {
        var inbox = source(200, """
                {"messages":[{"id":"m1"},{"id":"m2"}],"nextPageToken":"next"}
                """, """
                {"id":"m1","snippet":"내용","payload":{"headers":[{"name":"subject","value":"채용 안내"}]}}
                """, """
                {"id":"m2"}
                """);
        var page = inbox.fetch(access, "a&b=+/", start, end);
        assertEquals(3, requests.size());
        for (var request : requests) {
            assertEquals("https", request.uri().getScheme());
            assertEquals("gmail.googleapis.com", request.uri().getHost());
            assertEquals("GET", request.method());
            assertEquals("Bearer fake-token", request.headers().firstValue("Authorization").orElseThrow());
            assertFalse(request.uri().toString().contains("fake-token"));
            assertTrue(request.timeout().orElseThrow().toSeconds() <= 11);
        }
        var list = requests.getFirst().uri();
        assertEquals("/gmail/v1/users/me/messages", list.getPath());
        assertTrue(list.getRawQuery().contains("pageToken=a%26b%3D%2B%2F"));
        var query = URLDecoder.decode(list.getRawQuery(), StandardCharsets.UTF_8);
        assertTrue(query.contains("채용"));
        assertTrue(query.contains("after:999 before:2000"));
        assertTrue(query.contains("maxResults=5"));
        assertEquals("format=metadata&metadataHeaders=Subject&fields=id,snippet,payload(headers(name,value))",
                requests.get(1).uri().getRawQuery());
        assertEquals("next", page.nextPageToken());
        assertEquals("채용 안내", page.items().getFirst().subject());
        assertEquals("내용", page.items().getFirst().snippet());
        assertEquals("제목 없음", page.items().getLast().subject());
        assertEquals("", page.items().getLast().snippet());
    }

    @Test
    void acceptsEmptySearchWithoutInventingAnotherPage() {
        var page = source(200, """
                {"resultSizeEstimate":0}
                """).fetch(access, null, start, end);
        assertTrue(page.items().isEmpty());
        assertNull(page.nextPageToken());
        assertFalse(requests.getFirst().uri().getRawQuery().contains("pageToken"));
    }

    @Test
    void rejectsRedirectsOversizedResponsesMalformedIdsAndRepeatedCursors() {
        for (String invalid : List.of("{}", "x".repeat(65537),
                """
                {"messages":[{"id":"../private"}]}
                """, """
                {"messages":[],"nextPageToken":"repeat"}
                """)) {
            requests.clear();
            assertThrows(IllegalStateException.class, () -> source(200, invalid).fetch(access,"repeat", start, end));
            assertEquals(1, requests.size());
        }
        requests.clear();
        assertThrows(IllegalStateException.class, () -> source(302, "private").fetch(access, null, start, end));
        assertEquals(1, requests.size());
    }

    @Test
    void neverReturnsPartialPageOrExposesInvalidMessage() {
        var inbox = source(200, """
                {"messages":[{"id":"a"},{"id":"b"}]}
                """, """
                {"id":"a","snippet":"private"}
                """, """
                {"id":"wrong","snippet":"private"}
                """);
        var failure = assertThrows(IllegalStateException.class, () -> inbox.fetch(access, null, start, end));
        assertEquals(3, requests.size());
        assertEquals("GMAIL_FETCH_FAILED", failure.getMessage());
        assertNull(failure.getCause());
    }

    @Test
    void fetchCompanyUsesQuotedPhraseWithoutPageToken() {
        var page = source(200, """
                {"resultSizeEstimate":0}
                """).fetchCompany(access, "㈜테스트 Acme (Korea) & Co.", start, end);
        assertTrue(page.items().isEmpty());
        assertNull(page.nextPageToken());
        assertEquals(1, requests.size());
        var list = requests.getFirst().uri();
        assertEquals("/gmail/v1/users/me/messages", list.getPath());
        assertFalse(list.getRawQuery().contains("pageToken"));
        assertEquals("maxResults=5&fields=messages(id),nextPageToken,resultSizeEstimate&q="
                        + "-in:sent -in:drafts \"㈜테스트 Acme (Korea) & Co.\" after:999 before:2000",
                URLDecoder.decode(list.getRawQuery(), StandardCharsets.UTF_8));
    }

    @Test
    void rejectsUnsafeCompanyBeforeHttp() {
        var inbox = source(200, "private");
        for (String unsafe : List.of("\"Acme\"", "from:acme", "acme/jobs", "{acme}", "acme\\x",
                "acme\ncorp", "acme+jobs", "...", "   ", "x".repeat(101))) {
            var rejected = assertThrows(GmailInbox.InvalidCompany.class,
                    () -> inbox.fetchCompany(access, unsafe, start, end));
            assertNull(rejected.getMessage());
            assertNull(rejected.getCause());
        }
        assertThrows(GmailInbox.InvalidCompany.class, () -> inbox.fetchCompany(access, null, start, end));
        assertTrue(requests.isEmpty());
    }
}
