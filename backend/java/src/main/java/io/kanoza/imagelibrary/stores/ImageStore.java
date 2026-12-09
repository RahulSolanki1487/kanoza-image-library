package io.kanoza.imagelibrary.stores;

import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import java.util.Optional;

/** Read-only. There is deliberately no way to write, rename or delete. */
public interface ImageStore {
    Listing list(ListRequest request);

    Optional<StoredImage> stat(String path);
}
