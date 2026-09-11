package com.yooeee.fc.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.exception.ApiException;
import com.yooeee.fc.config.NexonProperties;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.concurrent.TimeUnit;

@Service
public class NexonApiClient {

    private final RestTemplate restTemplate;
    private final NexonProperties properties;
    private final Object requestLock = new Object();
    private long lastRequestAt;

    public NexonApiClient(RestTemplate restTemplate, NexonProperties properties) {
        this.restTemplate = restTemplate;
        this.properties = properties;
    }

    public JsonNode get(String path) {
        return get(path, new LinkedMultiValueMap<>());
    }

    public JsonNode get(String path, MultiValueMap<String, String> queryParams) {
        validateApiKey();

        URI uri = UriComponentsBuilder.fromHttpUrl(properties.getBaseUrl())
                .path(path)
                .queryParams(queryParams)
                .build()
                .encode()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set("x-nxopen-api-key", properties.getApiKey().trim());
        headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));

        try {
            ResponseEntity<JsonNode> response = exchangeWithThrottle(
                    uri, new HttpEntity<>(headers));
            return response.getBody();
        } catch (HttpStatusCodeException exception) {
            throw mapException(exception);
        } catch (Exception exception) {
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                    "넥슨 API에 연결할 수 없습니다.");
        }
    }

    public byte[] getImage(String path) {
        URI uri = UriComponentsBuilder.fromHttpUrl(properties.getImageBaseUrl())
                .path(path)
                .build()
                .toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(java.util.List.of(
                MediaType.valueOf("image/avif"),
                MediaType.valueOf("image/webp"),
                MediaType.IMAGE_PNG,
                MediaType.ALL));
        // 넥슨 CDN은 일반적인 브라우저 요청 헤더가 없으면 이미지 요청을 거부할 수 있다.
        headers.set(HttpHeaders.USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                        + "AppleWebKit/537.36 (KHTML, like Gecko) "
                        + "Chrome/131.0.0.0 Safari/537.36");
        if (properties.getImageReferer() != null && !properties.getImageReferer().isBlank()) {
            headers.set("Referer", properties.getImageReferer().trim());
            try {
                URI referer = URI.create(properties.getImageReferer().trim());
                if (referer.getScheme() != null && referer.getAuthority() != null) {
                    headers.setOrigin(referer.getScheme() + "://" + referer.getAuthority());
                }
            } catch (IllegalArgumentException ignored) {
                // 잘못된 Referer 설정은 기존 Referer만 사용하고 이미지 요청은 계속 시도한다.
            }
        }

        try {
            ResponseEntity<byte[]> response = restTemplate.exchange(
                    uri, HttpMethod.GET, new HttpEntity<>(headers), byte[].class);
            byte[] body = response.getBody();
            if (body == null || body.length == 0) {
                throw new ApiException(org.springframework.http.HttpStatus.NOT_FOUND,
                        "해당 선수 이미지를 찾을 수 없습니다.");
            }
            return body;
        } catch (HttpStatusCodeException exception) {
            throw mapImageException(exception);
        } catch (ApiException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY,
                    "넥슨 이미지 서버에 연결할 수 없습니다.");
        }
    }

    private ResponseEntity<JsonNode> exchangeWithThrottle(URI uri, HttpEntity<?> request) {
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                return exchangeOnceWithThrottle(uri, request);
            } catch (HttpStatusCodeException exception) {
                if (exception.getStatusCode().value() != 429 || attempt == 2) {
                    throw exception;
                }
                waitAfterRateLimit(exception, attempt);
            }
        }
        throw new ApiException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,
                "넥슨 API 호출 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.");
    }

    private ResponseEntity<JsonNode> exchangeOnceWithThrottle(URI uri, HttpEntity<?> request) {
        synchronized (requestLock) {
            waitForRequestInterval();
            try {
                return restTemplate.exchange(uri, HttpMethod.GET, request, JsonNode.class);
            } finally {
                lastRequestAt = System.currentTimeMillis();
            }
        }
    }

    private void waitAfterRateLimit(HttpStatusCodeException exception, int attempt) {
        long retryAfterMillis = parseRetryAfterMillis(exception);
        long exponentialBackoffMillis = 1000L * (attempt + 1);
        long waitMillis = Math.min(Math.max(retryAfterMillis, exponentialBackoffMillis), 10000L);
        try {
            TimeUnit.MILLISECONDS.sleep(waitMillis);
        } catch (InterruptedException interruptedException) {
            Thread.currentThread().interrupt();
            throw new ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "넥슨 API 재시도를 준비하는 중 중단되었습니다.");
        }
    }

    private long parseRetryAfterMillis(HttpStatusCodeException exception) {
        String retryAfter = exception.getResponseHeaders() == null
                ? null : exception.getResponseHeaders().getFirst("Retry-After");
        if (retryAfter == null || retryAfter.isBlank()) {
            return 0L;
        }
        try {
            long seconds = Long.parseLong(retryAfter.trim());
            return seconds <= 0 ? 0L : Math.min(seconds, 10L) * 1000L;
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private void waitForRequestInterval() {
        long intervalMillis = Math.max(properties.getRequestIntervalMillis(), 0);
        long elapsedMillis = System.currentTimeMillis() - lastRequestAt;
        long waitMillis = intervalMillis - elapsedMillis;
        if (waitMillis <= 0) {
            return;
        }

        try {
            Thread.sleep(waitMillis);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "넥슨 API 요청을 준비하는 중 중단되었습니다.");
        }
    }

    private void validateApiKey() {
        if (properties.getApiKey() == null || properties.getApiKey().isBlank()) {
            throw new ApiException(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR,
                    "NEXON_API_KEY 환경변수가 설정되지 않았습니다.");
        }
    }

    private ApiException mapException(HttpStatusCodeException exception) {
        HttpStatus status = resolveStatus(exception);
        return new ApiException(status, fallbackApiMessage(status),
                responseBody(exception), responseContentType(exception));
    }

    private ApiException mapImageException(HttpStatusCodeException exception) {
        HttpStatus status = resolveStatus(exception);
        return new ApiException(status, fallbackImageMessage(status),
                responseBody(exception), responseContentType(exception));
    }

    private HttpStatus resolveStatus(HttpStatusCodeException exception) {
        HttpStatus status = HttpStatus.resolve(exception.getStatusCode().value());
        return status == null ? HttpStatus.BAD_GATEWAY : status;
    }

    private String responseBody(HttpStatusCodeException exception) {
        String body = exception.getResponseBodyAsString();
        return body == null || body.isBlank() ? null : body;
    }

    private MediaType responseContentType(HttpStatusCodeException exception) {
        if (exception.getResponseHeaders() == null) {
            return null;
        }
        return exception.getResponseHeaders().getContentType();
    }

    private String fallbackApiMessage(HttpStatus status) {
        return switch (status.value()) {
            case 400 -> "넥슨 API 요청 파라미터를 확인해 주세요.";
            case 403 -> "넥슨 API 키가 유효하지 않거나 API 접근 권한이 없습니다.";
            case 404 -> "요청한 FC 온라인 데이터를 찾을 수 없습니다.";
            case 429 -> "넥슨 API 호출 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.";
            default -> "넥슨 API에서 응답을 받지 못했습니다.";
        };
    }

    private String fallbackImageMessage(HttpStatus status) {
        return switch (status.value()) {
            case 403 -> "넥슨 이미지 서버가 이미지 요청을 거부했습니다.";
            case 404 -> "해당 선수 이미지를 찾을 수 없습니다.";
            case 429 -> "넥슨 이미지 서버 호출 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.";
            default -> "넥슨 이미지 서버에서 응답을 받지 못했습니다.";
        };
    }
}

