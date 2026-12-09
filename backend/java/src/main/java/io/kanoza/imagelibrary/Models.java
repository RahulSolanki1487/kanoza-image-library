package io.kanoza.imagelibrary;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** The shapes the stores and the service exchange. */
public final class Models {
    private Models() {}

    /** @param path `a/b`, no trailing slash */
    public record Folder(String path, String name, Integer count) {
        public Folder(String path, String name) {
            this(path, name, null);
        }
    }

    /** @param url a direct or signed URL; null means "serve it through /api/images/file" */
    public record StoredImage(String path, Long size, Instant modified, String contentType, Map<String, String> metadata, String url, Instant expiresAt) {
        public StoredImage(String path, Long size, Instant modified, String contentType) {
            this(path, size, modified, contentType, Map.of(), null, null);
        }
    }

    public record ListRequest(String folder, int page, int pageSize, String cursor, String query) {}

    /** @param total known for local disk; @param nextCursor set by stores that page by cursor */
    public record Listing(List<Folder> folders, List<StoredImage> images, Integer total, String nextCursor) {}
}
