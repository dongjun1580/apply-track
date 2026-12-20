package com.applytrack.preparationsources.application;

import com.applytrack.preparationsources.domain.SourceSelectionLimits;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;

public record ReplaceSourcesInput(Long revision, List<SourceChoice> sources) {
    public ReplaceSourcesInput {
        if (revision == null || revision < 0 || sources == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        if (sources.size() > SourceSelectionLimits.MAX_SOURCES) {
            throw new SourceSelectionFailure.Invalid();
        }
        var kinds = new HashSet<String>();
        var normalized = new ArrayList<SourceChoice>(sources.size());
        for (SourceChoice source : sources) {
            if (source == null || !kinds.add(source.kind())) {
                throw new SourceSelectionFailure.Invalid();
            }
            normalized.add(source);
        }
        normalized.sort(Comparator.comparing(SourceChoice::kind));
        sources = List.copyOf(normalized);
    }
}
