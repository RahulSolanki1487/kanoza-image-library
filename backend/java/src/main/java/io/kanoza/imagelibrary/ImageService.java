package io.kanoza.imagelibrary;

import io.kanoza.imagelibrary.Models.Folder;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.stores.ImageStore;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

/** Turns a validated request into the contract's JSON. Holds no storage logic of its own. */
public final class ImageService {
    public static final int MAX_PAGE_SIZE = 200;
    private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss'Z'").withZone(ZoneOffset.UTC);

    private final ImageStore store;
    private final int defaultPageSize;

    public ImageService(ImageStore store, int defaultPageSize) {
        this.store = store;
        this.defaultPageSize = defaultPageSize;
    }

    public Map<String, Object> list(String path, Integer page, Integer pageSize, String token, String query) {
        int size = Math.min(Math.max(1, pageSize == null ? defaultPageSize : pageSize), MAX_PAGE_SIZE);
        int number = Math.max(1, page == null ? 1 : page);
        String q = query == null ? null : query.trim();
        Listing listing = store.list(new ListRequest(PathRules.normalize(path), number, size, token == null || token.isEmpty() ? null : token, q == null || q.isEmpty() ? null : q));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("folders", listing.folders().stream().map(ImageService::toFolder).toList());
        body.put("items", listing.images().stream().map(ImageService::toItem).toList());
        body.put("page", number);
        body.put("pageSize", size);
        if (listing.total() != null) body.put("totalCount", listing.total());
        if (listing.nextCursor() != null && !listing.nextCursor().isEmpty()) body.put("nextToken", listing.nextCursor());
        return body;
    }

    public Map<String, Object> item(String id) {
        return toItem(store.stat(PathRules.normalize(id)).orElseThrow(() -> new NotFoundException("Image not found.")));
    }

    public static String fileUrl(String path) {
        return "/api/images/file?path=" + URLEncoder.encode(path, StandardCharsets.UTF_8).replace("+", "%20");
    }

    public static Map<String, Object> toFolder(Folder folder) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("id", folder.path() + "/");
        entry.put("name", folder.name());
        if (folder.count() != null) entry.put("count", folder.count());
        return entry;
    }

    public static Map<String, Object> toItem(StoredImage image) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", image.path());
        item.put("title", ImageTypes.titleFor(image.path()));
        item.put("src", image.url() != null ? image.url() : fileUrl(image.path()));
        if (image.contentType() != null) item.put("contentType", image.contentType());
        if (image.size() != null) item.put("sizeBytes", image.size());
        if (image.modified() != null) item.put("modifiedAt", iso(image.modified()));
        if (image.metadata() != null && !image.metadata().isEmpty()) item.put("metadata", image.metadata());
        if (image.expiresAt() != null) item.put("expiresAt", iso(image.expiresAt()));
        return item;
    }

    private static String iso(Instant moment) {
        return ISO.format(moment);
    }

}
