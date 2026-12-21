package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.domain.PlanningLimits;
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
public class PlanningRequestSizeFilter extends OncePerRequestFilter {
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (path == null) {
            return true;
        }
        return !path.matches("/api/applications/[^/]+/(schedules|tasks)(?:/.*)?")
                && !path.equals("/api/schedules/upcoming");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        long declared = request.getContentLengthLong();
        if (declared > PlanningLimits.MAX_REQUEST_BYTES) {
            writeInvalid(request, response);
            return;
        }
        try {
            filterChain.doFilter(new LimitedRequest(request), response);
        } catch (ServletException | IOException error) {
            if (!response.isCommitted() && oversize(error)) {
                writeInvalid(request, response);
                return;
            }
            throw error;
        }
    }

    private static boolean oversize(Throwable error) {
        while (error != null) {
            if (error.getMessage() != null && error.getMessage().contains("planning request exceeds size limit")) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }

    private static void writeInvalid(HttpServletRequest request, HttpServletResponse response) throws IOException {
        boolean task = request.getRequestURI() != null && request.getRequestURI().contains("/tasks");
        var body = PlanningErrorResponses.from(task
                ? new PlanningFailure.InvalidTask()
                : new PlanningFailure.InvalidSchedule());
        response.setStatus(body.getStatusCode().value());
        response.setCharacterEncoding("UTF-8");
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        var problem = body.getBody();
        String code = problem == null
                ? (task ? "INVALID_TASK" : "INVALID_SCHEDULE")
                : String.valueOf(problem.getProperties().get("code"));
        String detail = problem == null
                ? (task ? "입력한 할 일 정보를 확인해 주세요." : "입력한 일정 정보를 확인해 주세요.")
                : problem.getDetail();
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
            if (read > PlanningLimits.MAX_REQUEST_BYTES) {
                throw new IOException("planning request exceeds size limit");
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
