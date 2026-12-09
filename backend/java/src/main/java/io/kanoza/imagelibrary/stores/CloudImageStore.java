package io.kanoza.imagelibrary.stores;

import io.kanoza.imagelibrary.ImageFilter;
import io.kanoza.imagelibrary.ImageTypes;
import io.kanoza.imagelibrary.Models.Folder;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.stores.ObjectGateway.RawObject;
import io.kanoza.imagelibrary.stores.ObjectGateway.RawPage;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/** Pages by cursor (cloud listings have no total) and keeps listing until the page is full. */
public final class CloudImageStore implements ImageStore {
    public static final int MAX_REQUESTS = 10;

    private final ObjectGateway gateway;
    private final ImageFilter filter;
    private final boolean signed;
    private final Clock clock;
    private final Duration lifetime;

    public CloudImageStore(ObjectGateway gateway, ImageFilter filter, boolean signed, Clock clock, Duration lifetime) {
        this.gateway = gateway;
        this.filter = filter;
        this.signed = signed;
        this.clock = clock;
        this.lifetime = lifetime;
    }

    public CloudImageStore(ObjectGateway gateway, ImageFilter filter, boolean signed, Clock clock) {
        this(gateway, filter, signed, clock, Duration.ofHours(1));
    }

    @Override
    public Listing list(ListRequest request) {
        String prefix = request.folder().isEmpty() ? "" : request.folder() + "/";
        String needle = request.query() == null ? "" : request.query().toLowerCase(Locale.ROOT);
        List<StoredImage> images = new ArrayList<>();
        Map<String, Folder> folders = new LinkedHashMap<>();
        String cursor = request.cursor();
        for (int i = 0; i < MAX_REQUESTS; i++) {
            RawPage page = gateway.list(prefix, cursor, request.pageSize() - images.size());
            for (String name : page.prefixes()) {
                String path = name.replaceAll("/+$", "");
                folders.putIfAbsent(path, new Folder(path, path.substring(path.lastIndexOf('/') + 1)));
            }
            for (RawObject raw : page.objects()) {
                if (raw.path().endsWith("/") || !filter.accepts(raw.path())) continue;
                if (!needle.isEmpty() && !ImageTypes.titleFor(raw.path()).toLowerCase(Locale.ROOT).contains(needle)) continue;
                images.add(toStored(raw));
            }
            cursor = page.nextCursor();
            if (cursor == null || images.size() >= request.pageSize()) break;
        }
        return new Listing(needle.isEmpty() ? new ArrayList<>(folders.values()) : List.of(), images, null, cursor);
    }

    @Override
    public Optional<StoredImage> stat(String path) {
        return filter.accepts(path) ? gateway.head(path).map(this::toStored) : Optional.empty();
    }

    private StoredImage toStored(RawObject raw) {
        String type = raw.contentType() != null ? raw.contentType() : ImageTypes.contentTypeFor(raw.path());
        return new StoredImage(raw.path(), raw.size(), raw.modified(), type, raw.metadata(),
                gateway.url(raw.path(), signed ? lifetime : null), signed ? clock.instant().plus(lifetime) : null);
    }
}
