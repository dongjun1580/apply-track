package com.applytrack.jobextraction.application;
public class ExtractionFailure extends RuntimeException {
    public enum Code {
        INVALID_SOURCE_URL, PROVIDER_NOT_CONFIGURED, PROVIDER_UNAVAILABLE, PROVIDER_RATE_LIMITED, POSTING_NOT_FOUND, INVALID_PROVIDER_RESPONSE
    }
    private final Code code;
    public ExtractionFailure(Code code) {
        super(code.name());
        this.code=code;
    }
    public Code code() {
        return code;
    }
}
