package com.applytrack.jobextraction.domain;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class SaraminPostingUrlTests {

    @ParameterizedTest
    @ValueSource(strings = {
            "http://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345&utm_source=test#detail",
            "https://saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345",
            " https://m.saramin.co.kr/job-search/view?rec_idx=12345&ref=test "
    })
    void normalizesSupportedReferencesAndRemovesTracking(String value) {
        var posting = SaraminPostingUrl.parse(value);
        assertThat(posting.postingId()).isEqualTo("12345");
        assertThat(posting.canonicalUrl())
                .isEqualTo("https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345");
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {
            "", "not a URL", "file:///tmp/posting?rec_idx=12345",
            "https://www.saramin.co.kr.evil.example/zf_user/jobs/relay/view?rec_idx=12345",
            "https://www.saramin.co.kr@evil.example/zf_user/jobs/relay/view?rec_idx=12345",
            "https://user@www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345",
            "https://www.saramin.co.kr:8080/zf_user/jobs/relay/view?rec_idx=12345",
            "https://www.saramin.co.kr/search?rec_idx=12345",
            "https://m.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=0",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=-1",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=1,2",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345&rec_idx=67890",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345&%72ec_idx=67890",
            "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123456789012345678901"
    })
    void rejectsInvalidOrAmbiguousReferences(String value) {
        assertThatIllegalArgumentException().isThrownBy(() -> SaraminPostingUrl.parse(value));
    }

    @Test
    void boundsInputAndDirectConstruction() {
        assertThatIllegalArgumentException().isThrownBy(() -> SaraminPostingUrl.parse("x".repeat(4097)));
        assertThatIllegalArgumentException().isThrownBy(() -> new SaraminPostingUrl("../123"));
    }
}
