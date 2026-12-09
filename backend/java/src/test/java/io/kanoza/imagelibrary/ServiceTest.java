package io.kanoza.imagelibrary;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import io.kanoza.imagelibrary.Models.Folder;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ServiceTest {
    @Test
    void clampsAndCleansInputBeforeCallingTheStore() {
        var store = new Support.StubStore();
        var service = new ImageService(store, 10);
        service.list("/a//b/", 0, 9999, "", "  hello ");
        assertEquals(new ListRequest("a/b", 1, 200, null, "hello"), store.requests.get(0));
        service.list("", null, null, "tok", null);
        assertEquals(new ListRequest("", 1, 10, "tok", null), store.requests.get(1));
    }

    @Test
    @SuppressWarnings("unchecked")
    void buildsTheContractBodyWithATotal() {
        var image = new StoredImage("a b/p.jpg", 5L, null, "image/jpeg");
        var listing = new Listing(List.of(new Folder("a b", "a b", 2)), List.of(image), 7, null);
        var body = new ImageService(new Support.StubStore(listing, null), 24).list("", 1, 5, null, null);
        assertEquals(Map.of("id", "a b/", "name", "a b", "count", 2), ((List<Map<String, Object>>) body.get("folders")).get(0));
        var item = ((List<Map<String, Object>>) body.get("items")).get(0);
        assertEquals("/api/images/file?path=a%20b%2Fp.jpg", item.get("src"));
        assertEquals("p", item.get("title"));
        assertEquals(7, body.get("totalCount"));
        assertFalse(body.containsKey("nextToken"));
    }

    @Test
    void cursorStoresReturnANextTokenAndNoTotal() {
        var body = new ImageService(new Support.StubStore(new Listing(List.of(), List.of(), null, "n1"), null), 24).list("", 1, 5, null, null);
        assertEquals("n1", body.get("nextToken"));
        assertFalse(body.containsKey("totalCount"));
    }

    @Test
    void aDirectUrlReplacesTheFileRoute() {
        assertEquals("https://s/a.jpg", ImageService.toItem(new StoredImage("a.jpg", null, null, null, Map.of(), "https://s/a.jpg", null)).get("src"));
        assertEquals("/api/images/file?path=%C3%A9%2F%C3%BC.jpg", ImageService.fileUrl("é/ü.jpg"));
    }

    @Test
    void itemIsNotFoundWhenTheStoreSaysSo() {
        assertThrows(NotFoundException.class, () -> new ImageService(new Support.StubStore(), 24).item("x.jpg"));
    }
}
