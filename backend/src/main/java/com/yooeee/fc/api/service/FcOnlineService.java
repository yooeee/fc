package com.yooeee.fc.api.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.exception.ApiException;
import com.yooeee.fc.config.NexonProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.time.Duration;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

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
    private final TtlCache<JsonNode> searchCache = new TtlCache<>();
    private final TtlCache<JsonNode> summaryCache = new TtlCache<>();
    private final TtlCache<JsonNode> matchesCache = new TtlCache<>();
    private final TtlCache<JsonNode> matchDetailCache = new TtlCache<>();
    private final TtlCache<JsonNode> rankerStatsCache = new TtlCache<>();
    private final TtlCache<byte[]> playerImageCache = new TtlCache<>();
    private final TtlCache<byte[]> playerActionImageCache = new TtlCache<>();

    public FcOnlineService(NexonApiClient apiClient, NexonProperties properties) {
        this.apiClient = apiClient;
        this.properties = properties;
    }

    public JsonNode searchUser(String nickname) {
        String cacheKey = "nickname:" + nickname.trim().toLowerCase(Locale.ROOT);
        return searchCache.get(cacheKey, Duration.ofMinutes(1),
                () -> apiClient.get("/fconline/v1/id", params("nickname", nickname)));
    }

    public JsonNode getBasic(String ouid) {
        return apiClient.get("/fconline/v1/user/basic", params("ouid", ouid));
    }

    public JsonNode getMaxDivision(String ouid) {
        return apiClient.get("/fconline/v1/user/maxdivision", params("ouid", ouid));
    }

    public JsonNode getSummary(String ouid) {
        return summaryCache.get("summary:" + ouid, Duration.ofMinutes(1), () -> {
            Map<String, JsonNode> summary = new LinkedHashMap<>();
            summary.put("ouid", com.fasterxml.jackson.databind.node.TextNode.valueOf(ouid));
            summary.put("basic", getBasic(ouid));
            summary.put("maxDivision", getMaxDivision(ouid));
            return new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(summary);
        });
    }

    public JsonNode getMatches(String ouid, int matchType, int offset, int limit) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("ouid", ouid);
        params.add("matchtype", String.valueOf(matchType));
        params.add("offset", String.valueOf(Math.max(offset, 0)));
        params.add("limit", String.valueOf(Math.min(Math.max(limit, 1), 100)));
        String cacheKey = "matches:" + ouid + ":" + matchType + ":" + offset + ":" + limit;
        return matchesCache.get(cacheKey, Duration.ofSeconds(30),
                () -> apiClient.get("/fconline/v1/user/match", params));
    }

    public JsonNode getTrades(String tradeType, int offset, int limit) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("tradetype", tradeType);
        params.add("offset", String.valueOf(Math.max(offset, 0)));
        params.add("limit", String.valueOf(Math.min(Math.max(limit, 1), 100)));
        return apiClient.get("/fconline/v1/user/trade", params);
    }

    public JsonNode getMatchDetail(String matchId) {
        return matchDetailCache.get("match-detail:" + matchId, Duration.ofMinutes(10),
                () -> apiClient.get("/fconline/v1/match-detail", params("matchid", matchId)));
    }

    public JsonNode getRankerStats(int matchType, String players) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add("matchtype", String.valueOf(matchType));
        params.add("players", players);
        return rankerStatsCache.get("ranker:" + matchType + ":" + players, Duration.ofSeconds(30),
                () -> apiClient.get("/fconline/v1/ranker-stats", params));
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

    public JsonNode searchPlayers(String query, int limit) {
        return searchPlayers(query, limit, null);
    }

    public JsonNode searchPlayers(String query, int limit, Integer seasonId) {
        String normalizedQuery = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        int safeLimit = Math.min(Math.max(limit, 1), 24);
        com.fasterxml.jackson.databind.node.ArrayNode result = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.arrayNode();

        if (normalizedQuery.isEmpty()) {
            return result;
        }

        JsonNode players = getMetadata("players");
        if (!players.isArray()) {
            return result;
        }

        for (JsonNode player : players) {
            String name = player.path("name").asText("");
            long playerId = player.path("id").asLong(-1);
            if (seasonId != null && (playerId < 0 || playerId / 1_000_000 != seasonId)) {
                continue;
            }
            if (name.toLowerCase(Locale.ROOT).contains(normalizedQuery)) {
                result.add(player);
                if (result.size() >= safeLimit) {
                    break;
                }
            }
        }

        return result;
    }

    public JsonNode lookupPlayers(String ids) {
        com.fasterxml.jackson.databind.node.ArrayNode result = com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.arrayNode();
        Set<String> requestedIds = new HashSet<>(Arrays.asList(ids.split(",")));
        JsonNode players = getMetadata("players");

        if (!players.isArray()) {
            return result;
        }

        for (JsonNode player : players) {
            if (requestedIds.contains(player.path("id").asText())) {
                result.add(player);
            }
        }
        return result;
    }

    public byte[] getPlayerImage(String playerId) {
        String normalizedPlayerId = playerId == null ? "" : playerId.trim();
        if (!normalizedPlayerId.matches("\\d{1,12}")) {
            throw new IllegalArgumentException("선수 이미지 ID가 올바르지 않습니다.");
        }

        String imagePath = "/live/externalAssets/common/players/p" + normalizedPlayerId + ".png";
        return playerImageCache.get("player-image:" + normalizedPlayerId, Duration.ofHours(6),
                () -> getImageWithPlayerIdFallback(imagePath, normalizedPlayerId, false));
    }

    public byte[] getPlayerActionImage(String playerId) {
        String normalizedPlayerId = playerId == null ? "" : playerId.trim();
        if (!normalizedPlayerId.matches("\\d{1,12}")) {
            throw new IllegalArgumentException("선수 이미지 ID가 올바르지 않습니다.");
        }

        String imagePath = "/live/externalAssets/common/playersAction/p" + normalizedPlayerId + ".png";
        return playerActionImageCache.get("player-action-image:" + normalizedPlayerId, Duration.ofHours(6),
                () -> getImageWithPlayerIdFallback(imagePath, normalizedPlayerId, true));
    }

    private byte[] getImageWithPlayerIdFallback(String imagePath, String playerId, boolean actionImage) {
        try {
            return apiClient.getImage(imagePath);
        } catch (ApiException exception) {
            if (!isMissingImageResponse(exception)) {
                throw exception;
            }

            String basePlayerId = getBasePlayerId(playerId);
            if (basePlayerId.equals(playerId)) {
                throw exception;
            }

            String imageDirectory = actionImage ? "playersAction" : "players";
            String fallbackPath = "/live/externalAssets/common/" + imageDirectory
                    + "/p" + basePlayerId + ".png";
            return apiClient.getImage(fallbackPath);
        }
    }

    private boolean isMissingImageResponse(ApiException exception) {
        return exception.getStatus() == HttpStatus.FORBIDDEN
                || exception.getStatus() == HttpStatus.NOT_FOUND;
    }

    private String getBasePlayerId(String playerId) {
        long numericPlayerId = Long.parseLong(playerId);
        if (numericPlayerId < 1_000_000L) {
            return playerId;
        }
        return String.valueOf(numericPlayerId % 1_000_000L);
    }

    private MultiValueMap<String, String> params(String key, String value) {
        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();
        params.add(key, value);
        return params;
    }
}

