package com.yooeee.fc.api.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;

public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String upstreamResponseBody;
    private final MediaType upstreamContentType;

    public ApiException(HttpStatus status, String message) {
        this(status, message, null, null);
    }

    public ApiException(HttpStatus status, String message, String upstreamResponseBody,
                        MediaType upstreamContentType) {
        super(message);
        this.status = status;
        this.upstreamResponseBody = upstreamResponseBody;
        this.upstreamContentType = upstreamContentType;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getUpstreamResponseBody() {
        return upstreamResponseBody;
    }

    public MediaType getUpstreamContentType() {
        return upstreamContentType;
    }

    public boolean hasUpstreamResponseBody() {
        return upstreamResponseBody != null && !upstreamResponseBody.isBlank();
    }
}

