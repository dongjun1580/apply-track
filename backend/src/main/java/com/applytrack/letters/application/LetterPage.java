package com.applytrack.letters.application;

import java.util.List;

public record LetterPage<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
}
