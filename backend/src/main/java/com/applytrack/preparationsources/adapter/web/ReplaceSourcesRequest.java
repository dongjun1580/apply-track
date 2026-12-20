package com.applytrack.preparationsources.adapter.web;

import java.util.List;

public record ReplaceSourcesRequest(Long revision, List<SourceChoiceRequest> sources) {
}
