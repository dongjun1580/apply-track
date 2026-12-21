package com.applytrack.progress.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.applytrack.progress.application.CreateStageInput;
import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.application.UpdateProgressInput;
import com.applytrack.progress.application.UpdateStageInput;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ProgressDomainTests {
    @Test
    void titleUsesJavaStripAndKeepsNbspWhileEnumsRequireExactUppercase() {
        assertThat(StageTitle.normalize("  1차 면접  ")).isEqualTo("1차 면접");
        assertThat(StageTitle.normalize("\u00A0면접\u00A0")).isEqualTo("\u00A0면접\u00A0");
        assertThat(StageKind.parse("INTERVIEW")).isEqualTo(StageKind.INTERVIEW);
        assertThat(StageResult.parse("PASSED")).isEqualTo(StageResult.PASSED);
        assertThat(OverallStatus.parse("WITHDRAWN")).isEqualTo(OverallStatus.WITHDRAWN);
        assertThatThrownBy(() -> StageTitle.normalize("   ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> StageTitle.normalize("a".repeat(201))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> StageKind.parse("interview")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> StageResult.parse("passed")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> OverallStatus.parse("in_progress")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void creationFingerprintUsesLengthPrefixedUtf8AndNormalizedInputs() throws Exception {
        String fingerprint = StageFingerprints.creation(StageKind.INTERVIEW, "1차 면접", StageResult.UNKNOWN);
        assertThat(fingerprint).hasSize(64).matches("^[0-9a-f]{64}$");
        assertThat(fingerprint).isEqualTo(legacyFingerprint("INTERVIEW", "1차 면접", "UNKNOWN"));
        assertThat(StageFingerprints.creation(StageKind.INTERVIEW, "1차 면접", StageResult.UNKNOWN)).isEqualTo(fingerprint);
        assertThat(StageFingerprints.creation(StageKind.TEST, "1차 면접", StageResult.UNKNOWN)).isNotEqualTo(fingerprint);
        assertThat(StageFingerprints.creation(StageKind.INTERVIEW, "2차 면접", StageResult.UNKNOWN)).isNotEqualTo(fingerprint);
        assertThat(StageFingerprints.creation(StageKind.INTERVIEW, "1차 면접", StageResult.PASSED)).isNotEqualTo(fingerprint);

        var created = new CreateStageInput(UUID.randomUUID(), "INTERVIEW", "  1차 면접  ", "UNKNOWN");
        assertThat(created.title()).isEqualTo("1차 면접");
        assertThat(created.fingerprint()).isEqualTo(fingerprint);
        assertThatThrownBy(() -> new CreateStageInput(UUID.randomUUID(), "interview", "면접", "UNKNOWN"))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
        assertThatThrownBy(() -> new UpdateStageInput(-1L, "INTERVIEW", "면접", "UNKNOWN"))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
        assertThatThrownBy(() -> new UpdateProgressInput(0L, "FINAL_PASS"))
                .isInstanceOf(ProgressFailure.InvalidProgress.class);
    }

    private static String legacyFingerprint(String... values) throws Exception {
        var bytes = new ByteArrayOutputStream();
        var out = new DataOutputStream(bytes);
        for (String value : values) {
            byte[] utf8 = value.getBytes(StandardCharsets.UTF_8);
            out.writeInt(utf8.length);
            out.write(utf8);
        }
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
    }
}
