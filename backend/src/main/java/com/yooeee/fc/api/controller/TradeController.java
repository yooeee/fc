package com.yooeee.fc.api.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.yooeee.fc.api.exception.ApiException;
import com.yooeee.fc.api.service.FcOnlineService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/trades")
public class TradeController {

    private final FcOnlineService service;
    private final boolean enabled;

    public TradeController(FcOnlineService service,
                           @Value("${app.trade-enabled:false}") boolean enabled) {
        this.service = service;
        this.enabled = enabled;
    }

    @GetMapping
    public JsonNode trades(@RequestParam(defaultValue = "buy") String tradeType,
                           @RequestParam(defaultValue = "0") int offset,
                           @RequestParam(defaultValue = "20") int limit) {
        if (!enabled) {
            throw new ApiException(HttpStatus.NOT_FOUND,
                    "거래 기록 API는 키 소유자 인증을 구성한 뒤 사용할 수 있습니다.");
        }
        if (!tradeType.equalsIgnoreCase("buy") && !tradeType.equalsIgnoreCase("sell")) {
            throw new IllegalArgumentException("tradeType은 buy 또는 sell이어야 합니다.");
        }
        return service.getTrades(tradeType.toLowerCase(), offset, limit);
    }
}
