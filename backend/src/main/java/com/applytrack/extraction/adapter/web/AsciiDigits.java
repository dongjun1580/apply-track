package com.applytrack.extraction.adapter.web;

final class AsciiDigits {
    private AsciiDigits() {
    }

    static boolean isAsciiDigits(String raw) {
        if (raw == null || raw.isEmpty()) {
            return false;
        }
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch < '0' || ch > '9') {
                return false;
            }
        }
        return true;
    }
}
