package com.applytrack.applications.adapter.web;

import java.time.LocalDate;

public record SubmissionConfirmation(LocalDate submittedOn, Long revision) {
}
