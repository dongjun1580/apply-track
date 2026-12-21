package com.applytrack.planning.adapter.web;

public record UpdateTaskRequest(Long revision, String title, String linkUrl, String notes, String status) {
}
