package com.applytrack.planning.application;

import java.time.OffsetDateTime;
import java.util.List;

public record UpcomingSchedules(List<UpcomingScheduleView> items, OffsetDateTime asOf) {
}
