package com.applytrack.files.application;

public record IncomingFile(String token, long size, String sha256, byte[] prefix, int prefixLength) {
}
