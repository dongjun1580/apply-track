package com.applytrack.planning.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.planning.application.CreateScheduleInput;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.PlanningOperations;
import com.applytrack.planning.application.SchedulePage;
import com.applytrack.planning.application.ScheduleView;
import com.applytrack.planning.application.UpdateScheduleInput;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/applications/{applicationId}/schedules")
public class ScheduleController {
    private final PlanningOperations planning;
    private final CurrentUser user;

    public ScheduleController(PlanningOperations planning, CurrentUser user) {
        this.planning = planning;
        this.user = user;
    }

    @GetMapping
    public SchedulePage list(@PathVariable UUID applicationId, HttpServletRequest request) {
        var query = SchedulePageQueryParser.parse(request);
        return planning.listSchedules(user.requireUserId(), applicationId, query.page(), query.size());
    }

    @PostMapping
    public ResponseEntity<ScheduleView> create(
            @PathVariable UUID applicationId,
            @RequestBody CreateScheduleRequest body
    ) {
        if (body == null) {
            throw new PlanningFailure.InvalidSchedule();
        }
        var view = planning.createSchedule(
                user.requireUserId(),
                applicationId,
                new CreateScheduleInput(
                        body.requestId(),
                        body.stageId(),
                        body.title(),
                        body.startsAt(),
                        body.timeZone(),
                        body.location(),
                        body.joinUrl(),
                        body.materials(),
                        body.notes(),
                        body.status()
                )
        );
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/schedules/" + view.id())).body(view);
    }

    @PutMapping("/{scheduleId}")
    public ScheduleView update(
            @PathVariable UUID applicationId,
            @PathVariable UUID scheduleId,
            @RequestBody UpdateScheduleRequest body
    ) {
        if (body == null) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return planning.updateSchedule(
                user.requireUserId(),
                applicationId,
                scheduleId,
                new UpdateScheduleInput(
                        body.revision(),
                        body.stageId(),
                        body.title(),
                        body.startsAt(),
                        body.timeZone(),
                        body.location(),
                        body.joinUrl(),
                        body.materials(),
                        body.notes(),
                        body.status()
                )
        );
    }

    @DeleteMapping("/{scheduleId}")
    public ResponseEntity<Void> hide(
            @PathVariable UUID applicationId,
            @PathVariable UUID scheduleId,
            HttpServletRequest request
    ) {
        planning.hideSchedule(
                user.requireUserId(),
                applicationId,
                scheduleId,
                ScheduleRevisionQueryParser.parse(request)
        );
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return PlanningErrorResponses.from(new PlanningFailure.InvalidSchedule());
    }

    @ExceptionHandler({
            PlanningFailure.InvalidSchedule.class,
            PlanningFailure.MissingApplication.class,
            PlanningFailure.MissingSchedule.class,
            PlanningFailure.MissingStage.class,
            PlanningFailure.RequestConflict.class,
            PlanningFailure.RevisionConflict.class,
            PlanningFailure.NotSubmitted.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return PlanningErrorResponses.from(error);
    }
}
