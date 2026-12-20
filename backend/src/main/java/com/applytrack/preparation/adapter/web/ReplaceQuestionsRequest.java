package com.applytrack.preparation.adapter.web;

import java.util.List;

public record ReplaceQuestionsRequest(Long revision, List<QuestionRequest> questions) {
}
