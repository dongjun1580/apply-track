package com.applytrack.documents.application;

import java.util.List;

public record DocumentPage<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
}
