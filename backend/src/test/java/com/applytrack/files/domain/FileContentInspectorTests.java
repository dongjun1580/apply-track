package com.applytrack.files.domain;

import com.applytrack.files.FileFixtures;
import java.io.ByteArrayInputStream;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FileContentInspectorTests {
    @Test
    void acceptsPdfHeaderAndSafeName() throws Exception {
        String name = OriginalFileName.requireSafe("이력서.pdf");
        assertThat(OriginalFileName.requireSupportedExtension(name)).isEqualTo(FileKind.PDF);
        byte[] pdf = FileFixtures.pdf();
        var hashed = FileContentInspector.readAndHash(new ByteArrayInputStream(pdf));
        assertThat(hashed.size()).isEqualTo(pdf.length);
        assertThat(hashed.sha256()).hasSize(64);
        assertThat(FileContentInspector.verifyType(FileKind.PDF, new ByteArrayInputStream(pdf), hashed))
                .isEqualTo(FileKind.PDF);
    }

    @Test
    void acceptsBoundedDocxStructureWithoutTrustingDeclaredType() throws Exception {
        byte[] docx = FileFixtures.docx();
        var hashed = FileContentInspector.readAndHash(new ByteArrayInputStream(docx));
        assertThat(FileContentInspector.verifyType(FileKind.DOCX, new ByteArrayInputStream(docx), hashed))
                .isEqualTo(FileKind.DOCX);
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.PDF, new ByteArrayInputStream(docx), hashed))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("UNSUPPORTED_FILE");
    }

    @Test
    void rejectsEmptyUnsafeNamesAndUnsupportedExtensions() {
        assertThatThrownBy(() -> FileContentInspector.readAndHash(new ByteArrayInputStream(new byte[0])))
                .hasMessage("INVALID_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSafe("resume\r\n.pdf")).hasMessage("INVALID_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSafe("../resume.pdf")).hasMessage("INVALID_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSafe("folder/resume.pdf")).hasMessage("INVALID_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSafe("")).hasMessage("INVALID_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSupportedExtension("notes.txt")).hasMessage("UNSUPPORTED_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSupportedExtension("capture.webp")).hasMessage("UNSUPPORTED_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSupportedExtension("capture.gif")).hasMessage("UNSUPPORTED_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSupportedExtension(".png")).hasMessage("UNSUPPORTED_FILE");
        assertThatThrownBy(() -> OriginalFileName.requireSupportedExtension(".jpeg")).hasMessage("UNSUPPORTED_FILE");
    }

    @Test
    void acceptsRealPngAndJpegIncludingJpegExtension() throws Exception {
        byte[] png = FileFixtures.png();
        var pngHash = FileContentInspector.readAndHash(new ByteArrayInputStream(png));
        assertThat(OriginalFileName.requireSupportedExtension("문항.PNG")).isEqualTo(FileKind.PNG);
        assertThat(FileContentInspector.verifyType(FileKind.PNG, new ByteArrayInputStream(png), pngHash))
                .isEqualTo(FileKind.PNG);
        assertThat(pngHash.size()).isEqualTo(png.length);
        assertThat(FileKind.PNG.mediaType()).isEqualTo("image/png");

        byte[] jpeg = FileFixtures.jpeg();
        var jpegHash = FileContentInspector.readAndHash(new ByteArrayInputStream(jpeg));
        assertThat(OriginalFileName.requireSupportedExtension("문항.jpg")).isEqualTo(FileKind.JPEG);
        assertThat(OriginalFileName.requireSupportedExtension("문항.jpeg")).isEqualTo(FileKind.JPEG);
        assertThat(FileContentInspector.verifyType(FileKind.JPEG, new ByteArrayInputStream(jpeg), jpegHash))
                .isEqualTo(FileKind.JPEG);
        assertThat(jpegHash.sha256()).hasSize(64);
        assertThat(FileKind.JPEG.mediaType()).isEqualTo("image/jpeg");
    }

    @Test
    void rejectsMismatchedHeaderOnlyMalformedTruncatedAndHugeImages() throws Exception {
        byte[] png = FileFixtures.png();
        var pngHash = FileContentInspector.readAndHash(new ByteArrayInputStream(png));
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.JPEG, new ByteArrayInputStream(png), pngHash))
                .hasMessage("UNSUPPORTED_FILE");
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.PDF, new ByteArrayInputStream(png), pngHash))
                .hasMessage("UNSUPPORTED_FILE");

        byte[] jpeg = FileFixtures.jpeg();
        var jpegHash = FileContentInspector.readAndHash(new ByteArrayInputStream(jpeg));
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.PNG, new ByteArrayInputStream(jpeg), jpegHash))
                .hasMessage("UNSUPPORTED_FILE");

        assertUnsupported(FileKind.PNG, FileFixtures.pngSignatureOnly());
        assertUnsupported(FileKind.JPEG, FileFixtures.jpegSignatureOnly());
        assertUnsupported(FileKind.PNG, FileFixtures.malformedPng());
        assertUnsupported(FileKind.PNG, FileFixtures.truncatedPng());
        assertUnsupported(FileKind.JPEG, FileFixtures.truncatedJpeg());

        byte[] hugePng = FileFixtures.pngWithClaimedSize(30_001, 1);
        assertThat(hugePng.length).isLessThan(128);
        assertUnsupported(FileKind.PNG, hugePng);

        byte[] hugePixels = FileFixtures.pngWithClaimedSize(10_000, 4_001);
        assertThat((long) 10_000 * 4_001).isGreaterThan(FileLimits.MAX_IMAGE_PIXELS);
        assertUnsupported(FileKind.PNG, hugePixels);

        byte[] hugeJpeg = FileFixtures.jpegWithClaimedSize(30_001, 1);
        assertUnsupported(FileKind.JPEG, hugeJpeg);
    }

    private static void assertUnsupported(FileKind expected, byte[] content) throws Exception {
        var hashed = FileContentInspector.readAndHash(new ByteArrayInputStream(content));
        assertThatThrownBy(() -> FileContentInspector.verifyType(expected, new ByteArrayInputStream(content), hashed))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("UNSUPPORTED_FILE");
    }

    @Test
    void rejectsOversizedContentAndBrokenDocxBounds() throws Exception {
        byte[] tooLarge = new byte[(int) FileLimits.MAX_BYTES + 1];
        tooLarge[0] = '%';
        assertThatThrownBy(() -> FileContentInspector.readAndHash(new ByteArrayInputStream(tooLarge)))
                .hasMessage("FILE_TOO_LARGE");

        byte[] missingDocument = FileFixtures.incompleteDocx();
        var missingHash = FileContentInspector.readAndHash(new ByteArrayInputStream(missingDocument));
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.DOCX, new ByteArrayInputStream(missingDocument), missingHash))
                .hasMessage("UNSUPPORTED_FILE");

        byte[] tooMany = FileFixtures.docx(FileLimits.MAX_DOCX_ENTRIES, 0);
        var manyHash = FileContentInspector.readAndHash(new ByteArrayInputStream(tooMany));
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.DOCX, new ByteArrayInputStream(tooMany), manyHash))
                .hasMessage("UNSUPPORTED_FILE");

        byte[] bomb = FileFixtures.zipBombDocx((int) FileLimits.MAX_DOCX_DECOMPRESSED_BYTES + 1);
        assertThat(bomb.length).isLessThan((int) FileLimits.MAX_BYTES);
        var bombHash = FileContentInspector.readAndHash(new ByteArrayInputStream(bomb));
        assertThatThrownBy(() -> FileContentInspector.verifyType(
                FileKind.DOCX, new ByteArrayInputStream(bomb), bombHash))
                .hasMessage("UNSUPPORTED_FILE");
    }
}
