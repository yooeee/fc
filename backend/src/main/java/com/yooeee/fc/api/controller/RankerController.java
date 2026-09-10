package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/rankers")
public class RankerController {

    private final FcOnlineService service;

    public RankerController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/stats")
    public JsonNode stats(@RequestParam(defaultValue = "52") int matchType,
                          @RequestParam @NotBlank String players) {
        return service.getRankerStats(matchType, players);
    }
}
