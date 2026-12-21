package com.applytrack.planning.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.applytrack.planning.application.CreateScheduleInput;
import com.applytrack.planning.application.CreateTaskInput;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.UpdateScheduleInput;
import com.applytrack.planning.application.UpdateTaskInput;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PlanningDomainTests {
    @Test
    void titleUrlAndOptionalTextsUseJavaStripAndKeepNbsp() {
        assertThat(PlanningTitle.normalize("  1차 면접  ")).isEqualTo("1차 면접");
        assertThat(PlanningTitle.normalize("\u00A0면접\u00A0")).isEqualTo("\u00A0면접\u00A0");
        assertThat(PlanningTexts.optional(null, 10)).isEmpty();
        assertThat(PlanningTexts.optional("  메모  ", 10)).isEqualTo("메모");
        assertThat(PlanningUrl.normalize(null)).isEmpty();
        assertThat(PlanningUrl.normalize("  https://meet.example.test/room  "))
                .isEqualTo("https://meet.example.test/room");
        assertThatThrownBy(() -> PlanningTitle.normalize("   ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PlanningTitle.normalize("a".repeat(201))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PlanningUrl.normalize("https://user:pass@meet.example.test/room"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PlanningUrl.normalize("/relative")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PlanningUrl.normalize("ftp://meet.example.test/room"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PlanningUrl.normalize("https://")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void startsAtRequiresOffsetTruncatesMicrosAndKeepsUtcYearBounds() {
        var parsed = ScheduleTime.parse("2026-12-21T18:00:00.123456789+09:00");
        assertThat(parsed).isEqualTo(OffsetDateTime.parse("2026-12-21T09:00:00.123456Z"));
        assertThat(ScheduleTime.parse("0001-01-01T00:00:00Z").getYear()).isEqualTo(1);
        assertThat(ScheduleTime.parse("9999-12-31T23:59:59.999999Z").getYear()).isEqualTo(9999);
        assertThat(ScheduleTime.timeZone("Asia/Seoul")).isEqualTo("Asia/Seoul");
        assertThatThrownBy(() -> ScheduleTime.parse("2026-12-21T18:00:00"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScheduleTime.parse("0001-01-01T00:00:00+09:00"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScheduleTime.parse("10000-01-01T00:00:00Z"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScheduleTime.parse("+999999999-12-31T23:59:59-18:00"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> ScheduleTime.timeZone("UTC")).isInstanceOf(IllegalArgumentException.class);
        assertThat(ScheduleStatus.parse("PLANNED")).isEqualTo(ScheduleStatus.PLANNED);
        assertThat(TaskStatus.parse("OPEN")).isEqualTo(TaskStatus.OPEN);
        assertThatThrownBy(() -> ScheduleStatus.parse("planned")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TaskStatus.parse("open")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void completionTimestampChangesOnlyOnTransitionAndFingerprintsUseNormalizedInputs() {
        var now = OffsetDateTime.of(2026, 12, 21, 9, 0, 0, 123456000, ZoneOffset.UTC);
        var later = now.plusMinutes(5);
        assertThat(CompletionTimes.next(null, null, "COMPLETED", now)).isEqualTo(now);
        assertThat(CompletionTimes.next("PLANNED", null, "COMPLETED", now)).isEqualTo(now);
        assertThat(CompletionTimes.next("COMPLETED", now, "COMPLETED", later)).isEqualTo(now);
        assertThat(CompletionTimes.next("COMPLETED", now, "PLANNED", later)).isNull();
        assertThat(CompletionTimes.next("OPEN", null, "COMPLETED", now)).isEqualTo(now);
        assertThat(CompletionTimes.next("COMPLETED", now, "OPEN", later)).isNull();

        UUID stageId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        var created = new CreateScheduleInput(
                UUID.randomUUID(),
                stageId,
                "  1차 면접  ",
                "2026-12-21T18:00:00.123456789+09:00",
                "Asia/Seoul",
                "  본사  ",
                null,
                "  신분증  ",
                null,
                "PLANNED"
        );
        assertThat(created.title()).isEqualTo("1차 면접");
        assertThat(created.startsAt()).isEqualTo("2026-12-21T09:00:00.123456Z");
        assertThat(created.location()).isEqualTo("본사");
        assertThat(created.joinUrl()).isEmpty();
        assertThat(created.notes()).isEmpty();
        assertThat(created.fingerprint()).hasSize(64).matches("^[0-9a-f]{64}$");
        assertThat(created.fingerprint()).isEqualTo(PlanningFingerprints.schedule(
                stageId,
                "1차 면접",
                OffsetDateTime.parse("2026-12-21T09:00:00.123456Z"),
                "Asia/Seoul",
                "본사",
                "",
                "신분증",
                "",
                "PLANNED"
        ));

        var task = new CreateTaskInput(UUID.randomUUID(), "  결과 확인  ", null, null, "OPEN");
        assertThat(task.title()).isEqualTo("결과 확인");
        assertThat(task.linkUrl()).isEmpty();
        assertThat(task.fingerprint()).isEqualTo(PlanningFingerprints.task("결과 확인", "", "", "OPEN"));

        assertThatThrownBy(() -> new CreateScheduleInput(
                UUID.randomUUID(), null, "면접", "2026-12-21T18:00:00+09:00", "UTC",
                "", "", "", "", "PLANNED"))
                .isInstanceOf(PlanningFailure.InvalidSchedule.class);
        assertThatThrownBy(() -> new UpdateScheduleInput(
                -1L, null, "면접", "2026-12-21T18:00:00+09:00", "Asia/Seoul",
                "", "", "", "", "PLANNED"))
                .isInstanceOf(PlanningFailure.InvalidSchedule.class);
        assertThatThrownBy(() -> new CreateTaskInput(UUID.randomUUID(), "할 일", "notaurl", "", "OPEN"))
                .isInstanceOf(PlanningFailure.InvalidTask.class);
        assertThatThrownBy(() -> new UpdateTaskInput(0L, "할 일", "", "", "DONE"))
                .isInstanceOf(PlanningFailure.InvalidTask.class);
    }
}
