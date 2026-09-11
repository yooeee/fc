package com.yooeee.fc.api.service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

public class TtlCache<T> {

    private final Map<String, Entry<T>> entries = new ConcurrentHashMap<>();

    public synchronized T get(String key, Duration ttl, Supplier<T> loader) {
        Entry<T> cached = entries.get(key);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) {
            return cached.value();
        }

        T value = loader.get();
        entries.put(key, new Entry<>(value, Instant.now().plus(ttl)));
        return value;
    }

    private record Entry<T>(T value, Instant expiresAt) {
    }
}
