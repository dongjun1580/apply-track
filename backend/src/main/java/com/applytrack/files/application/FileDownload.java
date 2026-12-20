package com.applytrack.files.application;

import java.io.InputStream;

public record FileDownload(FileInfo info, InputStream content) {
}
