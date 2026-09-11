package com.yooeee.fc.api.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.time.Instant;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<?> handleApiException(ApiException exception, HttpServletRequest request) {
        if (exception.hasUpstreamResponseBody()) {
            MediaType contentType = exception.getUpstreamContentType() == null
                    ? MediaType.APPLICATION_JSON : exception.getUpstreamContentType();
            return ResponseEntity.status(exception.getStatus())
                    .contentType(contentType)
                    .body(exception.getUpstreamResponseBody());
        }

        return ResponseEntity.status(exception.getStatus())
                .body(ApiError.of(exception.getStatus(), exception.getMessage(), request.getRequestURI()));
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, MethodArgumentTypeMismatchException.class,
            ConstraintViolationException.class, IllegalArgumentException.class})
    public ResponseEntity<ApiError> handleBadRequest(Exception exception, HttpServletRequest request) {
        return ResponseEntity.badRequest()
                .body(ApiError.of(HttpStatus.BAD_REQUEST, "요청 파라미터를 확인해 주세요.", request.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleUnexpectedException(Exception exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiError.of(HttpStatus.INTERNAL_SERVER_ERROR,
                        "서버에서 요청을 처리하지 못했습니다.", request.getRequestURI()));
    }

    public record ApiError(Instant timestamp, int status, String error, String message, String path) {

        private static ApiError of(HttpStatus status, String message, String path) {
            return new ApiError(Instant.now(), status.value(), status.getReasonPhrase(), message, path);
        }
    }
}

