package com.applytrack.preparation.domain;

import java.util.Set;

public final class CaptureImageMedia {
    public static final String PNG = "image/png";
    public static final String JPEG = "image/jpeg";
    private static final Set<String> ACCEPTED = Set.of(PNG, JPEG);

    private CaptureImageMedia() {
    }

    public static void requireAccepted(String mediaType) {
        if (mediaType == null || !ACCEPTED.contains(mediaType)) {
            throw new IllegalArgumentException("Only PNG and JPEG capture images can be linked");
        }
    }
}
