package com.applytrack.progress.adapter.web;

public record UpdateStageRequest(Long revision, String kind, String title, String result) {
}
