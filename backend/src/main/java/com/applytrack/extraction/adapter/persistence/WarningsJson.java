package com.applytrack.extraction.adapter.persistence;

import java.util.ArrayList;
import java.util.List;

final class WarningsJson {
    private WarningsJson() {
    }

    static String encode(List<String> warnings) {
        if (warnings == null || warnings.isEmpty()) {
            return "[]";
        }
        StringBuilder json = new StringBuilder("[");
        for (int i = 0; i < warnings.size(); i++) {
            if (i > 0) {
                json.append(',');
            }
            json.append('"').append(warnings.get(i)).append('"');
        }
        return json.append(']').toString();
    }

    static List<String> decode(String raw) {
        if (raw == null || raw.isBlank() || "[]".equals(raw.trim())) {
            return List.of();
        }
        String text = raw.trim();
        if (text.charAt(0) != '[' || text.charAt(text.length() - 1) != ']') {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        int index = 1;
        while (index < text.length() - 1) {
            while (index < text.length() - 1 && (text.charAt(index) == ',' || Character.isWhitespace(text.charAt(index)))) {
                index++;
            }
            if (index >= text.length() - 1) {
                break;
            }
            if (text.charAt(index) != '"') {
                return List.of();
            }
            int end = text.indexOf('"', index + 1);
            if (end < 0) {
                return List.of();
            }
            values.add(text.substring(index + 1, end));
            index = end + 1;
        }
        return List.copyOf(values);
    }
}
