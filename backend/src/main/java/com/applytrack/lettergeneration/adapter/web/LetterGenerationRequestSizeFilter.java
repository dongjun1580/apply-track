package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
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
public class LetterGenerationRequestSizeFilter extends OncePerRequestFilter {
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path == null || !path.matches("/api/applications/[^/]+/letter-generations(?:/.*)?");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        response.setHeader("Cache-Control", "private, no-store");
        long declared = request.getContentLengthLong();
        if (declared > LetterGenerationLimits.MAX_REQUEST_BYTES) {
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
            if (error.getMessage() != null && error.getMessage().contains("letter generation request exceeds size limit")) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }

    private static void writeInvalid(HttpServletResponse response) throws IOException {
        var body = LetterGenerationErrorResponses.from(new LetterGenerationFailure.Invalid());
        response.setStatus(body.getStatusCode().value());
        response.setCharacterEncoding("UTF-8");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        var problem = body.getBody();
        String code = problem == null ? "INVALID_LETTER" : String.valueOf(problem.getProperties().get("code"));
        String detail = problem == null ? "입력한 생성 요청을 확인해 주세요." : problem.getDetail();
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
            if (read > LetterGenerationLimits.MAX_REQUEST_BYTES) {
                throw new IOException("letter generation request exceeds size limit");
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
