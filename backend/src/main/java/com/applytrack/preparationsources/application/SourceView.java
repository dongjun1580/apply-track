package com.applytrack.preparationsources.application;

import com.applytrack.files.application.FileInfo;
import java.util.UUID;

public record SourceView(String kind, UUID documentId, UUID documentVersionId, int versionNo,
                         String documentTitle, boolean inLibrary, FileInfo file) {
}
