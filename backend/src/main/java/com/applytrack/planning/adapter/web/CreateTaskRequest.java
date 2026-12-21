package com.applytrack.planning.adapter.web;

import java.util.UUID;

public record CreateTaskRequest(UUID requestId, String title, String linkUrl, String notes, String status) {
}
