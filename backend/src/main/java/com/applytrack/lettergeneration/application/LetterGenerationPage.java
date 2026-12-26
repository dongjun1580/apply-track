package com.applytrack.lettergeneration.application;

import java.util.List;

public record LetterGenerationPage<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
}
