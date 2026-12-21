package com.applytrack.planning.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.planning.application.CreateTaskInput;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.PlanningOperations;
import com.applytrack.planning.application.TaskPage;
import com.applytrack.planning.application.TaskView;
import com.applytrack.planning.application.UpdateTaskInput;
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
@RequestMapping("/api/applications/{applicationId}/tasks")
public class TaskController {
    private final PlanningOperations planning;
    private final CurrentUser user;

    public TaskController(PlanningOperations planning, CurrentUser user) {
        this.planning = planning;
        this.user = user;
    }

    @GetMapping
    public TaskPage list(@PathVariable UUID applicationId, HttpServletRequest request) {
        var query = TaskPageQueryParser.parse(request);
        return planning.listTasks(user.requireUserId(), applicationId, query.page(), query.size());
    }

    @PostMapping
    public ResponseEntity<TaskView> create(
            @PathVariable UUID applicationId,
            @RequestBody CreateTaskRequest body
    ) {
        if (body == null) {
            throw new PlanningFailure.InvalidTask();
        }
        var view = planning.createTask(
                user.requireUserId(),
                applicationId,
                new CreateTaskInput(body.requestId(), body.title(), body.linkUrl(), body.notes(), body.status())
        );
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/tasks/" + view.id())).body(view);
    }

    @PutMapping("/{taskId}")
    public TaskView update(
            @PathVariable UUID applicationId,
            @PathVariable UUID taskId,
            @RequestBody UpdateTaskRequest body
    ) {
        if (body == null) {
            throw new PlanningFailure.InvalidTask();
        }
        return planning.updateTask(
                user.requireUserId(),
                applicationId,
                taskId,
                new UpdateTaskInput(body.revision(), body.title(), body.linkUrl(), body.notes(), body.status())
        );
    }

    @DeleteMapping("/{taskId}")
    public ResponseEntity<Void> hide(
            @PathVariable UUID applicationId,
            @PathVariable UUID taskId,
            HttpServletRequest request
    ) {
        planning.hideTask(
                user.requireUserId(),
                applicationId,
                taskId,
                TaskRevisionQueryParser.parse(request)
        );
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return PlanningErrorResponses.from(new PlanningFailure.InvalidTask());
    }

    @ExceptionHandler({
            PlanningFailure.InvalidTask.class,
            PlanningFailure.MissingApplication.class,
            PlanningFailure.MissingTask.class,
            PlanningFailure.RequestConflict.class,
            PlanningFailure.RevisionConflict.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return PlanningErrorResponses.from(error);
    }
}
