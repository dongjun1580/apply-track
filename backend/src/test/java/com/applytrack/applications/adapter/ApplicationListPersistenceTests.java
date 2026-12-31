package com.applytrack.applications.adapter;

import com.applytrack.applications.application.ApplicationListQuery;
import com.applytrack.applications.application.ApplicationService;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationSummary;
import com.applytrack.applications.domain.Deadline;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class ApplicationListPersistenceTests {
    private static final Instant NOW = Instant.parse("2026-12-21T09:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 21);

    @Autowired ApplicationStore store;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void timedBoundaryMidnightAndOffsetShareTheSameInstant() {
        var owner = owner();
        UUID exact = insert(owner, "exact", Deadline.atTime(OffsetDateTime.parse("2026-12-21T09:00:00Z")),
                "PREPARING", created("2026-12-01T00:00:00Z"), null);
        UUID plusSeoul = insert(owner, "plus-seoul", Deadline.atTime(OffsetDateTime.parse("2026-12-21T18:00:00+09:00")),
                "PREPARING", created("2026-12-01T00:00:01Z"), null);
        UUID minusFive = insert(owner, "minus-five", Deadline.atTime(OffsetDateTime.parse("2026-12-21T04:00:00-05:00")),
                "PREPARING", created("2026-12-01T00:00:02Z"), null);
        UUID stillOpen = insert(owner, "still-open", Deadline.atTime(OffsetDateTime.parse("2026-12-21T18:00:00.001+09:00")),
                "PREPARING", created("2026-12-01T00:00:03Z"), null);
        UUID dateToday = insert(owner, "date-today", Deadline.onDate(TODAY),
                "PREPARING", created("2026-12-01T00:00:04Z"), null);
        UUID dateYesterday = insert(owner, "date-yesterday", Deadline.onDate(TODAY.minusDays(1)),
                "PREPARING", created("2026-12-01T00:00:05Z"), null);
        UUID midnightClosed = insert(owner, "midnight-closed",
                Deadline.atTime(OffsetDateTime.parse("2026-12-21T00:00:00+09:00")),
                "PREPARING", created("2026-12-01T00:00:06Z"), null);
        UUID nextMidnight = insert(owner, "next-midnight",
                Deadline.atTime(OffsetDateTime.parse("2026-12-22T00:00:00+09:00")),
                "PREPARING", created("2026-12-01T00:00:07Z"), null);

        var closed = list(owner, "ALL", "NEWEST", "CLOSED");
        assertThat(ids(closed)).containsExactlyInAnyOrder(exact, plusSeoul, minusFive, dateYesterday, midnightClosed);
        var today = list(owner, "ALL", "NEWEST", "TODAY");
        assertThat(ids(today)).containsExactlyInAnyOrder(stillOpen, dateToday);
        var soon = list(owner, "ALL", "NEWEST", "SOON");
        assertThat(ids(soon)).containsExactly(nextMidnight);
        assertThat(closed.totalElements()).isEqualTo(5);
        assertThat(today.totalElements()).isEqualTo(2);
        assertThat(soon.totalElements()).isEqualTo(1);
    }

    @Test
    void seoulCalendarDateIsUsedWhenClockZoneIsUtc() {
        var owner = owner();
        UUID utcTodayKstTomorrow = insert(owner, "utc-today-kst-tomorrow",
                Deadline.atTime(OffsetDateTime.parse("2026-12-22T00:30:00+09:00")),
                "PREPARING", created("2026-12-02T00:00:00Z"), null);

        assertThat(ids(list(owner, "ALL", "NEWEST", "SOON"))).containsExactly(utcTodayKstTomorrow);
        assertThat(list(owner, "ALL", "NEWEST", "TODAY").totalElements()).isZero();
    }

    @Test
    void everyDeadlineFilterAndOpenUnknownKinds() {
        var owner = owner();
        UUID todayDate = insert(owner, "today-date", Deadline.onDate(TODAY), "PREPARING", created("2026-12-03T00:00:01Z"), null);
        UUID soonDate = insert(owner, "soon-date", Deadline.onDate(TODAY.plusDays(2)), "PREPARING", created("2026-12-03T00:00:02Z"), null);
        UUID soonEnd = insert(owner, "soon-end", Deadline.onDate(TODAY.plusDays(3)), "PREPARING", created("2026-12-03T00:00:07Z"), null);
        UUID laterDate = insert(owner, "later-date", Deadline.onDate(TODAY.plusDays(4)), "PREPARING", created("2026-12-03T00:00:03Z"), null);
        UUID closedDate = insert(owner, "closed-date", Deadline.onDate(TODAY.minusDays(2)), "PREPARING", created("2026-12-03T00:00:04Z"), null);
        UUID open = insert(owner, "open", Deadline.open(), "PREPARING", created("2026-12-03T00:00:05Z"), null);
        UUID unknown = insert(owner, "unknown", Deadline.unknown(), "PREPARING", created("2026-12-03T00:00:06Z"), null);

        assertThat(ids(list(owner, "ALL", "NEWEST", "ALL")))
                .containsExactlyInAnyOrder(todayDate, soonDate, soonEnd, laterDate, closedDate, open, unknown);
        assertThat(ids(list(owner, "ALL", "NEWEST", "TODAY"))).containsExactly(todayDate);
        assertThat(ids(list(owner, "ALL", "NEWEST", "SOON"))).containsExactlyInAnyOrder(soonDate, soonEnd);
        assertThat(ids(list(owner, "ALL", "NEWEST", "CLOSED"))).containsExactly(closedDate);
        assertThat(ids(list(owner, "ALL", "NEWEST", "OPEN"))).containsExactly(open);
        assertThat(ids(list(owner, "ALL", "NEWEST", "UNKNOWN"))).containsExactly(unknown);
        assertThat(list(owner, "ALL", "NEWEST", "ALL").totalElements()).isEqualTo(7);
        assertThat(list(owner, "ALL", "NEWEST", "SOON").totalElements()).isEqualTo(2);
    }

    @Test
    void ownerTrashAndStatusAreAppliedTogetherWithDeadline() {
        var owner = owner();
        var other = owner();
        UUID preparingToday = insert(owner, "prep-today", Deadline.onDate(TODAY), "PREPARING", created("2026-12-04T00:00:01Z"), null);
        UUID submittedToday = insert(owner, "sub-today", Deadline.onDate(TODAY), "SUBMITTED", created("2026-12-04T00:00:02Z"), null);
        UUID preparingSoon = insert(owner, "prep-soon", Deadline.onDate(TODAY.plusDays(1)), "PREPARING", created("2026-12-04T00:00:03Z"), null);
        insert(owner, "trashed-today", Deadline.onDate(TODAY), "PREPARING", created("2026-12-04T00:00:04Z"),
                created("2026-12-20T00:00:00Z"));
        insert(other, "other-today", Deadline.onDate(TODAY), "PREPARING", created("2026-12-04T00:00:05Z"), null);

        var preparingTodayPage = list(owner, "PREPARING", "NEWEST", "TODAY");
        assertThat(ids(preparingTodayPage)).containsExactly(preparingToday);
        assertThat(preparingTodayPage.totalElements()).isEqualTo(1);

        var submittedTodayPage = list(owner, "SUBMITTED", "NEWEST", "TODAY");
        assertThat(ids(submittedTodayPage)).containsExactly(submittedToday);
        assertThat(list(owner, "ALL", "NEWEST", "TODAY").totalElements()).isEqualTo(2);
        assertThat(ids(list(owner, "PREPARING", "NEWEST", "SOON"))).containsExactly(preparingSoon);
        assertThat(list(other, "ALL", "NEWEST", "ALL").totalElements()).isEqualTo(1);
        assertThat(store.list(owner, 0, 20, null).totalElements()).isEqualTo(3);
    }

    @Test
    void deadlineSortPagesGloballyAndBreaksTiesByCreatedAtThenId() {
        var owner = owner();
        UUID validTimed = insert(owner, "valid-timed",
                Deadline.atTime(OffsetDateTime.parse("2026-12-21T18:30:00+09:00")),
                "PREPARING", created("2026-12-05T00:00:01Z"), null);
        UUID validDate = insert(owner, "valid-date", Deadline.onDate(TODAY),
                "PREPARING", created("2026-12-05T00:00:02Z"), null);
        UUID validTomorrow = insert(owner, "valid-tomorrow",
                Deadline.atTime(OffsetDateTime.parse("2026-12-22T10:00:00+09:00")),
                "PREPARING", created("2026-12-05T00:00:03Z"), null);
        UUID open = insert(owner, "open", Deadline.open(), "PREPARING", created("2026-12-05T00:00:04Z"), null);
        UUID unknown = insert(owner, "unknown", Deadline.unknown(), "PREPARING", created("2026-12-05T00:00:05Z"), null);
        UUID closedTimed = insert(owner, "closed-timed",
                Deadline.atTime(OffsetDateTime.parse("2026-12-21T17:00:00+09:00")),
                "PREPARING", created("2026-12-05T00:00:06Z"), null);
        UUID closedDate = insert(owner, "closed-date", Deadline.onDate(TODAY.minusDays(1)),
                "PREPARING", created("2026-12-05T00:00:07Z"), null);

        UUID tieNewer = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID tieOlderId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        insert(tieOlderId, owner, "tie-a", Deadline.open(), "PREPARING", created("2026-12-06T00:00:00Z"), null);
        insert(tieNewer, owner, "tie-b", Deadline.open(), "PREPARING", created("2026-12-06T00:00:00Z"), null);

        var first = list(owner, 0, 3, "ALL", "DEADLINE", "ALL");
        var second = list(owner, 1, 3, "ALL", "DEADLINE", "ALL");
        var third = list(owner, 2, 3, "ALL", "DEADLINE", "ALL");
        var fourth = list(owner, 3, 3, "ALL", "DEADLINE", "ALL");

        assertThat(first.totalElements()).isEqualTo(9);
        assertThat(first.totalPages()).isEqualTo(3);
        assertThat(ids(first)).containsExactly(validTimed, validDate, validTomorrow);
        assertThat(ids(second)).containsExactly(tieOlderId, tieNewer, open);
        assertThat(ids(third)).containsExactly(unknown, closedTimed, closedDate);
        assertThat(fourth.items()).isEmpty();
        assertThat(fourth.totalElements()).isEqualTo(9);
    }

    @Test
    void newestSortAndLegacyFourArgListStayCompatible() {
        var owner = owner();
        UUID older = insert(owner, "older", Deadline.open(), "PREPARING", created("2026-12-07T00:00:00Z"), null);
        UUID newer = insert(owner, "newer", Deadline.unknown(), "SUBMITTED", created("2026-12-08T00:00:00Z"), null);

        var newest = list(owner, "ALL", "NEWEST", "ALL");
        assertThat(ids(newest)).containsExactly(newer, older);

        var legacyAll = store.list(owner, 0, 20, null);
        assertThat(ids(legacyAll)).containsExactly(newer, older);
        assertThat(ids(store.list(owner, 0, 20, "SUBMITTED"))).containsExactly(newer);
        assertThat(ids(store.list(owner, 0, 20, "PREPARING"))).containsExactly(older);
        assertThat(legacyAll.items()).allSatisfy(this::assertSummaryOnly);
    }

    @Test
    void listProjectionKeepsSummaryFieldsAndOmitsBodies() throws Exception {
        var owner = owner();
        UUID id = insert(owner, "summary", Deadline.onDate(TODAY), "PREPARING", created("2026-12-09T00:00:00Z"), null);
        jdbc.update("update job_application set source_url=?, job_description=?, qualifications=?, memo=? where id=?",
                "https://example.com/job", "secret-body", "secret-qualifications", "secret-memo", id);

        var page = list(owner, "ALL", "NEWEST", "ALL");
        assertThat(page.items()).singleElement().satisfies(this::assertSummaryOnly);
        var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        var item = mapper.readTree(mapper.writeValueAsBytes(page)).path("items").get(0);
        assertThat(item.properties().stream().map(java.util.Map.Entry::getKey).toList())
                .containsExactlyInAnyOrder("id", "companyName", "postingTitle", "deadline", "submissionStatus",
                        "submittedOn", "revision", "createdAt", "updatedAt");
        assertThat(item.path("jobDescription").isMissingNode()).isTrue();
        assertThat(item.toString()).doesNotContain("secret-body");
    }

    @Test
    void literalSearchFiltersBothPageAndCountInsideOwnerStatusAndDeadline() {
        UUID owner = owner();
        var time = created("2026-12-05T12:00:00Z");
        UUID company = insert(owner, "Engineer", Deadline.open(), "PREPARING", time, null);
        jdbc.update("update job_application set company_name=? where id=?", "예시 A%_B", company);
        UUID title = insert(owner, "a%_b 개발", Deadline.open(), "PREPARING", time.plusSeconds(1), null);
        insert(owner, "AxyB", Deadline.open(), "PREPARING", time, null);
        insert(owner, "A%_B", Deadline.open(), "PREPARING", time, time);
        insert(owner(), "A%_B", Deadline.open(), "PREPARING", time, null);
        insert(owner, "A%_B", Deadline.onDate(TODAY), "PREPARING", time, null);
        insert(owner, "A%_B", Deadline.open(), "SUBMITTED", time, null);

        var first = lists().list(owner, new ApplicationListQuery(0, 1, "PREPARING", "DEADLINE", "OPEN", "a%_B"));
        var second = lists().list(owner, new ApplicationListQuery(1, 1, "PREPARING", "DEADLINE", "OPEN", "a%_B"));
        assertThat(first.totalElements()).isEqualTo(2);
        assertThat(second.totalElements()).isEqualTo(2);
        assertThat(ids(first)).containsExactly(title);
        assertThat(ids(second)).containsExactly(company);
    }

    private ApplicationService lists() {
        return new ApplicationService(store, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private ApplicationStore.Results list(UUID owner, String status, String sort, String deadline) {
        return list(owner, 0, 20, status, sort, deadline);
    }

    private ApplicationStore.Results list(UUID owner, int page, int size, String status, String sort, String deadline) {
        return lists().list(owner, new ApplicationListQuery(page, size, status, sort, deadline));
    }

    private void assertSummaryOnly(ApplicationSummary summary) {
        assertThat(summary.companyName()).isEqualTo("Example");
        assertThat(summary.postingTitle()).isNotBlank();
        assertThat(summary.deadline()).isNotNull();
        assertThat(summary.createdAt()).isNotNull();
        assertThat(summary.updatedAt()).isNotNull();
    }

    private static List<UUID> ids(ApplicationStore.Results results) {
        return results.items().stream().map(ApplicationSummary::id).toList();
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private UUID insert(UUID owner, String title, Deadline deadline, String status, OffsetDateTime createdAt, OffsetDateTime trashedAt) {
        return insert(UUID.randomUUID(), owner, title, deadline, status, createdAt, trashedAt);
    }

    private UUID insert(
            UUID id,
            UUID owner,
            String title,
            Deadline deadline,
            String status,
            OffsetDateTime createdAt,
            OffsetDateTime trashedAt
    ) {
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title,
                    deadline_kind, deadline_date, deadline_closes_at,
                    submission_status, submitted_on, created_at, updated_at, trashed_at)
                values (?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                id,
                owner,
                UUID.randomUUID(),
                "Example",
                title,
                deadline.kind().name(),
                deadline.date(),
                deadline.closesAt(),
                status,
                "SUBMITTED".equals(status) ? TODAY : null,
                createdAt,
                createdAt,
                trashedAt
        );
        return id;
    }

    private static OffsetDateTime created(String instant) {
        return OffsetDateTime.parse(instant);
    }
}
