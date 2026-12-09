package io.kanoza.imagelibrary.stores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.kanoza.imagelibrary.ImageFilter;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.Support.FakeGateway;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class CloudImageStoreTest {
    private static final Instant NOW = Instant.parse("2030-01-01T00:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    private static CloudImageStore make(FakeGateway gateway, boolean signed, Duration lifetime) {
        return new CloudImageStore(gateway, new ImageFilter(), signed, CLOCK, lifetime);
    }

    private static CloudImageStore make(FakeGateway gateway) {
        return make(gateway, false, Duration.ofHours(1));
    }

    private static Listing ask(CloudImageStore store, int size, String cursor, String folder, String query) {
        return store.list(new ListRequest(folder, 1, size, cursor, query));
    }

    private static List<String> paths(Listing listing) {
        return listing.images().stream().map(StoredImage::path).toList();
    }

    @Test
    void listsImagesAndFoldersWithDirectUrls() {
        Listing listing = ask(make(new FakeGateway("a.jpg", "docs/", "pics/")), 3, null, "", null);
        assertEquals("https://store/a.jpg", listing.images().get(0).url());
        assertNull(listing.images().get(0).expiresAt());
        assertEquals(List.of("docs", "pics"), listing.folders().stream().map(f -> f.path()).toList());
        assertNull(listing.folders().get(0).count());
        assertNull(listing.total());
        assertNull(listing.nextCursor());
    }

    @Test
    void keepsListingPastNonImagesAndAsksOnlyForWhatIsMissing() {
        var gateway = new FakeGateway("a.jpg", "n.txt", "n2.txt", "b.png", "c.gif", "d.webp");
        Listing listing = ask(make(gateway), 3, null, "", null);
        assertEquals(List.of("a.jpg", "b.png", "c.gif"), paths(listing));
        assertEquals(List.of(3, 2), gateway.calls.stream().map(c -> c.limit()).toList());
        assertEquals("5", listing.nextCursor()); // resumes right after the last image used
    }

    @Test
    void pagesThroughEverythingExactlyOnceByCursor() {
        String[] entries = IntStream.range(0, 20).mapToObj(n -> n % 3 != 0 ? String.format("%02d.jpg", n) : String.format("%02d.txt", n)).toArray(String[]::new);
        CloudImageStore store = make(new FakeGateway(entries));
        List<String> seen = new ArrayList<>();
        String cursor = null;
        for (int i = 0; i < 30; i++) {
            Listing listing = ask(store, 4, cursor, "", null);
            seen.addAll(paths(listing));
            cursor = listing.nextCursor();
            if (cursor == null) break;
        }
        assertEquals(List.of(entries).stream().filter(e -> e.endsWith(".jpg")).toList(), seen);
    }

    @Test
    void givesUpAfterTenRequestsWithACursor() {
        var gateway = new FakeGateway(IntStream.range(0, 50).mapToObj(n -> n + ".txt").toArray(String[]::new));
        Listing listing = ask(make(gateway), 2, null, "", null);
        assertEquals(CloudImageStore.MAX_REQUESTS, gateway.calls.size());
        assertTrue(listing.images().isEmpty());
        assertEquals("20", listing.nextCursor());
    }

    @Test
    void searchFiltersByTitleAndHidesFolders() {
        Listing listing = ask(make(new FakeGateway("sunset.jpg", "sunrise.jpg", "moon.jpg", "x/")), 10, null, "", "SUN");
        assertEquals(List.of("sunset.jpg", "sunrise.jpg"), paths(listing));
        assertTrue(listing.folders().isEmpty());
    }

    @Test
    void usesTheFolderAsAPrefix() {
        var gateway = new FakeGateway();
        ask(make(gateway), 3, null, "a/b", null);
        assertEquals("a/b/", gateway.calls.get(0).prefix());
    }

    @Test
    void ignoresFolderPlaceholderObjects() {
        assertTrue(ask(make(new FakeGateway("pics/")), 3, null, "", null).images().isEmpty());
    }

    @Test
    void signedModeIssuesTimeLimitedUrlsWithAnExpiry() {
        StoredImage image = ask(make(new FakeGateway("a.jpg"), true, Duration.ofMinutes(10)), 3, null, "", null).images().get(0);
        assertEquals("https://store/a.jpg?sig=600", image.url());
        assertEquals(NOW.plus(Duration.ofMinutes(10)), image.expiresAt());
    }

    @Test
    void statReturnsImagesOnly() {
        CloudImageStore store = make(new FakeGateway("a.jpg", "n.txt"));
        assertEquals("https://store/a.jpg", store.stat("a.jpg").orElseThrow().url());
        assertTrue(store.stat("n.txt").isEmpty());
        assertTrue(store.stat("missing.jpg").isEmpty());
    }

    @Test
    void providerExtrasFlowThroughAsMetadata() {
        assertEquals("STANDARD", ask(make(new FakeGateway("a.jpg")), 3, null, "", null).images().get(0).metadata().get("storageClass"));
    }
}
