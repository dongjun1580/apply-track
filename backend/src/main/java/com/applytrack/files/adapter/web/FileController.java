package com.applytrack.files.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.files.application.FileDownload;
import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileInfo;
import com.applytrack.files.application.FileOperations;
import com.applytrack.files.application.FileUpload;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

@RestController
@RequestMapping("/api/files")
public class FileController {
    private final FileOperations files;
    private final CurrentUser user;

    public FileController(FileOperations files, CurrentUser user) {
        this.files = files;
        this.user = user;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<FileInfo> upload(HttpServletRequest request) {
        UUID ownerId = user.requireUserId();
        var multipart = org.springframework.web.util.WebUtils.getNativeRequest(request, MultipartHttpServletRequest.class);
        if (multipart == null) {
            throw FileFailure.invalidFile();
        }
        UUID requestId = singleRequestId(multipart);
        MultipartFile file = singleFile(multipart);
        try (InputStream content = file.getInputStream()) {
            FileInfo saved = files.upload(ownerId, new FileUpload(requestId, file.getOriginalFilename(), content));
            return ResponseEntity.created(URI.create("/api/files/" + saved.id())).body(saved);
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<StreamingResponseBody> download(@PathVariable UUID id) {
        FileDownload download = files.download(user.requireUserId(), id);
        try {
            FileInfo info = download.info();
            StreamingResponseBody body = output -> {
                try (InputStream content = download.content()) {
                    content.transferTo(output);
                }
            };
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, contentDisposition(info.originalName()))
                    .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                    .header("X-Content-Type-Options", "nosniff")
                    .contentType(MediaType.parseMediaType(info.mediaType()))
                    .contentLength(info.size())
                    .body(body);
        } catch (RuntimeException error) {
            try {
                download.content().close();
            } catch (IOException ignored) {
                // The download stream is closed even if response headers cannot be built.
            }
            throw error;
        }
    }

    private static UUID singleRequestId(MultipartHttpServletRequest multipart) {
        String[] values = multipart.getParameterValues("requestId");
        if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
            throw FileFailure.invalidFile();
        }
        try {
            return UUID.fromString(values[0].trim());
        } catch (IllegalArgumentException error) {
            throw FileFailure.invalidFile();
        }
    }

    private static MultipartFile singleFile(MultipartHttpServletRequest multipart) {
        if (multipart.getFileMap().size() != 1 || !multipart.getFileMap().containsKey("file")) {
            throw FileFailure.invalidFile();
        }
        List<MultipartFile> files = multipart.getFiles("file");
        if (files.size() != 1) {
            throw FileFailure.invalidFile();
        }
        MultipartFile file = files.getFirst();
        if (file == null) {
            throw FileFailure.invalidFile();
        }
        return file;
    }

    static String contentDisposition(String originalName) {
        String ascii = originalName.replaceAll("[^\\x20-\\x7E]", "_").replace("\\", "_").replace("\"", "_");
        String encoded = URLEncoder.encode(originalName, StandardCharsets.UTF_8).replace("+", "%20");
        return "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encoded;
    }
}
