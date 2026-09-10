package com.yooeee.fc.api.controller;

import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@Validated
@RestController
@RequestMapping("/api/images")
public class ImageController {

    private final FcOnlineService service;

    public ImageController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/players/{playerId}")
    public Map<String, String> playerImages(@PathVariable @NotBlank String playerId) {
        return service.getPlayerImageUrls(playerId);
    }
}
