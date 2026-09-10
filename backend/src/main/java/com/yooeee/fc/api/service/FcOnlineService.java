package com.yooeee.fc.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.config.NexonProperties;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class FcOnlineService {

    private static final String MATCH_TYPES = "/static/fconline/meta/matchtype.json";
    private static final String PLAYERS = "/static/fconline/meta/spid.json";
    private static final String SEASONS = "/static/fconline/meta/seasonid.json";
    private static final String POSITIONS = "/static/fconline/meta/spposition.json";
    private static final String DIVISIONS = "/static/fconline/meta/division.json";
    private static final String VOLTA_DIVISIONS = "/static/fconline/meta/division-volta.json";

    private final NexonApiClient apiClient;
    private final NexonProperties properties;
    private final TtlCache<JsonNode> metadataCache = new TtlCache<>();

    public FcOnlineService(NexonApiClient apiClient, NexonProperties properties) {
        this.apiClient = apiClient;
        this.properties = properties;
    }

    public JsonNode searchUser(String nickname) {
        return apiClient.get("/fconline/v1/id", params("nickname", nickname));
    }

    public JsonNode getBasic(String ouid) {
        return apiClient.get("/fconline/v1/user/basic", params("ouid", ouid));
    }

    public JsonNode getMaxDivision(String ouid) {
        return apiClient.get("/fconline/v1/user/maxdivision", params("ouid", ouid));
    }

    public JsonNode getSummary(String ouid) {
        Map<String, JsonNode> summary = new LinkedHashMap<>();
        summary.put("ouid", com.fasterxml.jackson.databind.node.TextNode.valueOf(ouid));
        summary.put("basic", getBasic(ouid));
        summary.put("maxDivision", getMaxDivision(ouid));
        return new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(summary);
    }

    public JsonNode getMatches(String ouid, int matchType, int offset, int limit) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("ouid", ouid);
        params.add("matchtype", String.valueOf(matchType));
        params.add("offset", String.valueOf(Math.max(offset, 0)));
        params.add("limit", String.valueOf(Math.min(Math.max(limit, 1), 100)));
        return apiClient.get("/fconline/v1/user/match", params);
    }

    public JsonNode getTrades(String tradeType, int offset, int limit) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("tradetype", tradeType);
        params.add("offset", String.valueOf(Math.max(offset, 0)));
        params.add("limit", String.valueOf(Math.min(Math.max(limit, 1), 100)));
        return apiClient.get("/fconline/v1/user/trade", params);
    }

    public JsonNode getMatchDetail(String matchId) {
        return apiClient.get("/fconline/v1/match-detail", params("matchid", matchId));
    }

    public JsonNode getRankerStats(int matchType, String players) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("matchtype", String.valueOf(matchType));
        params.add("players", players);
        return apiClient.get("/fconline/v1/ranker-stats", params);
    }

    public JsonNode getMetadata(String type) {
        String path = switch (type.toLowerCase()) {
            case "matchtypes", "matchtype" -> MATCH_TYPES;
            case "players", "spid" -> PLAYERS;
            case "seasons", "seasonid" -> SEASONS;
            case "positions", "spposition" -> POSITIONS;
            case "divisions", "division" -> DIVISIONS;
            case "volta-divisions", "division-volta" -> VOLTA_DIVISIONS;
            default -> throw new IllegalArgumentException("지원하지 않는 메타데이터 종류입니다.");
        };
        Duration ttl = Duration.ofSeconds(Math.max(properties.getMetadataCacheSeconds(), 60));
        return metadataCache.get(path, ttl, () -> apiClient.get(path));
    }

    public Map<String, String> getPlayerImageUrls(String playerId) {
        String baseUrl = properties.getImageBaseUrl().replaceAll("/$", "");
        Map<String, String> result = new LinkedHashMap<>();
        result.put("player", baseUrl + "/live/externalAssets/common/players/p" + playerId + ".png");
        result.put("action", baseUrl + "/live/externalAssets/common/playersAction/p" + playerId + ".png");
        return result;
    }

    private MultiValueMap<String, String> params(String key, String value) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add(key, value);
        return params;
    }
}
