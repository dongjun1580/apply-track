package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ApplicationEditInputTests {
    @Test
    void requiresDeadlineAndNormalizesLikeRegistration() {
        var input = new ApplicationEditInput(
                0L, " Company ", " Title ", " ", "  ", null, " memo ",
                Deadline.atTime(OffsetDateTime.parse("2027-01-15T18:00:00.123456789+09:00")));
        assertThat(input.companyName()).isEqualTo("Company");
        assertThat(input.postingTitle()).isEqualTo("Title");
        assertThat(input.sourceUrl()).isNull();
        assertThat(input.jobDescription()).isNull();
        assertThat(input.memo()).isEqualTo("memo");
        assertThat(input.deadline().closesAt()).isEqualTo(
                OffsetDateTime.of(2027, 1, 15, 9, 0, 0, 123456000, ZoneOffset.UTC));
    }

    @Test
    void rejectsMissingRevisionDeadlineAndInvalidUrl() {
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationEditInput(
                null, "C", "T", null, null, null, null, Deadline.unknown()));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationEditInput(
                -1L, "C", "T", null, null, null, null, Deadline.unknown()));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationEditInput(
                0L, "C", "T", null, null, null, null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationEditInput(
                0L, " ", "T", null, null, null, null, Deadline.unknown()));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationEditInput(
                0L, "C", "T", "file:///tmp", null, null, null, Deadline.unknown()));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationRestoreInput(null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationRestoreInput(-1L));
    }

    @Test
    void createStillDefaultsMissingDeadlineToUnknown() {
        var created = new ApplicationInput(java.util.UUID.randomUUID(), "C", "T", null, null, null, null, null);
        assertThat(created.deadline()).isEqualTo(Deadline.unknown());
    }
}
