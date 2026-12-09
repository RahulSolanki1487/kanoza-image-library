package io.kanoza.imagelibrary;

import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.stores.ImageStore;
import io.kanoza.imagelibrary.stores.ObjectGateway;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

public final class Support {
    private Support() {}

    /** `backend/`, found by walking up from the working directory. */
    public static final Path ROOT = find(Path.of("").toAbsolutePath());
    public static final Path SAMPLES = ROOT.resolve("sample-images");
    public static final Path FIXTURES = ROOT.resolve("contract-fixtures");

    private static Path find(Path start) {
        for (Path dir = start; dir != null; dir = dir.getParent()) {
            if (Files.isDirectory(dir.resolve("contract-fixtures"))) return dir;
        }
        throw new IllegalStateException("backend/contract-fixtures not found above " + start);
    }

    public static List<Path> fixtureFiles() {
        try (Stream<Path> files = Files.list(FIXTURES)) {
            return files.filter(f -> f.toString().endsWith(".json")).sorted().toList();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    /** A bucket in memory: entries are listed in order, `limit` at a time, with an index as the cursor. */
    public static final class FakeGateway implements ObjectGateway {
        public final List<String> entries;
        public final List<Call> calls = new ArrayList<>();

        public record Call(String prefix, String cursor, int limit) {}

        public FakeGateway(String... entries) {
            this.entries = List.of(entries);
        }

        @Override
        public RawPage list(String prefix, String cursor, int limit) {
            calls.add(new Call(prefix, cursor, limit));
            int start = cursor == null ? 0 : Integer.parseInt(cursor);
            List<String> chunk = entries.stream().skip(start).limit(limit).toList();
            int end = start + chunk.size();
            return new RawPage(
                    chunk.stream().filter(e -> e.endsWith("/")).toList(),
                    chunk.stream().filter(e -> !e.endsWith("/")).map(e -> new RawObject(e, 10L, null, null, Map.of("storageClass", "STANDARD"))).toList(),
                    end < entries.size() ? String.valueOf(end) : null);
        }

        @Override
        public Optional<RawObject> head(String path) {
            return entries.contains(path) ? Optional.of(new RawObject(path)) : Optional.empty();
        }

        @Override
        public String url(String path, Duration expiresIn) {
            return "https://store/" + path + (expiresIn == null ? "" : "?sig=" + expiresIn.toSeconds());
        }
    }

    public static final class StubStore implements ImageStore {
        public final List<ListRequest> requests = new ArrayList<>();
        private final Listing listing;
        private final StoredImage image;

        public StubStore() {
            this(new Listing(List.of(), List.of(), null, null), null);
        }

        public StubStore(Listing listing, StoredImage image) {
            this.listing = listing;
            this.image = image;
        }

        @Override
        public Listing list(ListRequest request) {
            requests.add(request);
            return listing;
        }

        @Override
        public Optional<StoredImage> stat(String path) {
            return Optional.ofNullable(image);
        }
    }
}
