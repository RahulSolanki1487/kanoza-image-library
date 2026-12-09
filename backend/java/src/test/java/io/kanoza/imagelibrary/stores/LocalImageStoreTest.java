package io.kanoza.imagelibrary.stores;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.kanoza.imagelibrary.ImageFilter;
import io.kanoza.imagelibrary.Models.Folder;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.NotFoundException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class LocalImageStoreTest {
    @TempDir Path dir;
    LocalImageStore store;

    @BeforeEach
    void setUp() throws IOException {
        Files.createDirectory(dir.resolve("b"));
        Files.createDirectory(dir.resolve("A"));
        for (String name : List.of("z.jpg", "Y.PNG", "m.txt", "a.svg", "b/one.jpg", "b/two.heic", "A/x.gif")) Files.writeString(dir.resolve(name), "x");
        store = new LocalImageStore(dir, new ImageFilter());
    }

    private Listing ask(String folder, int page, int size, String query) {
        return store.list(new ListRequest(folder, page, size, null, query));
    }

    private static List<String> paths(Listing listing) {
        return listing.images().stream().map(StoredImage::path).toList();
    }

    @Test
    void listsImagesSortedCaseInsensitivelyAndSkipsOtherFiles() {
        assertEquals(List.of("a.svg", "Y.PNG", "z.jpg"), paths(ask("", 1, 24, null)));
    }

    @Test
    void listsFoldersSortedWithImageCounts() {
        assertEquals(List.of(new Folder("A", "A", 1), new Folder("b", "b", 2)), ask("", 1, 24, null).folders());
    }

    @Test
    void pagesByNumberAndReportsTheTotal() {
        Listing first = ask("", 1, 2, null);
        Listing second = ask("", 2, 2, null);
        assertEquals(List.of("a.svg", "Y.PNG"), paths(first));
        assertEquals(List.of("z.jpg"), paths(second));
        assertEquals(3, first.total());
        assertEquals(3, second.total());
        assertNull(first.nextCursor());
    }

    @Test
    void aPagePastTheEndIsEmptyNotAnError() {
        assertTrue(ask("", 9, 24, null).images().isEmpty());
    }

    @Test
    void searchMatchesNamesAndHidesFolders() {
        Listing result = ask("", 1, 24, "Y.p");
        assertEquals(List.of("Y.PNG"), paths(result));
        assertTrue(result.folders().isEmpty());
        assertEquals(1, result.total());
    }

    @Test
    void listsInsideAFolderWithFullPaths() {
        assertEquals(List.of("b/one.jpg", "b/two.heic"), paths(ask("b", 1, 24, null)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"nope", "z.jpg"})
    void missingFolderOrAFileIsNotFound(String folder) {
        assertThrows(NotFoundException.class, () -> ask(folder, 1, 24, null));
    }

    @Test
    void statDescribesAnImageAndHidesEverythingElse() {
        StoredImage image = store.stat("b/one.jpg").orElseThrow();
        assertEquals(1L, image.size());
        assertEquals("image/jpeg", image.contentType());
        assertNotNull(image.modified());
        assertTrue(store.stat("m.txt").isEmpty());
        assertTrue(store.stat("missing.jpg").isEmpty());
        assertTrue(store.stat("../x.jpg").isEmpty());
        assertTrue(store.stat("b").isEmpty());
    }

    @Test
    void openReturnsTheFileWithTypeAndETag() {
        FileSource.OpenedFile file = store.open("z.jpg");
        assertEquals(1L, file.length());
        assertEquals("image/jpeg", file.contentType());
        assertTrue(file.etag().startsWith("\""));
        assertThrows(NotFoundException.class, () -> store.open("m.txt"));
    }
}
