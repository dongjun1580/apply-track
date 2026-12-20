package com.applytrack.preparationsources.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.applytrack.preparationsources.application.ReplaceSourcesInput;
import com.applytrack.preparationsources.application.SourceChoice;
import com.applytrack.preparationsources.application.SourceSelectionFailure;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SourceSelectionDomainTests {
    @Test
    void kindAndMediaRejectUnsupportedValuesAndNormalizeOrder() {
        assertThat(SourceKind.parse("RESUME")).isEqualTo(SourceKind.RESUME);
        assertThat(SourceKind.parse("COVER_LETTER")).isEqualTo(SourceKind.COVER_LETTER);
        assertThatThrownBy(() -> SourceKind.parse("resume")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> SourceKind.parse(null)).isInstanceOf(IllegalArgumentException.class);
        AcceptedSourceMedia.requireAccepted(AcceptedSourceMedia.PDF);
        AcceptedSourceMedia.requireAccepted(AcceptedSourceMedia.DOCX);
        assertThatThrownBy(() -> AcceptedSourceMedia.requireAccepted("image/png"))
                .isInstanceOf(IllegalArgumentException.class);

        var resume = UUID.randomUUID();
        var cover = UUID.randomUUID();
        var input = new ReplaceSourcesInput(0L, List.of(
                new SourceChoice("RESUME", resume),
                new SourceChoice("COVER_LETTER", cover)
        ));
        assertThat(input.sources()).extracting(SourceChoice::kind).containsExactly("COVER_LETTER", "RESUME");
        assertThat(input.sources()).extracting(SourceChoice::documentVersionId).containsExactly(cover, resume);
    }

    @Test
    void replaceInputRejectsNullRevisionDuplicatesAndOverflow() {
        var version = UUID.randomUUID();
        assertThatThrownBy(() -> new ReplaceSourcesInput(null, List.of()))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new ReplaceSourcesInput(-1L, List.of()))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new ReplaceSourcesInput(0L, null))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new SourceChoice("RESUME", null))
                .isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new ReplaceSourcesInput(0L, List.of(
                new SourceChoice("RESUME", version),
                new SourceChoice("RESUME", UUID.randomUUID())
        ))).isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThatThrownBy(() -> new ReplaceSourcesInput(0L, List.of(
                new SourceChoice("RESUME", version),
                new SourceChoice("COVER_LETTER", UUID.randomUUID()),
                new SourceChoice("RESUME", UUID.randomUUID())
        ))).isInstanceOf(SourceSelectionFailure.Invalid.class);
        assertThat(new ReplaceSourcesInput(0L, List.of()).sources()).isEmpty();
    }
}
