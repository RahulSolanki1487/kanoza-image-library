package io.kanoza.imagelibrary;

import io.kanoza.imagelibrary.stores.FileSource;
import io.kanoza.imagelibrary.stores.FileSource.OpenedFile;
import io.kanoza.imagelibrary.stores.ImageStore;
import java.util.Map;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

import java.time.Duration;

/** Handlers parse input, call one service and return; the rules live in the service and stores. */
@RestController
@RequestMapping("/api/images")
public class ImagesController {
    private final ImageService service;
    private final ImageStore store;

    public ImagesController(ImageService service, ImageStore store) {
        this.service = service;
        this.store = store;
    }

    @GetMapping
    public Map<String, Object> list(
            @RequestParam(defaultValue = "") String path,
            @RequestParam(required = false) String page,
            @RequestParam(required = false) String pageSize,
            @RequestParam(required = false) String token,
            @RequestParam(required = false) String q) {
        return service.list(path, number(page), number(pageSize), token, q);
    }

    @GetMapping("/item")
    public Map<String, Object> item(@RequestParam(defaultValue = "") String id) {
        return service.item(id);
    }

    @GetMapping("/file")
    public ResponseEntity<Resource> file(@RequestParam(defaultValue = "") String path, WebRequest request) {
        if (!(store instanceof FileSource files)) throw new NotFoundException("This storage provider hands out direct URLs instead.");
        OpenedFile opened = files.open(PathRules.normalize(path));
        if (request.checkNotModified(opened.etag())) return null; // 304
        // Range requests (206/416) are handled by Spring for Resource bodies.
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(opened.contentType()))
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .eTag(opened.etag())
                .body(new FileSystemResource(opened.file()));
    }

    /** Junk means "not given", never an error page. */
    private static Integer number(String value) {
        try {
            return value == null ? null : Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
