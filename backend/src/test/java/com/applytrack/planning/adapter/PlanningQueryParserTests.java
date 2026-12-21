package com.applytrack.planning.adapter;

import com.applytrack.planning.adapter.web.SchedulePageQueryParser;
import com.applytrack.planning.adapter.web.ScheduleRevisionQueryParser;
import com.applytrack.planning.adapter.web.TaskPageQueryParser;
import com.applytrack.planning.adapter.web.TaskRevisionQueryParser;
import com.applytrack.planning.adapter.web.UpcomingSizeQueryParser;
import com.applytrack.planning.application.PlanningFailure;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PlanningQueryParserTests {
    @Test
    void omittedQueriesUseDefaultsAndAcceptAsciiBounds() {
        var omitted = SchedulePageQueryParser.parse(new MockHttpServletRequest());
        assertThat(omitted.page()).isZero();
        assertThat(omitted.size()).isEqualTo(20);
        assertThat(TaskPageQueryParser.parse(new MockHttpServletRequest()).size()).isEqualTo(20);
        assertThat(UpcomingSizeQueryParser.parse(new MockHttpServletRequest())).isEqualTo(5);

        var request = new MockHttpServletRequest();
        request.addParameter("page", "2147483647");
        request.addParameter("size", "100");
        var query = SchedulePageQueryParser.parse(request);
        assertThat(query.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(query.size()).isEqualTo(100);

        var upcoming = new MockHttpServletRequest();
        upcoming.addParameter("size", "20");
        assertThat(UpcomingSizeQueryParser.parse(upcoming)).isEqualTo(20);
    }

    @Test
    void rejectsDuplicateBlankUnknownAndNonAsciiPageValues() {
        assertInvalidSchedulePage(request -> request.addParameter("sort", "NEWEST"));
        assertInvalidSchedulePage(request -> request.addParameter("page", ""));
        assertInvalidSchedulePage(request -> request.addParameter("size", " "));
        assertInvalidSchedulePage(request -> request.addParameter("page", "-1"));
        assertInvalidSchedulePage(request -> request.addParameter("page", "+1"));
        assertInvalidSchedulePage(request -> request.addParameter("page", "1.0"));
        assertInvalidSchedulePage(request -> request.addParameter("page", " 1"));
        assertInvalidSchedulePage(request -> request.addParameter("page", "2147483648"));
        assertInvalidSchedulePage(request -> request.addParameter("size", "0"));
        assertInvalidSchedulePage(request -> request.addParameter("size", "101"));
        assertInvalidSchedulePage(request -> {
            request.addParameter("page", "0");
            request.addParameter("page", "1");
        });
        assertInvalidTaskPage(request -> request.addParameter("sort", "NEWEST"));
        assertInvalidUpcoming(request -> request.addParameter("page", "0"));
        assertInvalidUpcoming(request -> request.addParameter("size", "0"));
        assertInvalidUpcoming(request -> request.addParameter("size", "21"));
        assertInvalidUpcoming(request -> {
            request.addParameter("size", "5");
            request.addParameter("size", "6");
        });
    }

    @Test
    void revisionQueryRequiresSingleAsciiRevision() {
        var request = new MockHttpServletRequest();
        request.addParameter("revision", "0");
        assertThat(ScheduleRevisionQueryParser.parse(request)).isZero();
        assertThat(TaskRevisionQueryParser.parse(request)).isZero();

        var max = new MockHttpServletRequest();
        max.addParameter("revision", Long.toString(Long.MAX_VALUE));
        assertThat(ScheduleRevisionQueryParser.parse(max)).isEqualTo(Long.MAX_VALUE);

        assertInvalidScheduleRevision(query -> {
        });
        assertInvalidScheduleRevision(query -> query.addParameter("revision", "-1"));
        assertInvalidScheduleRevision(query -> query.addParameter("revision", "1.0"));
        assertInvalidScheduleRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("revision", "1");
        });
        assertInvalidScheduleRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("_csrf", "token");
        });
        assertInvalidTaskRevision(query -> query.addParameter("_csrf", "token"));
    }

    private static void assertInvalidSchedulePage(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> SchedulePageQueryParser.parse(request))
                .isInstanceOf(PlanningFailure.InvalidSchedule.class);
    }

    private static void assertInvalidTaskPage(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> TaskPageQueryParser.parse(request))
                .isInstanceOf(PlanningFailure.InvalidTask.class);
    }

    private static void assertInvalidUpcoming(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> UpcomingSizeQueryParser.parse(request))
                .isInstanceOf(PlanningFailure.InvalidSchedule.class);
    }

    private static void assertInvalidScheduleRevision(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> ScheduleRevisionQueryParser.parse(request))
                .isInstanceOf(PlanningFailure.InvalidSchedule.class);
    }

    private static void assertInvalidTaskRevision(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> TaskRevisionQueryParser.parse(request))
                .isInstanceOf(PlanningFailure.InvalidTask.class);
    }
}
