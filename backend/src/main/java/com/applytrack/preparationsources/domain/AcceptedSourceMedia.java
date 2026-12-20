package com.applytrack.preparationsources.domain;

import java.util.Set;

public final class AcceptedSourceMedia {
    public static final String PDF = "application/pdf";
    public static final String DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    private static final Set<String> ACCEPTED = Set.of(PDF, DOCX);

    private AcceptedSourceMedia() {
    }

    public static void requireAccepted(String mediaType) {
        if (mediaType == null || !ACCEPTED.contains(mediaType)) {
            throw new IllegalArgumentException("Only PDF and DOCX files can be selected");
        }
    }
}
