package io.kanoza.imagelibrary.stores;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** The few storage calls we need. The SDK adapters implement this; tests use an in-memory fake. */
public interface ObjectGateway {
    RawPage list(String prefix, String cursor, int limit);

    Optional<RawObject> head(String path);

    /** A direct URL; with {@code expiresIn} a signed, time-limited one. */
    String url(String path, Duration expiresIn);

    record RawObject(String path, Long size, Instant modified, String contentType, Map<String, String> metadata) {
        public RawObject(String path) {
            this(path, null, null, null, Map.of());
        }
    }

    /** @param prefixes `a/b/` as the store reports them */
    record RawPage(List<String> prefixes, List<RawObject> objects, String nextCursor) {}
}
