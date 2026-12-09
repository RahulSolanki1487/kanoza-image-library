package io.kanoza.imagelibrary;

import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;

/** @param accessMode "signed" makes cloud URLs time-limited */
public record Settings(
        String provider, Path localRoot, String azureConnectionString, String azureContainer, String s3Bucket, String s3Region,
        String s3EndpointUrl, int pageSize, List<String> corsOrigins, String accessMode, String imageTypes) {

    public static Settings defaults() {
        return from(key -> null);
    }

    public boolean signed() {
        return accessMode.equals("signed");
    }

    /** Reads configuration. Keys are the same names the other backends use as environment variables. */
    public static Settings from(Function<String, String> read) {
        List<String> origins = Arrays.stream(orDefault(read.apply("CORS_ORIGINS"), "").split(",")).map(String::trim).filter(o -> !o.isEmpty()).toList();
        return new Settings(
                orDefault(read.apply("STORAGE_PROVIDER"), "local").toLowerCase(Locale.ROOT),
                Path.of(orDefault(read.apply("LOCAL_ROOT"), "../sample-images")),
                orDefault(read.apply("AZURE_STORAGE_CONNECTION_STRING"), ""),
                orDefault(read.apply("AZURE_CONTAINER"), "images"),
                orDefault(read.apply("S3_BUCKET"), ""),
                blank(read.apply("S3_REGION")),
                blank(read.apply("S3_ENDPOINT_URL")),
                parse(read.apply("PAGE_SIZE"), 24),
                origins.isEmpty() ? List.of("http://localhost:5173") : origins,
                orDefault(read.apply("ACCESS_MODE"), "public").toLowerCase(Locale.ROOT),
                orDefault(read.apply("IMAGE_TYPES"), ImageTypes.DEFAULT));
    }

    private static String orDefault(String value, String fallback) {
        return value == null ? fallback : value;
    }

    private static String blank(String value) {
        return value == null || value.isEmpty() ? null : value;
    }

    private static int parse(String value, int fallback) {
        try {
            return value == null ? fallback : Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
