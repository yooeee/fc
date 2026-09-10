package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.service.FcOnlineService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/meta")
public class MetadataController {

    private final FcOnlineService service;

    public MetadataController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/{type}")
    public JsonNode metadata(@PathVariable String type) {
        return service.getMetadata(type);
    }
}
