package com.applytrack.planning.application;

import java.util.List;

public record TaskPage(List<TaskView> items, int page, int size, long totalElements, int totalPages) {
}
