package com.applytrack.lettergeneration.application;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import com.applytrack.lettergeneration.domain.LetterGenerationFingerprints;

class ReviewedGenerationTransmissionTests {
    @Test void rejectsObviousPrivateDataWithoutEchoingInput() {
        for (String text : new String[]{"name@example.com", "010-1234-5678", "900101-1234567", "api_key=synthetic-secret"}) {
            var failure = assertThrows(LetterGenerationFailure.PrivacyReviewRequired.class,
                    () -> new ReviewedGenerationTransmission(text, true).requireSafe());
            assertNull(failure.getMessage());
        }
    }
    @Test void requiresExplicitConfirmationAndBoundedText() {
        assertThrows(LetterGenerationFailure.PrivacyReviewRequired.class,
                () -> new ReviewedGenerationTransmission("safe", false).requireSafe());
        assertThrows(LetterGenerationFailure.PrivacyReviewRequired.class,
                () -> new ReviewedGenerationTransmission("x".repeat(60001), true).requireSafe());
        assertThrows(LetterGenerationFailure.PrivacyReviewRequired.class,
                () -> new ReviewedGenerationTransmission("a" + (char)0, true).requireSafe());
        assertDoesNotThrow(() -> new ReviewedGenerationTransmission("Synthetic experience description", true).requireSafe());
    }
    @Test void fingerprintPreservesEveryReviewedCharacterAndConfirmation() {
        assertNotEquals(LetterGenerationFingerprints.reviewed("old", "safe", true),
                LetterGenerationFingerprints.reviewed("old", "safe ", true));
        assertNotEquals(LetterGenerationFingerprints.reviewed("old", "safe", true),
                LetterGenerationFingerprints.reviewed("old", "safe", false));
    }
}
