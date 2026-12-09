package io.kanoza.imagelibrary.stores;

import java.nio.file.Path;

/** Only stores that hold the bytes themselves (local disk) have this; cloud stores hand out URLs. */
public interface FileSource {
    OpenedFile open(String path);

    record OpenedFile(Path file, long length, String contentType, String etag) {}
}
