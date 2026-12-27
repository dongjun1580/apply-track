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
    @Test void rejectsInternationalPhonesAndUnlabelledSyntheticCredentials() {
        for (String value : new String[]{"+82 10 1234 5678", "+82-2-123-4567", "070-1234-5678",
                "AIza" + "a".repeat(25), "sk-" + "b".repeat(25), "ghp_" + "c".repeat(25),
                "xoxb-" + "d".repeat(25), "token_" + "e".repeat(25), "-----BEGIN RSA PRIVATE KEY-----"}) {
            assertThrows(LetterGenerationFailure.PrivacyReviewRequired.class,
                    () -> new ReviewedGenerationTransmission(value, true).requireSafe());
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
