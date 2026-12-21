package com.applytrack.extraction.adapter.parser;

import com.applytrack.files.domain.FileLimits;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFRun;
import org.apache.poi.xwpf.usermodel.XWPFTable;

final class ParserDocumentFixtures {
    static final String PDF_MEDIA = FileLimits.PDF_MEDIA_TYPE;
    static final String DOCX_MEDIA = FileLimits.DOCX_MEDIA_TYPE;

    private ParserDocumentFixtures() {
    }

    static byte[] pdfWithText(String... lines) throws IOException {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
                stream.beginText();
                stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                stream.newLineAtOffset(50, 720);
                for (int i = 0; i < lines.length; i++) {
                    if (i > 0) {
                        stream.newLineAtOffset(0, -16);
                    }
                    stream.showText(lines[i]);
                }
                stream.endText();
            }
            return save(document);
        }
    }

    static byte[] emptyPdf() throws IOException {
        try (PDDocument document = new PDDocument()) {
            document.addPage(new PDPage());
            return save(document);
        }
    }

    static byte[] pdfWithPages(int pages, boolean withText) throws IOException {
        try (PDDocument document = new PDDocument()) {
            for (int i = 0; i < pages; i++) {
                PDPage page = new PDPage();
                document.addPage(page);
                if (withText && i == 0) {
                    try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
                        stream.beginText();
                        stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                        stream.newLineAtOffset(50, 720);
                        stream.showText("page-one");
                        stream.endText();
                    }
                }
            }
            return save(document);
        }
    }

    static byte[] pdfWithRepeatedText(int totalChars) throws IOException {
        try (PDDocument document = new PDDocument()) {
            int remaining = totalChars;
            while (remaining > 0) {
                PDPage page = new PDPage();
                document.addPage(page);
                try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
                    stream.beginText();
                    stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 10);
                    stream.newLineAtOffset(40, 750);
                    for (int line = 0; line < 45 && remaining > 0; line++) {
                        if (line > 0) {
                            stream.newLineAtOffset(0, -14);
                        }
                        int chunk = Math.min(80, remaining);
                        stream.showText("A".repeat(chunk));
                        remaining -= chunk;
                    }
                    stream.endText();
                }
            }
            return save(document);
        }
    }

    static byte[] protectedPdf(String text) throws IOException {
        try (PDDocument document = new PDDocument()) {
            PDPage page = new PDPage();
            document.addPage(page);
            try (PDPageContentStream stream = new PDPageContentStream(document, page)) {
                stream.beginText();
                stream.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                stream.newLineAtOffset(50, 720);
                stream.showText(text);
                stream.endText();
            }
            AccessPermission permission = new AccessPermission();
            StandardProtectionPolicy policy = new StandardProtectionPolicy("owner-fixture", "user-fixture", permission);
            policy.setEncryptionKeyLength(128);
            document.protect(policy);
            return save(document);
        }
    }

    static byte[] corruptPdf() {
        return "%PDF-1.4\n1 0 obj<<>>endobj\ntruncated".getBytes(StandardCharsets.US_ASCII);
    }

    static byte[] docxParagraphs(String... paragraphs) throws IOException {
        try (XWPFDocument document = new XWPFDocument()) {
            for (String paragraph : paragraphs) {
                XWPFParagraph created = document.createParagraph();
                created.createRun().setText(paragraph);
            }
            return save(document);
        }
    }

    static byte[] docxWithTableAndOrder() throws IOException {
        try (XWPFDocument document = new XWPFDocument()) {
            document.createParagraph().createRun().setText("before-table");
            XWPFTable table = document.createTable(1, 2);
            table.getRow(0).getCell(0).setText("cell-left");
            table.getRow(0).getCell(1).setText("cell-right");
            document.createParagraph().createRun().setText("after-table");
            return save(document);
        }
    }

    static byte[] koreanDocx() throws IOException {
        return docxParagraphs("안녕하세요", "이력서 본문");
    }

    static byte[] docxWithBreaksAndSpaces() throws IOException {
        try (XWPFDocument document = new XWPFDocument()) {
            XWPFParagraph paragraph = document.createParagraph();
            XWPFRun run = paragraph.createRun();
            run.setText("left");
            run.addTab();
            run.setText("  right");
            run.addBreak();
            run.setText("next");
            return save(document);
        }
    }

    static byte[] nestedTableDocx(int depth) throws IOException {
        return minimalDocx(nestedTableXml(1, depth));
    }

    private static String nestedTableXml(int current, int depth) {
        StringBuilder xml = new StringBuilder();
        xml.append("<w:tbl><w:tr><w:tc>");
        xml.append("<w:p><w:r><w:t>d").append(current).append("</w:t></w:r></w:p>");
        if (current < depth) {
            xml.append(nestedTableXml(current + 1, depth));
        }
        xml.append("<w:p/>");
        xml.append("</w:tc></w:tr></w:tbl>");
        return xml.toString();
    }

    static byte[] minimalDocx(String bodyInnerXml) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            put(zip, "[Content_Types].xml", """
                    <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                      <Default Extension="xml" ContentType="application/xml"/>
                      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
                    </Types>
                    """);
            put(zip, "_rels/.rels", """
                    <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
                    </Relationships>
                    """);
            put(zip, "word/_rels/document.xml.rels", """
                    <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>
                    """);
            put(zip, "word/document.xml", """
                    <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
                    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                      <w:body>
                    """ + bodyInnerXml + """
                        <w:sectPr/>
                      </w:body>
                    </w:document>
                    """);
        }
        return out.toByteArray();
    }

    private static void put(ZipOutputStream zip, String name, String content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content.getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    static byte[] docxWithLongText(int chars) throws IOException {
        return docxParagraphs("B".repeat(chars));
    }

    static byte[] docxWithEntries(int extraEntries) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out);
                XWPFDocument document = new XWPFDocument()) {
            document.createParagraph().createRun().setText("entries");
            ByteArrayOutputStream docx = new ByteArrayOutputStream();
            document.write(docx);
            copyZip(docx.toByteArray(), zip);
            byte[] extra = new byte[8];
            for (int i = 0; i < extraEntries; i++) {
                zip.putNextEntry(new ZipEntry("word/extra-" + i + ".xml"));
                zip.write(extra);
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }

    static byte[] zipBombDocx(int decompressedBytes) throws IOException {
        ByteArrayOutputStream base = new ByteArrayOutputStream();
        try (XWPFDocument document = new XWPFDocument()) {
            document.createParagraph().createRun().setText("bomb");
            document.write(base);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            copyZip(base.toByteArray(), zip);
            zip.putNextEntry(new ZipEntry("word/bomb.bin"));
            byte[] zeros = new byte[8192];
            int remaining = decompressedBytes;
            while (remaining > 0) {
                int chunk = Math.min(zeros.length, remaining);
                zip.write(zeros, 0, chunk);
                remaining -= chunk;
            }
            zip.closeEntry();
        }
        return out.toByteArray();
    }

    static byte[] unsafeNameDocx() throws IOException {
        ByteArrayOutputStream base = new ByteArrayOutputStream();
        try (XWPFDocument document = new XWPFDocument()) {
            document.createParagraph().createRun().setText("unsafe");
            document.write(base);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            copyZip(base.toByteArray(), zip);
            zip.putNextEntry(new ZipEntry("../evil.xml"));
            zip.write("x".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return out.toByteArray();
    }

    static CloseTrackingStream stream(byte[] content) {
        return new CloseTrackingStream(content);
    }

    private static byte[] save(PDDocument document) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        document.save(out);
        return out.toByteArray();
    }

    private static byte[] save(XWPFDocument document) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        document.write(out);
        return out.toByteArray();
    }

    private static void copyZip(byte[] source, ZipOutputStream target) throws IOException {
        try (java.util.zip.ZipInputStream zip = new java.util.zip.ZipInputStream(new ByteArrayInputStream(source))) {
            ZipEntry entry;
            byte[] buffer = new byte[8192];
            while ((entry = zip.getNextEntry()) != null) {
                target.putNextEntry(new ZipEntry(entry.getName()));
                int read;
                while ((read = zip.read(buffer)) != -1) {
                    target.write(buffer, 0, read);
                }
                target.closeEntry();
            }
        }
    }

    static final class CloseTrackingStream extends InputStream {
        private final ByteArrayInputStream delegate;
        private boolean closed;

        CloseTrackingStream(byte[] content) {
            this.delegate = new ByteArrayInputStream(content);
        }

        boolean closed() {
            return closed;
        }

        @Override
        public int read() {
            return delegate.read();
        }

        @Override
        public int read(byte[] b, int off, int len) {
            return delegate.read(b, off, len);
        }

        @Override
        public void close() {
            closed = true;
            try {
                delegate.close();
            } catch (IOException ignored) {
                // ByteArray streams do not fail on close.
            }
        }
    }
}
