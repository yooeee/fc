package com.yooeee.fc.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "nexon.api")
public class NexonProperties {

    private String baseUrl = "https://open.api.nexon.com";
    private String apiKey = "";
    private String imageBaseUrl = "https://fco.dn.nexoncdn.co.kr";
    private String imageReferer = "https://fconline.nexon.com/";
    private long metadataCacheSeconds = 3600;
    private long requestIntervalMillis = 400;

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getImageBaseUrl() {
        return imageBaseUrl;
    }

    public void setImageBaseUrl(String imageBaseUrl) {
        this.imageBaseUrl = imageBaseUrl;
    }

    public String getImageReferer() {
        return imageReferer;
    }

    public void setImageReferer(String imageReferer) {
        this.imageReferer = imageReferer;
    }

    public long getMetadataCacheSeconds() {
        return metadataCacheSeconds;
    }

    public void setMetadataCacheSeconds(long metadataCacheSeconds) {
        this.metadataCacheSeconds = metadataCacheSeconds;
    }

    public long getRequestIntervalMillis() {
        return requestIntervalMillis;
    }

    public void setRequestIntervalMillis(long requestIntervalMillis) {
        this.requestIntervalMillis = requestIntervalMillis;
    }
}

