package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/meta")
public class MetadataController {

    private final FcOnlineService service;

    public MetadataController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/players/search")
    public JsonNode searchPlayers(@RequestParam @NotBlank String query,
                                  @RequestParam(defaultValue = "8") @Min(1) @Max(24) int limit,
                                  @RequestParam(required = false) Integer seasonId) {
        return service.searchPlayers(query, limit, seasonId);
    }

    @GetMapping("/players/lookup")
    public JsonNode lookupPlayers(@RequestParam @NotBlank String ids) {
        return service.lookupPlayers(ids);
    }

    @GetMapping("/{type}")
    public JsonNode metadata(@PathVariable String type) {
        return service.getMetadata(type);
    }
}

