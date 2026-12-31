package com.applytrack.applications.adapter.persistence;

import com.applytrack.applications.application.ApplicationListQuery;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

final class ApplicationListSql {
    static final String SUMMARY_COLUMNS = """
            id, company_name, posting_title, deadline_kind, deadline_date, deadline_closes_at,
            submission_status, submitted_on, revision, created_at, updated_at
            """;

    private static final String END_INSTANT = """
            CASE
              WHEN deadline_kind = 'DATE' THEN ((deadline_date + 1)::timestamp AT TIME ZONE 'Asia/Seoul')
              WHEN deadline_kind = 'DATE_TIME' THEN deadline_closes_at
            END
            """;

    private static final String STILL_VALID = """
            (
              (deadline_kind = 'DATE' AND deadline_date >= :today)
              OR (deadline_kind = 'DATE_TIME' AND deadline_closes_at > :now)
            )
            """;

    private static final String CLOSED = """
            (
              (deadline_kind = 'DATE' AND deadline_date < :today)
              OR (deadline_kind = 'DATE_TIME' AND deadline_closes_at <= :now)
            )
            """;

    private static final String KST_CLOSE_DATE = "(deadline_closes_at AT TIME ZONE 'Asia/Seoul')::date";

    private ApplicationListSql() {
    }

    static String countSql(ApplicationListQuery query) {
        return "SELECT COUNT(*) FROM job_application WHERE " + where(query);
    }

    static String pageSql(ApplicationListQuery query) {
        return "SELECT " + SUMMARY_COLUMNS + " FROM job_application WHERE " + where(query)
                + " ORDER BY " + orderBy(query.sort())
                + " LIMIT :size OFFSET :offset";
    }

    static MapSqlParameterSource params(
            UUID owner,
            ApplicationListQuery query,
            Instant now,
            LocalDate todayKst
    ) {
        var params = new MapSqlParameterSource()
                .addValue("owner", owner)
                .addValue("size", query.size())
                .addValue("offset", (long) query.page() * query.size())
                .addValue("now", OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
                .addValue("today", todayKst)
                .addValue("tomorrow", todayKst.plusDays(1))
                .addValue("soonEnd", todayKst.plusDays(3));
        if (!"ALL".equals(query.submissionStatus())) {
            params.addValue("status", query.submissionStatus());
        }
        if (query.q() != null) {
            params.addValue("q", query.q());
        }
        return params;
    }

    private static String where(ApplicationListQuery query) {
        var where = new StringBuilder("owner_id = :owner AND trashed_at IS NULL");
        if (!"ALL".equals(query.submissionStatus())) {
            where.append(" AND submission_status = :status");
        }
        if (query.q() != null) {
            where.append(" AND (strpos(lower(company_name), lower(:q)) > 0"
                    + " OR strpos(lower(posting_title), lower(:q)) > 0)");
        }
        where.append(deadlineFilter(query.deadline()));
        return where.toString();
    }

    private static String deadlineFilter(String deadline) {
        return switch (deadline) {
            case "ALL" -> "";
            case "TODAY" -> """
                     AND (
                       (deadline_kind = 'DATE' AND deadline_date = :today)
                       OR (deadline_kind = 'DATE_TIME' AND deadline_closes_at > :now AND %s = :today)
                     )
                    """.formatted(KST_CLOSE_DATE);
            case "SOON" -> """
                     AND (
                       (deadline_kind = 'DATE' AND deadline_date BETWEEN :tomorrow AND :soonEnd)
                       OR (deadline_kind = 'DATE_TIME' AND deadline_closes_at > :now
                           AND %s BETWEEN :tomorrow AND :soonEnd)
                     )
                    """.formatted(KST_CLOSE_DATE);
            case "CLOSED" -> " AND " + CLOSED;
            case "OPEN" -> " AND deadline_kind = 'OPEN'";
            case "UNKNOWN" -> " AND deadline_kind = 'UNKNOWN'";
            default -> throw new IllegalArgumentException("Invalid deadline filter");
        };
    }

    private static String orderBy(String sort) {
        return switch (sort) {
            case "NEWEST" -> "created_at DESC, id ASC";
            case "DEADLINE" -> """
                    CASE
                      WHEN %s THEN 0
                      WHEN deadline_kind = 'OPEN' THEN 1
                      WHEN deadline_kind = 'UNKNOWN' THEN 2
                      ELSE 3
                    END ASC,
                    CASE WHEN %s THEN %s END ASC NULLS LAST,
                    CASE WHEN %s THEN %s END DESC NULLS LAST,
                    created_at DESC,
                    id ASC
                    """.formatted(STILL_VALID, STILL_VALID, END_INSTANT, CLOSED, END_INSTANT);
            default -> throw new IllegalArgumentException("Invalid sort");
        };
    }
}
