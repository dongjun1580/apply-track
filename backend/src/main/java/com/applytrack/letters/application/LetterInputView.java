package com.applytrack.letters.application;

import com.applytrack.files.application.FileInfo;
import java.util.UUID;

public record LetterInputView(
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        FileInfo file
) {
}
