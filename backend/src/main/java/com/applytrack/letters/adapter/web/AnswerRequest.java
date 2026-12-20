package com.applytrack.letters.adapter.web;

import java.util.UUID;

public record AnswerRequest(UUID questionId, String text) {
}
