package com.applytrack.planning.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.PlanningOperations;
import com.applytrack.planning.application.UpcomingSchedules;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/schedules/upcoming")
public class UpcomingScheduleController {
    private final PlanningOperations planning;
    private final CurrentUser user;

    public UpcomingScheduleController(PlanningOperations planning, CurrentUser user) {
        this.planning = planning;
        this.user = user;
    }

    @GetMapping
    public UpcomingSchedules upcoming(HttpServletRequest request) {
        return planning.upcoming(user.requireUserId(), UpcomingSizeQueryParser.parse(request));
    }

    @ExceptionHandler({
            MethodArgumentTypeMismatchException.class,
            PlanningFailure.InvalidSchedule.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return PlanningErrorResponses.from(new PlanningFailure.InvalidSchedule());
    }
}
