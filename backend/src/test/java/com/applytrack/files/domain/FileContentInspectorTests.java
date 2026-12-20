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
    void acceptsBoundedDocxStructureWithout trustingDeclaredType() throws Exception {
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
