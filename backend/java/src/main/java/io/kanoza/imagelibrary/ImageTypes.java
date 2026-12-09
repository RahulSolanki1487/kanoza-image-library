package io.kanoza.imagelibrary;

import java.util.Locale;
import java.util.Map;

public final class ImageTypes {
    public static final String DEFAULT = "jpg,jpeg,png,gif,webp,avif,svg,heic,heif,tif,tiff";

    private static final Map<String, String> CONTENT_TYPES = Map.ofEntries(
            Map.entry("jpg", "image/jpeg"), Map.entry("jpeg", "image/jpeg"), Map.entry("png", "image/png"),
            Map.entry("gif", "image/gif"), Map.entry("webp", "image/webp"), Map.entry("avif", "image/avif"),
            Map.entry("svg", "image/svg+xml"), Map.entry("heic", "image/heic"), Map.entry("heif", "image/heif"),
            Map.entry("tif", "image/tiff"), Map.entry("tiff", "image/tiff"));

    private ImageTypes() {}

    public static String extension(String path) {
        String name = path.substring(path.lastIndexOf('/') + 1);
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(dot + 1).toLowerCase(Locale.ROOT) : "";
    }

    public static String contentTypeFor(String path) {
        return CONTENT_TYPES.get(extension(path));
    }

    public static String titleFor(String path) {
        String name = path.substring(path.lastIndexOf('/') + 1);
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) : name;
    }
}
