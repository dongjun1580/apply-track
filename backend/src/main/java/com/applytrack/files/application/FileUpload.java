package com.applytrack.files.application;

import java.io.InputStream;
import java.util.UUID;

public record FileUpload(UUID requestId, String originalName, InputStream content) {
}
