package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import java.io.IOException;
import java.io.Writer;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;

final class PdfDocumentTextExtractor {
    private static final int MAX_PAGES = 100;
    private static final List<String> WARNINGS = List.of("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");

    private PdfDocumentTextExtractor() {
    }

    static ParsedDocument extract(byte[] content, ParserTimeBudget budget) {
        budget.check();
        RandomAccessReadBuffer buffer = null;
        PDDocument document = null;
        try {
            buffer = new RandomAccessReadBuffer(content);
            document = Loader.loadPDF(buffer);
            budget.check();
            if (document.isEncrypted()) {
                throw new ParserFailure("PDF_PROTECTED");
            }
            int pages = document.getNumberOfPages();
            if (pages > MAX_PAGES) {
                throw new ParserFailure("LIMIT_EXCEEDED");
            }
            if (pages < 1) {
                throw new ParserFailure("NO_EXTRACTABLE_TEXT");
            }
            BoundedExtractedText sink = new BoundedExtractedText(budget);
            BoundedPdfTextStripper stripper = new BoundedPdfTextStripper(sink, budget);
            stripper.writeText(document, Writer.nullWriter());
            String text = sink.finish();
            return new ParsedDocument(text, pages, WARNINGS);
        } catch (ParserFailure failure) {
            throw failure;
        } catch (InvalidPasswordException protectedDocument) {
            throw new ParserFailure("PDF_PROTECTED");
        } catch (IOException | RuntimeException error) {
            throw new ParserFailure("PARSE_FAILED");
        } finally {
            closeQuietly(document);
            closeQuietly(buffer);
        }
    }

    private static void closeQuietly(AutoCloseable resource) {
        if (resource == null) {
            return;
        }
        try {
            resource.close();
        } catch (Exception ignored) {
            // Closing must not leak SDK messages or replace the parser result.
        }
    }

    private static final class BoundedPdfTextStripper extends PDFTextStripper {
        private final BoundedExtractedText sink;
        private final ParserTimeBudget budget;

        private BoundedPdfTextStripper(BoundedExtractedText sink, ParserTimeBudget budget) throws IOException {
            this.sink = sink;
            this.budget = budget;
            setLineSeparator("\n");
            setWordSeparator(" ");
            setParagraphStart("");
            setParagraphEnd("\n");
            setPageStart("");
            setPageEnd("\n");
        }

        @Override
        protected void startPage(PDPage page) throws IOException {
            budget.check();
            super.startPage(page);
        }

        @Override
        protected void writeString(String text, List<TextPosition> textPositions) {
            sink.append(text);
        }

        @Override
        protected void writeString(String text) {
            sink.append(text);
        }

        @Override
        protected void writeWordSeparator() {
            sink.append(' ');
        }

        @Override
        protected void writeLineSeparator() {
            sink.append('\n');
        }

        @Override
        protected void writeParagraphSeparator() {
            sink.append('\n');
        }

        @Override
        protected void writeParagraphEnd() {
            sink.append('\n');
        }

        @Override
        protected void writePageEnd() {
            sink.append('\n');
        }
    }
}
