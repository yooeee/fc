package com.yooeee.fc.api.controller;

import com.yooeee.fc.api.service.FcOnlineService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

@Validated
@RestController
@RequestMapping("/api/images")
public class ImageController {

    private final FcOnlineService service;

    public ImageController(FcOnlineService service) {
        this.service = service;
    }

    @GetMapping("/players/{playerId}")
    public ResponseEntity<byte[]> playerImage(
            @PathVariable @NotBlank @Pattern(regexp = "\\d{1,12}") String playerId) {
        return imageResponse(service.getPlayerImage(playerId));
    }

    @GetMapping("/players/{playerId}/action")
    public ResponseEntity<byte[]> playerActionImage(
            @PathVariable @NotBlank @Pattern(regexp = "\\d{1,12}") String playerId) {
        return imageResponse(service.getPlayerActionImage(playerId));
    }

    private ResponseEntity<byte[]> imageResponse(byte[] image) {
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.maxAge(Duration.ofHours(6)).cachePublic())
                .body(image);
    }
}
