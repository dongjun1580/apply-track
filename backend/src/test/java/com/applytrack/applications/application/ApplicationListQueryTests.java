package com.applytrack.applications.application;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ApplicationListQueryTests {
    @Test
    void omittedFiltersKeepCompatibleDefaults() {
        var query = new ApplicationListQuery(0, 20, null, null, null);
        assertThat(query.submissionStatus()).isEqualTo("ALL");
        assertThat(query.sort()).isEqualTo("NEWEST");
        assertThat(query.deadline()).isEqualTo("ALL");
    }

    @Test
    void acceptsEveryAllowedFilterValue() {
        var query = new ApplicationListQuery(3, 100, "SUBMITTED", "DEADLINE", "SOON");
        assertThat(query.page()).isEqualTo(3);
        assertThat(query.size()).isEqualTo(100);
        assertThat(query.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(query.sort()).isEqualTo("DEADLINE");
        assertThat(query.deadline()).isEqualTo("SOON");
        assertThat(new ApplicationListQuery(0, 1, "ALL", "NEWEST", "TODAY").deadline()).isEqualTo("TODAY");
        assertThat(new ApplicationListQuery(0, 1, "PREPARING", "NEWEST", "CLOSED").submissionStatus()).isEqualTo("PREPARING");
        assertThat(new ApplicationListQuery(0, 1, "ALL", "NEWEST", "OPEN").deadline()).isEqualTo("OPEN");
        assertThat(new ApplicationListQuery(0, 1, "ALL", "NEWEST", "UNKNOWN").deadline()).isEqualTo("UNKNOWN");
    }

    @Test
    void rejectsBlankUnknownAndOutOfRangeValues() {
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(-1, 20, null, null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 0, null, null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 101, null, null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, " ", null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, "preparing", null, null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, null, "newest", null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, null, "", null));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, null, null, "soon"));
        assertThatIllegalArgumentException().isThrownBy(() -> new ApplicationListQuery(0, 20, null, null, " "));
    }
}
