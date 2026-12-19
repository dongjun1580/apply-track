package com.applytrack.jobextraction.adapter;
import com.applytrack.jobextraction.domain.SaraminPostingUrl;
import com.applytrack.jobextraction.application.*;
import org.junit.jupiter.api.Test;
import java.nio.charset.StandardCharsets;
import static org.assertj.core.api.Assertions.*;
class SaraminClientTests {
    private final SaraminPostingUrl posting=new SaraminPostingUrl("123");
    private ExtractionCandidate decode(String json) {
        return SaraminClient.decode(json.getBytes(StandardCharsets.UTF_8),posting);
    }
    @Test void noKeyFailsBeforeNetwork() {
        assertThatThrownBy(()->new SaraminClient("").lookup(posting)).isInstanceOf(ExtractionFailure.class).hasMessage("PROVIDER_NOT_CONFIGURED");
    }
    @Test void emptyResultsAreNotSuccess() {
        assertThatThrownBy(()->decode("{\"jobs\":{\"job\":[]}}")).hasMessage("POSTING_NOT_FOUND");
    }
    @Test void providerQuotaIsDistinct() {
        assertThatThrownBy(()->decode("{\"code\":4,\"message\":\"secret\"}")).hasMessage("PROVIDER_RATE_LIMITED");
    }
    @Test void invalidJsonIsSafe() {
        assertThatThrownBy(()->decode("secret")).hasMessage("INVALID_PROVIDER_RESPONSE");
    }
    @Test void untilFilledIgnoresSentinelTimestamp() {
        var result=decode("{\"jobs\":{\"job\":[{\"id\":\"123\",\"company\":{\"detail\":{\"name\":\"Example\"}},\"position\":{\"title\":\"Engineer\"},\"close-type\":{\"code\":2},\"expiration-timestamp\":\"9999999999\"}]}}");
        assertThat(result.deadline().kind().name()).isEqualTo("UNKNOWN");
        assertThat(result.missingFields()).contains("jobDescription","qualifications","deadline");
        assertThat(result.companyName()).isEqualTo("Example");
        assertThat(result.reviewRequired()).isTrue();
    }
    @Test void mapsFixedAndOpenDeadlinesAndRejectsMismatchedId() {
        String prefix="{\"jobs\":{\"job\":[{\"id\":\"123\",\"close-type\":{\"code\":";
        String suffix="},\"expiration-timestamp\":\"1800000000\"}]}}";
        assertThat(decode(prefix+"1"+suffix).deadline().kind().name()).isEqualTo("DATE_TIME");
        assertThat(decode(prefix+"3"+suffix).deadline().kind().name()).isEqualTo("OPEN");
        assertThatThrownBy(()->decode((prefix+"3"+suffix).replace("123","456"))).hasMessage("INVALID_PROVIDER_RESPONSE");
    }
}
