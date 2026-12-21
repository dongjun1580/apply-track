package com.applytrack.progress.application;

import java.util.List;

public record StagePage(List<StageView> items, int page, int size, long totalElements, int totalPages) {
}
