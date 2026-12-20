package com.applytrack.files.application;

import java.time.Instant;
import java.util.UUID;

public record FileInfo(UUID id, String originalName, String mediaType, long size, Instant createdAt) {}
