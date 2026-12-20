package com.applytrack.applications.adapter.persistence;

final class ApplicationTrashSql {
    static final String SUMMARY_COLUMNS = """
            id, company_name, posting_title, submission_status, submitted_on, revision, trashed_at
            """;

    private static final String WHERE = "owner_id = :owner AND trashed_at IS NOT NULL";

    private ApplicationTrashSql() {
    }

    static String countSql() {
        return "SELECT COUNT(*) FROM job_application WHERE " + WHERE;
    }

    static String pageSql() {
        return "SELECT " + SUMMARY_COLUMNS + " FROM job_application WHERE " + WHERE
                + " ORDER BY trashed_at DESC, id ASC LIMIT :size OFFSET :offset";
    }
}
