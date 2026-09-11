package com.yooeee.fc.api.logging;

import com.yooeee.fc.api.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.ConstraintViolationException;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 모든 REST 컨트롤러 요청의 접속 정보와 처리 결과를 기록한다.
 */
@Aspect
@Component
public class ApiLoggingAspect {

    private static final Logger log = LoggerFactory.getLogger(ApiLoggingAspect.class);
    private static final DateTimeFormatter TIMESTAMP_FORMATTER = DateTimeFormatter.ISO_OFFSET_DATE_TIME;
    private static final int MAX_QUERY_LENGTH = 1_000;
    private static final int MAX_ERROR_MESSAGE_LENGTH = 500;
    private static final Set<String> SENSITIVE_PARAMETER_NAMES = new HashSet<>(Arrays.asList(
            "apikey", "api-key", "token", "accesstoken", "authorization", "password", "secret"
    ));

    private final ZoneId timeZone;

    public ApiLoggingAspect(@Value("${app.logging.time-zone:Asia/Seoul}") String timeZone) {
        this.timeZone = ZoneId.of(timeZone);
    }

    /**
     * 컨트롤러 메서드 실행 전후에 API 요청과 결과를 기록한다.
     */
    @Around("execution(public * com.yooeee.fc.api.controller..*(..))")
    public Object logApiRequest(ProceedingJoinPoint joinPoint) throws Throwable {
        ServletRequestAttributes attributes = getRequestAttributes();
        if (attributes == null) {
            return joinPoint.proceed();
        }

        HttpServletRequest request = attributes.getRequest();
        HttpServletResponse response = attributes.getResponse();
        long startedAt = System.nanoTime();
        String handler = joinPoint.getSignature().getDeclaringType().getSimpleName()
                + "." + joinPoint.getSignature().getName();

        try {
            Object result = joinPoint.proceed();
            int status = response == null ? HttpStatus.OK.value() : response.getStatus();
            writeAccessLog(request, handler, status, startedAt);
            return result;
        } catch (Throwable exception) {
            int status = resolveStatus(exception);
            writeErrorLog(request, handler, status, startedAt, exception);
            throw exception;
        }
    }

    private ServletRequestAttributes getRequestAttributes() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes)) {
            return null;
        }
        return (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
    }

    private void writeAccessLog(HttpServletRequest request, String handler, int status, long startedAt) {
        long durationMillis = elapsedMillis(startedAt);
        String message = "API_REQUEST time={} ip={} method={} path={} query={} status={} durationMs={} handler={}";
        if (status >= 500) {
            log.error(message, timestamp(), resolveClientIp(request), request.getMethod(),
                    request.getRequestURI(), resolveQuery(request), status, durationMillis, handler);
        } else if (status >= 400) {
            log.warn(message, timestamp(), resolveClientIp(request), request.getMethod(),
                    request.getRequestURI(), resolveQuery(request), status, durationMillis, handler);
        } else {
            log.info(message, timestamp(), resolveClientIp(request), request.getMethod(),
                    request.getRequestURI(), resolveQuery(request), status, durationMillis, handler);
        }
    }

    private void writeErrorLog(HttpServletRequest request, String handler, int status,
                               long startedAt, Throwable exception) {
        long durationMillis = elapsedMillis(startedAt);
        String message = "API_ERROR time={} ip={} method={} path={} query={} status={} durationMs={} "
                + "exception={} errorMessage={} handler={}";
        String errorMessage = sanitize(exception.getMessage());
        if (status >= 500) {
            log.error(message, timestamp(), resolveClientIp(request), request.getMethod(),
                    request.getRequestURI(), resolveQuery(request), status, durationMillis,
                    exception.getClass().getSimpleName(), errorMessage, handler, exception);
        } else {
            log.warn(message, timestamp(), resolveClientIp(request), request.getMethod(),
                    request.getRequestURI(), resolveQuery(request), status, durationMillis,
                    exception.getClass().getSimpleName(), errorMessage, handler);
        }
    }

    private int resolveStatus(Throwable exception) {
        Throwable current = exception;
        while (current != null) {
            if (current instanceof ApiException) {
                return ((ApiException) current).getStatus().value();
            }
            if (current instanceof ResponseStatusException) {
                return ((ResponseStatusException) current).getStatusCode().value();
            }
            if (current instanceof ConstraintViolationException
                    || current instanceof MethodArgumentNotValidException
                    || current instanceof MethodArgumentTypeMismatchException
                    || current instanceof IllegalArgumentException) {
                return HttpStatus.BAD_REQUEST.value();
            }
            current = current.getCause();
        }
        return HttpStatus.INTERNAL_SERVER_ERROR.value();
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.trim().isEmpty()) {
            return forwardedFor.split(",")[0].trim();
        }

        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.trim().isEmpty()) {
            return realIp.trim();
        }
        return request.getRemoteAddr();
    }

    private String resolveQuery(HttpServletRequest request) {
        String query = request.getQueryString();
        if (query == null || query.trim().isEmpty()) {
            return "-";
        }

        String maskedQuery = Arrays.stream(query.split("&", -1))
                .map(this::maskSensitiveParameter)
                .collect(Collectors.joining("&"));
        return truncate(maskedQuery, MAX_QUERY_LENGTH);
    }

    private String maskSensitiveParameter(String parameter) {
        int separatorIndex = parameter.indexOf('=');
        if (separatorIndex < 0) {
            return parameter;
        }

        String name = parameter.substring(0, separatorIndex);
        if (SENSITIVE_PARAMETER_NAMES.contains(name.toLowerCase(Locale.ROOT))) {
            return name + "=***";
        }
        return parameter;
    }

    private String timestamp() {
        return ZonedDateTime.now(timeZone).format(TIMESTAMP_FORMATTER);
    }

    private long elapsedMillis(long startedAt) {
        return (System.nanoTime() - startedAt) / 1_000_000;
    }

    private String sanitize(String message) {
        if (message == null || message.trim().isEmpty()) {
            return "-";
        }
        return truncate(message.replaceAll("[\\r\\n\\t]+", " ").trim(), MAX_ERROR_MESSAGE_LENGTH);
    }

    private String truncate(String value, int maxLength) {
        if (value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength) + "...";
    }
}

