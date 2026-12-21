package com.applytrack.progress.adapter.web;

import java.util.UUID;

public record CreateStageRequest(UUID requestId, String kind, String title, String result) {
}
