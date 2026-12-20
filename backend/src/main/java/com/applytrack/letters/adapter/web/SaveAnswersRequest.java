package com.applytrack.letters.adapter.web;

import java.util.List;

public record SaveAnswersRequest(Long revision, List<AnswerRequest> answers) {
}
