package io.kanoza.imagelibrary;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Storage cannot filter by type, so each store asks this. */
public final class ImageFilter {
    private final Set<String> types;

    public ImageFilter() {
        this(ImageTypes.DEFAULT);
    }

    public ImageFilter(String types) {
        this.types = Arrays.stream(types.split(","))
                .map(t -> t.trim().replaceFirst("^\\.", "").toLowerCase(Locale.ROOT))
                .filter(t -> !t.isEmpty())
                .collect(Collectors.toSet());
    }

    public boolean accepts(String path) {
        return types.contains(ImageTypes.extension(path));
    }
}
