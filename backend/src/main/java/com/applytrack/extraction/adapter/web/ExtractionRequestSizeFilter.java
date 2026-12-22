package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.domain.ExtractionLimits;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class ExtractionRequestSizeFilter extends OncePerRequestFilter {
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (path == null) {
            return true;
        }
        return !path.matches("/api/document-versions/[^/]+/extractions")
                && !path.matches("/api/extractions(?:/.*)?")
                && !path.matches("/api/applications/[^/]+/preparation/captures/[^/]+/extractions")
                && !path.matches("/api/applications/[^/]+/preparation/extractions(?:/.*)?")
                && !path.matches("/api/applications/[^/]+/preparation/capture-history");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        response.setHeader("Cache-Control", "private, no-store");
        long declared = request.getContentLengthLong();
        if (declared > ExtractionLimits.MAX_REQUEST_BYTES) {
            writeInvalid(response);
            return;
        }
        try {
            filterChain.doFilter(new LimitedRequest(request), response);
        } catch (ServletException | IOException error) {
            if (!response.isCommitted() && oversize(error)) {
                writeInvalid(response);
                return;
            }
            throw error;
        }
    }

    private static boolean oversize(Throwable error) {
        while (error != null) {
            if (error.getMessage() != null && error.getMessage().contains("extraction request exceeds size limit")) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }

    private static void writeInvalid(HttpServletResponse response) throws IOException {
        var body = ExtractionErrorResponses.from(new ExtractionFailure.Invalid());
        response.setStatus(body.getStatusCode().value());
        response.setCharacterEncoding("UTF-8");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        var problem = body.getBody();
        String code = problem == null ? "INVALID_EXTRACTION" : String.valueOf(problem.getProperties().get("code"));
        String detail = problem == null ? "입력한 추출 요청을 확인해 주세요." : problem.getDetail();
        response.getWriter().write("{\"status\":400,\"code\":\"" + code + "\",\"detail\":\"" + detail + "\"}");
    }

    private static final class LimitedRequest extends HttpServletRequestWrapper {
        private ServletInputStream limited;

        private LimitedRequest(HttpServletRequest request) {
            super(request);
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (limited == null) {
                limited = new LimitedStream(super.getInputStream());
            }
            return limited;
        }
    }

    private static final class LimitedStream extends ServletInputStream {
        private final ServletInputStream delegate;
        private int read;

        private LimitedStream(ServletInputStream delegate) {
            this.delegate = delegate;
        }

        @Override
        public int read() throws IOException {
            int value = delegate.read();
            if (value >= 0) {
                count(1);
            }
            return value;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            int n = delegate.read(buffer, offset, length);
            if (n > 0) {
                count(n);
            }
            return n;
        }

        private void count(int n) throws IOException {
            read += n;
            if (read > ExtractionLimits.MAX_REQUEST_BYTES) {
                throw new IOException("extraction request exceeds size limit");
            }
        }

        @Override
        public boolean isFinished() {
            return delegate.isFinished();
        }

        @Override
        public boolean isReady() {
            return delegate.isReady();
        }

        @Override
        public void setReadListener(ReadListener listener) {
            delegate.setReadListener(listener);
        }
    }
}
