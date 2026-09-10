package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/matches")
public class MatchController {

    private final FcOnlineService service;

    public MatchController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/{matchId}")
    public JsonNode detail(@PathVariable @NotBlank String matchId) {
        return service.getMatchDetail(matchId);
    }
}
