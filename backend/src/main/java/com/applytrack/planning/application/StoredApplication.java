package com.applytrack.planning.application;

import java.util.UUID;

public record StoredApplication(UUID applicationId, UUID ownerId, String submissionStatus) {
}
