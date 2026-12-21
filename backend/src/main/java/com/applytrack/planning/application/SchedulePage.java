package com.applytrack.planning.application;

import java.util.List;

public record SchedulePage(List<ScheduleView> items, int page, int size, long totalElements, int totalPages) {
}
