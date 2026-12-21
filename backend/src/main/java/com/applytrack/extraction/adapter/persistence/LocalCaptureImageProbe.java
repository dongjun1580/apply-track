package com.applytrack.extraction.adapter.persistence;

import com.applytrack.extraction.application.CaptureImageProbe;
import com.applytrack.files.application.FileDownload;
import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileOperations;
import java.io.IOException;
import java.util.Iterator;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.stereotype.Component;

@Component
public class LocalCaptureImageProbe implements CaptureImageProbe {
    private final FileOperations files;

    public LocalCaptureImageProbe(FileOperations files) {
        this.files = files;
    }

    public Optional<ImageSize> probe(UUID owner, UUID fileId) {
        FileDownload download = null;
        ImageReader reader = null;
        try {
            download = files.download(owner, fileId);
            try (MemoryCacheImageInputStream input = new MemoryCacheImageInputStream(download.content())) {
                Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
                if (!readers.hasNext()) {
                    return Optional.empty();
                }
                reader = readers.next();
                while (readers.hasNext()) {
                    readers.next().dispose();
                }
                reader.setInput(input, true, true);
                return Optional.of(new ImageSize(reader.getWidth(0), reader.getHeight(0)));
            }
        } catch (IOException | RuntimeException ignored) {
            return Optional.empty();
        } finally {
            if (reader != null) {
                reader.dispose();
            }
            closeQuietly(download);
        }
    }

    private static void closeQuietly(FileDownload download) {
        if (download == null || download.content() == null) {
            return;
        }
        try {
            download.content().close();
        } catch (IOException ignored) {
            // Probe only inspects headers and always closes the source stream.
        }
    }
}
