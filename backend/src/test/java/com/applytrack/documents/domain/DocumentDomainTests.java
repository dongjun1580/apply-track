package com.applytrack.documents.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.applytrack.documents.application.DocumentFailure;
import com.applytrack.documents.application.SubmitDocumentInput;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class DocumentDomainTests {
    @Test
    void titleAndKindNormalizeAndRejectInvalidValues() {
        assertThat(DocumentTitle.normalize("  기본 이력서  ")).isEqualTo("기본 이력서");
        assertThat(DocumentKind.parse("COVER_LETTER")).isEqualTo(DocumentKind.COVER_LETTER);
        assertThatThrownBy(() -> DocumentTitle.normalize("   ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> DocumentTitle.normalize("a".repeat(201))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> DocumentKind.parse("resume")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> AcceptedDocumentMedia.requireAccepted("image/png"))
                .isInstanceOf(IllegalArgumentException.class);
        AcceptedDocumentMedia.requireAccepted(AcceptedDocumentMedia.PDF);
        AcceptedDocumentMedia.requireAccepted(AcceptedDocumentMedia.DOCX);
    }

    @Test
    void fingerprintsChangeWhenNormalizedInputsChange() {
        UUID file = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID otherFile = UUID.fromString("22222222-2222-2222-2222-222222222222");
        UUID application = UUID.fromString("33333333-3333-3333-3333-333333333333");
        UUID version = UUID.fromString("44444444-4444-4444-4444-444444444444");

        String created = DocumentFingerprints.creation(DocumentKind.RESUME, "기본 이력서", file);
        assertThat(created).hasSize(64).matches("^[0-9a-f]{64}$");
        assertThat(DocumentFingerprints.creation(DocumentKind.RESUME, "기본 이력서", file)).isEqualTo(created);
        assertThat(DocumentFingerprints.creation(DocumentKind.COVER_LETTER, "기본 이력서", file)).isNotEqualTo(created);
        assertThat(DocumentFingerprints.creation(DocumentKind.RESUME, "다른 이름", file)).isNotEqualTo(created);
        assertThat(DocumentFingerprints.creation(DocumentKind.RESUME, "기본 이력서", otherFile)).isNotEqualTo(created);

        String submitted = DocumentFingerprints.submitted(application, DocumentKind.RESUME, version, null);
        assertThat(submitted).hasSize(64);
        assertThat(DocumentFingerprints.submitted(application, DocumentKind.RESUME, version, null)).isEqualTo(submitted);
        assertThat(DocumentFingerprints.submitted(application, DocumentKind.RESUME, null, file)).isNotEqualTo(submitted);
        assertThatThrownBy(() -> DocumentFingerprints.submitted(application, DocumentKind.RESUME, version, file))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void fileFingerprintsStayByteCompatibleAndLetterFingerprintUsesDistinctTag() throws Exception {
        UUID file = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID application = UUID.fromString("33333333-3333-3333-3333-333333333333");
        UUID version = UUID.fromString("44444444-4444-4444-4444-444444444444");
        UUID letter = UUID.fromString("55555555-5555-5555-5555-555555555555");

        String versionFingerprint = DocumentFingerprints.submitted(application, DocumentKind.COVER_LETTER, version, null);
        String fileFingerprint = DocumentFingerprints.submitted(application, DocumentKind.COVER_LETTER, null, file);
        assertThat(versionFingerprint).isEqualTo(legacyFingerprint(
                application.toString(), "COVER_LETTER", "VERSION", version.toString()));
        assertThat(fileFingerprint).isEqualTo(legacyFingerprint(
                application.toString(), "COVER_LETTER", "FILE", file.toString()));
        assertThat(DocumentFingerprints.submitted(application, DocumentKind.COVER_LETTER, version, null, null))
                .isEqualTo(versionFingerprint);
        assertThat(DocumentFingerprints.submitted(application, DocumentKind.COVER_LETTER, null, file, null))
                .isEqualTo(fileFingerprint);

        String letterFingerprint = DocumentFingerprints.submitted(
                application, DocumentKind.COVER_LETTER, null, null, letter);
        assertThat(letterFingerprint).isEqualTo(legacyFingerprint(
                application.toString(), "COVER_LETTER", "LETTER", letter.toString()));
        assertThat(letterFingerprint).isNotEqualTo(versionFingerprint).isNotEqualTo(fileFingerprint);
        assertThat(DocumentFingerprints.submitted(application, DocumentKind.COVER_LETTER, null, null, version))
                .isNotEqualTo(versionFingerprint);
        assertThatThrownBy(() -> DocumentFingerprints.submitted(
                application, DocumentKind.COVER_LETTER, version, null, letter))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void submitInputKeepsFourArgFileSourcesAndRequiresExactlyOneLetterSource() {
        UUID request = UUID.fromString("66666666-6666-6666-6666-666666666666");
        UUID version = UUID.fromString("44444444-4444-4444-4444-444444444444");
        UUID file = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID letter = UUID.fromString("55555555-5555-5555-5555-555555555555");

        var fileInput = new SubmitDocumentInput(request, "COVER_LETTER", null, file);
        assertThat(fileInput.letterVersionId()).isNull();
        assertThat(fileInput.usesLetterVersion()).isFalse();

        var letterInput = new SubmitDocumentInput(request, "COVER_LETTER", null, null, letter);
        assertThat(letterInput.usesLetterVersion()).isTrue();
        assertThat(letterInput.fingerprint(UUID.fromString("33333333-3333-3333-3333-333333333333")))
                .isEqualTo(DocumentFingerprints.submitted(
                        UUID.fromString("33333333-3333-3333-3333-333333333333"),
                        DocumentKind.COVER_LETTER,
                        null,
                        null,
                        letter));

        assertThatThrownBy(() -> new SubmitDocumentInput(request, "COVER_LETTER", version, file, letter))
                .isInstanceOf(DocumentFailure.Invalid.class);
        assertThatThrownBy(() -> new SubmitDocumentInput(request, "COVER_LETTER", null, null, null))
                .isInstanceOf(DocumentFailure.Invalid.class);
        assertThatThrownBy(() -> new SubmitDocumentInput(request, "RESUME", null, null, letter))
                .isInstanceOf(DocumentFailure.Invalid.class);
    }

    @Test
    void hiddenTitleUsesOriginalNameAndCapsLength() {
        assertThat(DocumentTitle.fromOriginalName("  resume.pdf  ")).isEqualTo("resume.pdf");
        assertThat(DocumentTitle.fromOriginalName("n".repeat(220))).hasSize(200);
    }

    private static String legacyFingerprint(String... values) throws Exception {
        var bytes = new ByteArrayOutputStream();
        var out = new DataOutputStream(bytes);
        for (String value : values) {
            byte[] utf8 = value.getBytes(StandardCharsets.UTF_8);
            out.writeInt(utf8.length);
            out.write(utf8);
        }
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
    }
}
