package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.files.domain.FileLimits;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LocalDocumentTextParserTests {
    private static final Duration BUDGET = Duration.ofSeconds(30);
    private final LocalDocumentTextParser parser = new LocalDocumentTextParser();

    @Test
    void reportsPinnedEnginesAndRejectsUnsupportedMedia() {
        assertThat(parser.engine(ParserDocumentFixtures.PDF_MEDIA)).isEqualTo("pdfbox-3.0.8");
        assertThat(parser.engine(ParserDocumentFixtures.DOCX_MEDIA)).isEqualTo("poi-6.0.1");
        assertThatThrownBy(() -> parser.engine("image/png"))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("UNSUPPORTED_MEDIA");
        assertThatThrownBy(() -> parser.engine(null))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("UNSUPPORTED_MEDIA");
    }

    @Test
    void extractsStandardFontPdfAndAlwaysWarnsWithoutOcrSuccess() throws Exception {
        ParsedDocument parsed = parser.extract(
                ParserDocumentFixtures.PDF_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.pdfWithText("Hello Apply Track")),
                BUDGET);
        assertThat(parsed.text()).contains("Hello Apply Track");
        assertThat(parsed.pageCount()).isEqualTo(1);
        assertThat(parsed.warnings()).containsExactly("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");
        assertThat(parsed.warnings()).doesNotContain("OCR_SUCCEEDED", "OCR_PERFORMED");
    }

    @Test
    void extractsDocxParagraphsTablesNestedOrderAndKorean() throws Exception {
        ParsedDocument paragraphs = parser.extract(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.docxParagraphs("first", "second")),
                BUDGET);
        assertThat(paragraphs.text()).contains("first", "second");
        assertThat(paragraphs.text().indexOf("first")).isLessThan(paragraphs.text().indexOf("second"));
        assertThat(paragraphs.pageCount()).isNull();
        assertThat(paragraphs.warnings()).containsExactly("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");

        ParsedDocument table = parser.extract(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.docxWithTableAndOrder()),
                BUDGET);
        assertThat(table.text().indexOf("before-table")).isLessThan(table.text().indexOf("cell-left"));
        assertThat(table.text().indexOf("cell-left")).isLessThan(table.text().indexOf("cell-right"));
        assertThat(table.text().indexOf("cell-right")).isLessThan(table.text().indexOf("after-table"));

        ParsedDocument nested = parser.extract(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.nestedTableDocx(2)),
                BUDGET);
        assertThat(nested.text()).contains("d1", "d2");

        ParsedDocument korean = parser.extract(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.koreanDocx()),
                BUDGET);
        assertThat(korean.text()).contains("안녕하세요", "이력서 본문");
    }

    @Test
    void preservesSpacesAndNormalizesBreaksWhileRejectingControls() throws Exception {
        ParsedDocument pdf = parser.extract(
                ParserDocumentFixtures.PDF_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.pdfWithText("A  B", "C")),
                BUDGET);
        assertThat(pdf.text()).contains("A  B");
        assertThat(pdf.text()).doesNotContain("\r");

        ParsedDocument docx = parser.extract(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.stream(ParserDocumentFixtures.docxWithBreaksAndSpaces()),
                BUDGET);
        assertThat(docx.text()).contains("left");
        assertThat(docx.text()).contains("  right");
        assertThat(docx.text()).contains("\t");
        assertThat(docx.text()).contains("\n");
        assertThat(docx.text()).doesNotContain("\r");

        ParserTimeBudget budget = ParserTimeBudget.start(BUDGET);
        BoundedExtractedText sink = new BoundedExtractedText(budget);
        sink.append("keep  space\r\nand\ttab");
        assertThat(sink.finish()).isEqualTo("keep  space\nand\ttab");

        BoundedExtractedText nul = new BoundedExtractedText(ParserTimeBudget.start(BUDGET));
        assertThatThrownBy(() -> nul.append("bad\u0000text"))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");

        BoundedExtractedText unpaired = new BoundedExtractedText(ParserTimeBudget.start(BUDGET));
        unpaired.append(String.valueOf('\uD83D'));
        assertThatThrownBy(unpaired::finish)
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");
    }

    @Test
    void failsEmptyCorruptProtectedAndBlankDocuments() throws Exception {
        assertCode(ParserDocumentFixtures.PDF_MEDIA, ParserDocumentFixtures.emptyPdf(), "NO_EXTRACTABLE_TEXT");
        assertCode(ParserDocumentFixtures.PDF_MEDIA, ParserDocumentFixtures.corruptPdf(), "PARSE_FAILED");
        assertCode(ParserDocumentFixtures.PDF_MEDIA, ParserDocumentFixtures.protectedPdf("secret"), "PDF_PROTECTED");
        assertCode(ParserDocumentFixtures.DOCX_MEDIA, ParserDocumentFixtures.docxParagraphs("   "), "NO_EXTRACTABLE_TEXT");
        assertCode(ParserDocumentFixtures.DOCX_MEDIA, "not-a-docx".getBytes(), "PARSE_FAILED");
    }

    @Test
    void enforcesInputPageTextAndDocxZipLimits() throws Exception {
        byte[] tooLarge = new byte[(int) FileLimits.MAX_BYTES + 1];
        tooLarge[0] = '%';
        tooLarge[1] = 'P';
        tooLarge[2] = 'D';
        tooLarge[3] = 'F';
        assertCode(ParserDocumentFixtures.PDF_MEDIA, tooLarge, "LIMIT_EXCEEDED");

        assertCode(
                ParserDocumentFixtures.PDF_MEDIA,
                ParserDocumentFixtures.pdfWithPages(101, true),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.PDF_MEDIA,
                ParserDocumentFixtures.pdfWithRepeatedText(100_001),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.docxWithLongText(100_001),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.nestedTableDocx(11),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.docxWithEntries(FileLimits.MAX_DOCX_ENTRIES),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.zipBombDocx((int) FileLimits.MAX_DOCX_DECOMPRESSED_BYTES + 1),
                "LIMIT_EXCEEDED");
        assertCode(
                ParserDocumentFixtures.DOCX_MEDIA,
                ParserDocumentFixtures.unsafeNameDocx(),
                "PARSE_FAILED");
    }

    @Test
    void closesStreamsOnSuccessUnsupportedNullAndFailurePaths() throws Exception {
        ParserDocumentFixtures.CloseTrackingStream pdf =
                ParserDocumentFixtures.stream(ParserDocumentFixtures.pdfWithText("close-me"));
        parser.extract(ParserDocumentFixtures.PDF_MEDIA, pdf, BUDGET);
        assertThat(pdf.closed()).isTrue();

        ParserDocumentFixtures.CloseTrackingStream unsupported =
                ParserDocumentFixtures.stream(ParserDocumentFixtures.pdfWithText("close-me"));
        assertThatThrownBy(() -> parser.extract("image/png", unsupported, BUDGET))
                .isInstanceOf(ParserFailure.class);
        assertThat(unsupported.closed()).isTrue();

        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.PDF_MEDIA, null, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");

        ParserDocumentFixtures.CloseTrackingStream corrupt =
                ParserDocumentFixtures.stream(ParserDocumentFixtures.corruptPdf());
        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.PDF_MEDIA, corrupt, BUDGET))
                .isInstanceOf(ParserFailure.class);
        assertThat(corrupt.closed()).isTrue();

        ParserDocumentFixtures.CloseTrackingStream limited =
                ParserDocumentFixtures.stream(new byte[(int) FileLimits.MAX_BYTES + 1]);
        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.PDF_MEDIA, limited, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("LIMIT_EXCEEDED");
        assertThat(limited.closed()).isTrue();
    }

    @Test
    void timesOutOnExpiredTinyBudgetAndKeepsStreamClosed() throws Exception {
        ParserDocumentFixtures.CloseTrackingStream stream =
                ParserDocumentFixtures.stream(ParserDocumentFixtures.pdfWithText("late"));
        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.PDF_MEDIA, stream, Duration.ZERO))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("TIMEOUT");
        assertThat(stream.closed()).isTrue();

        ParserDocumentFixtures.CloseTrackingStream tiny =
                ParserDocumentFixtures.stream(ParserDocumentFixtures.docxParagraphs("late"));
        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.DOCX_MEDIA, tiny, Duration.ofNanos(1)))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("TIMEOUT");
        assertThat(tiny.closed()).isTrue();
    }

    @Test
    void readFailureStillClosesStream() {
        FailingReadStream failing = new FailingReadStream();
        assertThatThrownBy(() -> parser.extract(ParserDocumentFixtures.PDF_MEDIA, failing, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");
        assertThat(failing.closed()).isTrue();
    }

    private static final class FailingReadStream extends InputStream {
        private boolean closed;

        boolean closed() {
            return closed;
        }

        @Override
        public int read() throws IOException {
            throw new IOException("synthetic-read-failure");
        }

        @Override
        public void close() {
            closed = true;
        }
    }

    private void assertCode(String mediaType, byte[] content, String code) {
        ParserDocumentFixtures.CloseTrackingStream stream = ParserDocumentFixtures.stream(content);
        assertThatThrownBy(() -> parser.extract(mediaType, stream, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo(code);
        assertThat(stream.closed()).isTrue();
        assertThat(List.of(
                "PDF_PROTECTED", "NO_EXTRACTABLE_TEXT", "LIMIT_EXCEEDED",
                "PARSE_FAILED", "TIMEOUT", "UNSUPPORTED_MEDIA")).contains(code);
    }
}
