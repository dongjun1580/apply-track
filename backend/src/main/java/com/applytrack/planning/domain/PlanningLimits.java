package com.applytrack.planning.domain;

public final class PlanningLimits {
    public static final int MAX_PAGE_SIZE = 100;
    public static final int MAX_UPCOMING_SIZE = 20;
    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int DEFAULT_UPCOMING_SIZE = 5;
    public static final int MAX_REQUEST_BYTES = 1024 * 1024;
    public static final int MAX_TITLE_LENGTH = 200;
    public static final int MAX_NOTES_LENGTH = 4000;
    public static final int MAX_DETAIL_LENGTH = 2000;
    public static final String TIME_ZONE = "Asia/Seoul";

    private PlanningLimits() {
    }
}
