package com.applytrack.applications.application;

public record ApplicationTrashQuery(int page, int size) {
    public ApplicationTrashQuery {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Invalid trash query");
        }
    }
}
