package com.applytrack.lettergeneration.application;

import com.applytrack.letters.application.LetterView;

public record ImportLetterGenerationResult(LetterView letter, boolean created) {}
