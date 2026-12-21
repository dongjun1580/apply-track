package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.DocumentTextParser;
import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.files.domain.FileLimits;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.logging.Level;
import java.util.logging.Logger;
import org.springframework.stereotype.Component;

@Component
public final class LocalDocumentTextParser implements DocumentTextParser {
    static final String PDF_ENGINE = "pdfbox-3.0.8";
    static final String DOCX_ENGINE = "poi-6.0.1";
    private static final Logger LOG = Logger.getLogger(LocalDocumentTextParser.class.getName());
    private static final int READ_BUFFER = 8192;

    @Override
    public String engine(String mediaType) {
        if (FileLimits.PDF_MEDIA_TYPE.equals(mediaType)) {
            return PDF_ENGINE;
        }
        if (FileLimits.DOCX_MEDIA_TYPE.equals(mediaType)) {
            return DOCX_ENGINE;
        }
        throw new ParserFailure("UNSUPPORTED_MEDIA");
    }

    @Override
    public ParsedDocument extract(String mediaType, InputStream content, Duration budget) {
        ParserFailure failure = null;
        try {
            String engine = engine(mediaType);
            ParserTimeBudget timeBudget = ParserTimeBudget.start(budget);
            if (content == null) {
                throw new ParserFailure("PARSE_FAILED");
            }
            byte[] bytes = readBounded(content, timeBudget);
            timeBudget.check();
            if (PDF_ENGINE.equals(engine)) {
                return PdfDocumentTextExtractor.extract(bytes, timeBudget);
            }
            return DocxDocumentTextExtractor.extract(bytes, timeBudget);
        } catch (ParserFailure error) {
            failure = error;
            throw error;
        } catch (RuntimeException error) {
            failure = new ParserFailure("PARSE_FAILED");
            throw failure;
        } finally {
            closeQuietly(content);
            if (failure != null) {
                LOG.log(Level.WARNING, "document parser failed code={0}", failure.code());
            }
        }
    }

    private static byte[] readBounded(InputStream content, ParserTimeBudget budget) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[READ_BUFFER];
        long total = 0;
        try {
            int read;
            while ((read = content.read(buffer)) != -1) {
                budget.check();
                if (total + read > FileLimits.MAX_BYTES) {
                    throw new ParserFailure("LIMIT_EXCEEDED");
                }
                out.write(buffer, 0, read);
                total += read;
            }
        } catch (ParserFailure failure) {
            throw failure;
        } catch (IOException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (total == 0) {
            throw new ParserFailure("PARSE_FAILED");
        }
        return out.toByteArray();
    }

    private static void closeQuietly(InputStream content) {
        if (content == null) {
            return;
        }
        try {
            content.close();
        } catch (IOException ignored) {
            // Stream close failures stay unlogged to avoid forwarding SDK or path details.
        }
    }
}
