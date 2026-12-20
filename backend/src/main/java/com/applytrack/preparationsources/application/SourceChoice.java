package com.applytrack.preparationsources.application;

import com.applytrack.preparationsources.domain.SourceKind;
import java.util.UUID;

public record SourceChoice(String kind, UUID documentVersionId) {
    public SourceChoice {
        if (documentVersionId == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        try {
            kind = SourceKind.parse(kind).name();
        } catch (IllegalArgumentException error) {
            throw new SourceSelectionFailure.Invalid();
        }
    }
}
