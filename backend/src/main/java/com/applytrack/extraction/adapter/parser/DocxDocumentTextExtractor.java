package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.IRunElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.apache.xmlbeans.XmlCursor;
import org.openxmlformats.schemas.wordprocessingml.x2006.main.CTR;

final class DocxDocumentTextExtractor {
    private static final int MAX_TABLE_DEPTH = 10;
    private static final List<String> WARNINGS = List.of("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");

    private DocxDocumentTextExtractor() {
    }

    static ParsedDocument extract(byte[] content, ParserTimeBudget budget) {
        budget.check();
        DocxZipBounds.reinspect(content, budget);
        XWPFDocument document = null;
        try (ByteArrayInputStream input = new ByteArrayInputStream(content)) {
            document = new XWPFDocument(input);
            budget.check();
            BoundedExtractedText sink = new BoundedExtractedText(budget);
            extractElements(document.getBodyElements(), 0, sink, budget);
            String text = sink.finish();
            return new ParsedDocument(text, null, WARNINGS);
        } catch (ParserFailure failure) {
            throw failure;
        } catch (IOException | RuntimeException error) {
            throw mapPoiFailure(error);
        } finally {
            closeQuietly(document);
        }
    }

    private static ParserFailure mapPoiFailure(Exception error) {
        String type = error.getClass().getName();
        if (type.contains("Zip bomb") || type.contains("RecordFormat") || type.contains("NotOfficeXmlFile")) {
            return new ParserFailure(type.contains("NotOfficeXmlFile") ? "PARSE_FAILED" : "LIMIT_EXCEEDED");
        }
        Throwable current = error;
        while (current != null) {
            String name = current.getClass().getName();
            if (name.contains("ZipBomb") || name.endsWith("RecordFormatException")) {
                return new ParserFailure("LIMIT_EXCEEDED");
            }
            current = current.getCause();
        }
        return new ParserFailure("PARSE_FAILED");
    }

    private static void extractElements(
            List<IBodyElement> elements, int tableDepth, BoundedExtractedText sink, ParserTimeBudget budget) {
        if (elements == null) {
            return;
        }
        for (IBodyElement element : elements) {
            budget.check();
            if (element instanceof XWPFParagraph paragraph) {
                extractParagraph(paragraph, sink, budget);
            } else if (element instanceof XWPFTable table) {
                extractTable(table, tableDepth + 1, sink, budget);
            }
        }
    }

    private static void extractParagraph(XWPFParagraph paragraph, BoundedExtractedText sink, ParserTimeBudget budget) {
        for (IRunElement runElement : paragraph.getIRuns()) {
            budget.check();
            if (runElement instanceof XWPFRun run) {
                appendRun(run, sink, budget);
            }
        }
        sink.append('\n');
    }

    private static void appendRun(XWPFRun run, BoundedExtractedText sink, ParserTimeBudget budget) {
        CTR ctr = run.getCTR();
        if (ctr == null) {
            return;
        }
        XmlCursor cursor = ctr.newCursor();
        try {
            if (!cursor.toFirstChild()) {
                return;
            }
            do {
                budget.check();
                if (cursor.getName() == null) {
                    continue;
                }
                String local = cursor.getName().getLocalPart();
                switch (local) {
                    case "t" -> appendCursorText(cursor, sink, budget);
                    case "tab" -> sink.append('\t');
                    case "br", "cr" -> sink.append('\n');
                    case "noBreakHyphen" -> sink.append('-');
                    default -> {
                        // Skip drawing, object, instrText and other non-text nodes. No external execution.
                    }
                }
            } while (cursor.toNextSibling());
        } finally {
            cursor.dispose();
        }
    }

    private static void appendCursorText(XmlCursor cursor, BoundedExtractedText sink, ParserTimeBudget budget) {
        String value = cursor.getTextValue();
        if (value == null || value.isEmpty()) {
            return;
        }
        int offset = 0;
        while (offset < value.length()) {
            budget.check();
            int end = Math.min(value.length(), offset + 1024);
            sink.append(value.substring(offset, end));
            offset = end;
        }
    }

    private static void extractTable(
            XWPFTable table, int depth, BoundedExtractedText sink, ParserTimeBudget budget) {
        if (depth > MAX_TABLE_DEPTH) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
        for (XWPFTableRow row : table.getRows()) {
            budget.check();
            for (XWPFTableCell cell : row.getTableCells()) {
                budget.check();
                extractElements(cell.getBodyElements(), depth, sink, budget);
            }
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
}
