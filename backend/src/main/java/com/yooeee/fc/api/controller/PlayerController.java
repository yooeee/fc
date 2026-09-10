package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/players")
public class PlayerController {

    private final FcOnlineService service;

    public PlayerController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/search")
    public JsonNode search(@RequestParam @NotBlank String nickname) {
        return service.searchUser(nickname.trim());
    }

    @GetMapping("/{ouid}/summary")
    public JsonNode summary(@PathVariable @NotBlank String ouid) {
        return service.getSummary(ouid);
    }

    @GetMapping("/{ouid}/matches")
    public JsonNode matches(@PathVariable @NotBlank String ouid,
                            @RequestParam(defaultValue = "50") int matchType,
                            @RequestParam(defaultValue = "0") int offset,
                            @RequestParam(defaultValue = "20") int limit) {
        return service.getMatches(ouid, matchType, offset, limit);
    }
}
