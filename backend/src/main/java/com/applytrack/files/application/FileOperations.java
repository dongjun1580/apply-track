package com.applytrack.files.application;

import java.util.UUID;

public interface FileOperations {
    FileInfo upload(UUID ownerId, FileUpload upload);

    FileDownload download(UUID ownerId, UUID fileId);
}
