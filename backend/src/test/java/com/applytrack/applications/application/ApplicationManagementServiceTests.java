package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ApplicationManagementServiceTests {
    private static final Instant NOW = Instant.parse("2026-12-21T09:00:00.123456789Z");

    @Test
    void writesUseClockMicrosAndRejectInvalidCommands() {
        var store = new RecordingStore();
        var service = new ApplicationService(store, Clock.fixed(NOW, ZoneOffset.UTC));
        var owner = UUID.randomUUID();
        var id = UUID.randomUUID();
        var edit = new ApplicationEditInput(
                0L, "Example", "Title", null, null, null, null, Deadline.unknown());

        service.edit(owner, id, edit);
        service.trash(owner, id, 1L);
        service.restore(owner, id, 2L);
        service.listTrash(owner, new ApplicationTrashQuery(0, 20));

        Instant micros = Instant.parse("2026-12-21T09:00:00.123456Z");
        assertThat(store.editNow).isEqualTo(micros);
        assertThat(store.trashNow).isEqualTo(micros);
        assertThat(store.restoreNow).isEqualTo(micros);
        assertThat(store.trashQuery.page()).isZero();
        assertThatIllegalArgumentException().isThrownBy(() -> service.edit(owner, id, null));
        assertThatIllegalArgumentException().isThrownBy(() -> service.trash(owner, id, -1L));
        assertThatIllegalArgumentException().isThrownBy(() -> service.restore(owner, id, -1L));
        assertThatIllegalArgumentException().isThrownBy(() -> service.listTrash(owner, null));
    }

    private static final class RecordingStore implements ApplicationStore {
        private Instant editNow;
        private Instant trashNow;
        private Instant restoreNow;
        private ApplicationTrashQuery trashQuery;

        @Override
        public ApplicationView save(UUID owner, ApplicationInput input) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView detail(UUID owner, UUID id) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Results list(UUID owner, int page, int size, String status) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Results list(UUID owner, ApplicationListQuery query, Instant now, LocalDate todayKst) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, long revision) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView edit(UUID owner, UUID id, ApplicationEditInput input, Instant now) {
            this.editNow = now;
            return view(id);
        }

        @Override
        public void trash(UUID owner, UUID id, long revision, Instant now) {
            this.trashNow = now;
        }

        @Override
        public ApplicationView restore(UUID owner, UUID id, long revision, Instant now) {
            this.restoreNow = now;
            return view(id);
        }

        @Override
        public TrashResults listTrash(UUID owner, ApplicationTrashQuery query) {
            this.trashQuery = query;
            return new TrashResults(List.of(), query.page(), query.size(), 0, 0);
        }

        private static ApplicationView view(UUID id) {
            return new ApplicationView(
                    id, "Example", "Title", null, null, null, null, Deadline.unknown(),
                    "PREPARING", null, null, 0L, null, null);
        }
    }
}
