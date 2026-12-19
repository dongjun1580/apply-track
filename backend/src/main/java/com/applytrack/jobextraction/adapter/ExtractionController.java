package com.applytrack.jobextraction.adapter;
import com.applytrack.jobextraction.application.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
@RestController public class ExtractionController {
    private final ExtractPosting extract;
    public ExtractionController(ExtractPosting extract) {
        this.extract=extract;
    }
    public record Request(String sourceUrl) {
    }
    @PostMapping("/api/job-extractions") public ExtractionCandidate extract(@RequestBody Request request) {
        return extract.extract(request.sourceUrl());
    }
    @ExceptionHandler(ExtractionFailure.class) public ResponseEntity<ProblemDetail> failure(ExtractionFailure failure) {
        int status=switch(failure.code()) {
            case INVALID_SOURCE_URL->400;
            case POSTING_NOT_FOUND->404;
            case PROVIDER_NOT_CONFIGURED,PROVIDER_RATE_LIMITED->503;
            default->502;
        }
        ;
        var problem=ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status),"Unable to retrieve posting information. Check the URL or retry later.");
        problem.setProperty("code",failure.code().name());
        return ResponseEntity.status(status).body(problem);
    }
}
