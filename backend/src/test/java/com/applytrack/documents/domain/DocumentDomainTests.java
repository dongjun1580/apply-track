package com.applytrack.documents.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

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
    void hiddenTitleUsesOriginalNameAndCapsLength() {
        assertThat(DocumentTitle.fromOriginalName("  resume.pdf  ")).isEqualTo("resume.pdf");
        assertThat(DocumentTitle.fromOriginalName("n".repeat(220))).hasSize(200);
    }
}
