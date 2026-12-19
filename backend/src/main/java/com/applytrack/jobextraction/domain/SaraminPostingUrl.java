package com.applytrack.jobextraction.domain;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/** Validates a posting reference without making a network request. */
public record SaraminPostingUrl(String postingId) {

    public SaraminPostingUrl {
        if (postingId == null || !postingId.matches("[1-9][0-9]{0,19}")) {
            throw new IllegalArgumentException("Invalid Saramin posting ID");
        }
    }

    public static SaraminPostingUrl parse(String value) {
        if (value == null || value.length() > 4096) {
            throw new IllegalArgumentException("Invalid Saramin posting URL");
        }
        URI uri = URI.create(value.strip());
        String host = uri.getHost();
        if (host == null || !Set.of("saramin.co.kr", "www.saramin.co.kr", "m.saramin.co.kr")
                .contains(host.toLowerCase(java.util.Locale.ROOT))
                || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                || uri.getRawUserInfo() != null || uri.getPort() != -1) {
            throw new IllegalArgumentException("Unsupported Saramin posting URL");
        }
        boolean mobile = host.equalsIgnoreCase("m.saramin.co.kr");
        String expectedPath = mobile ? "/job-search/view" : "/zf_user/jobs/relay/view";
        if (!expectedPath.equals(uri.getRawPath()) || uri.getRawQuery() == null) {
            throw new IllegalArgumentException("A direct Saramin posting URL is required");
        }
        String postingId = null;
        for (String parameter : uri.getRawQuery().split("&", -1)) {
            String[] pair = parameter.split("=", 2);
            String key = URLDecoder.decode(pair[0], StandardCharsets.UTF_8);
            if (key.equals("rec_idx")) {
                if (postingId != null || pair.length != 2) {
                    throw new IllegalArgumentException("Ambiguous Saramin posting ID");
                }
                postingId = URLDecoder.decode(pair[1], StandardCharsets.UTF_8);
            }
        }
        return new SaraminPostingUrl(postingId);
    }

    public String canonicalUrl() {
        return "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=" + postingId;
    }
}
