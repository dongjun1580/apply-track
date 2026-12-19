package com.applytrack.jobextraction.adapter;
import com.applytrack.jobextraction.application.ExtractPosting;
import com.applytrack.jobextraction.application.ExtractionCandidate;
import com.applytrack.jobextraction.application.ExtractionFailure;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

@RestController
public class ExtractionController {
    private final ExtractPosting extract;
    public ExtractionController(ExtractPosting extract) {
        this.extract = extract;
    }
    public record Request(String sourceUrl) {
    }
    @PostMapping("/api/job-extractions")
    public ExtractionCandidate extract(@RequestBody Request request) {
        return extract.extract(request.sourceUrl());
    }
    @ExceptionHandler(ExtractionFailure.class)
    public ResponseEntity<ProblemDetail> failure(ExtractionFailure failure) {
        int status = switch (failure.code()) {
            case INVALID_SOURCE_URL -> 400;
            case POSTING_NOT_FOUND -> 404;
            case PROVIDER_NOT_CONFIGURED, PROVIDER_RATE_LIMITED -> 503;
            default -> 502;
        };
        String detail = switch (failure.code()) {
            case INVALID_SOURCE_URL -> "사람인 직접 공고 주소인지 확인해 주세요.";
            case POSTING_NOT_FOUND -> "공고를 찾지 못했습니다. 주소를 확인하거나 직접 입력해 주세요.";
            case PROVIDER_NOT_CONFIGURED -> "공고 정보 자동 조회가 아직 준비되지 않았습니다. 직접 입력해 주세요.";
            case PROVIDER_RATE_LIMITED -> "공고 조회 한도에 도달했습니다. 나중에 다시 시도하거나 직접 입력해 주세요.";
            default -> "공고 정보를 가져오지 못했습니다. 나중에 다시 시도하거나 직접 입력해 주세요.";
        };
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", failure.code().name());
        return ResponseEntity.status(status).body(problem);
    }
}
