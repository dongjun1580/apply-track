package com.applytrack.preparationsources.adapter.web;

import java.util.UUID;

public record SourceChoiceRequest(String kind, UUID documentVersionId) {
}
