package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record GenerationBudgetReservation(UUID id, UUID jobId, long reservedMicros) {
}
