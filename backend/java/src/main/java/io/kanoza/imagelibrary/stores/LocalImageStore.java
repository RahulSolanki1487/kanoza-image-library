package io.kanoza.imagelibrary.stores;

import io.kanoza.imagelibrary.BadPathException;
import io.kanoza.imagelibrary.ImageFilter;
import io.kanoza.imagelibrary.ImageTypes;
import io.kanoza.imagelibrary.Models.Folder;
import io.kanoza.imagelibrary.Models.ListRequest;
import io.kanoza.imagelibrary.Models.Listing;
import io.kanoza.imagelibrary.Models.StoredImage;
import io.kanoza.imagelibrary.NotFoundException;
import io.kanoza.imagelibrary.PathRules;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

/** Images under one folder on disk. Pages by number and knows the total. */
public final class LocalImageStore implements ImageStore, FileSource {
    private static final Comparator<Path> BY_NAME = Comparator.comparing(p -> p.getFileName().toString().toLowerCase(Locale.ROOT));

    private final Path root;
    private final ImageFilter filter;

    public LocalImageStore(Path root, ImageFilter filter) {
        this.root = root.toAbsolutePath().normalize();
        this.filter = filter;
    }

    @Override
    public Listing list(ListRequest request) {
        Path directory = directory(request.folder());
        String needle = request.query() == null ? "" : request.query().toLowerCase(Locale.ROOT);
        List<Path> matches = imagesIn(directory).stream()
                .filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).contains(needle))
                .toList();
        List<Folder> folders = new ArrayList<>();
        if (needle.isEmpty()) { // a search lists matching images only
            for (Path child : children(directory, Files::isDirectory)) {
                if (!isInside(child)) continue; // a symlinked folder may not leave the root
                folders.add(new Folder(relative(child), child.getFileName().toString(), imagesIn(child).size()));
            }
        }
        int start = (request.page() - 1) * request.pageSize();
        List<StoredImage> page = matches.stream().skip(start).limit(request.pageSize()).map(this::stored).toList();
        return new Listing(folders, page, matches.size(), null);
    }

    @Override
    public Optional<StoredImage> stat(String path) {
        try {
            Path target = PathRules.resolveInside(root, path);
            return Files.isRegularFile(target) && filter.accepts(target.getFileName().toString()) ? Optional.of(stored(target)) : Optional.empty();
        } catch (BadPathException e) {
            return Optional.empty();
        }
    }

    @Override
    public OpenedFile open(String path) {
        Path target = PathRules.resolveInside(root, path);
        if (!Files.isRegularFile(target) || !filter.accepts(target.getFileName().toString())) throw new NotFoundException("Image not found.");
        try {
            long size = Files.size(target);
            String etag = "\"" + Long.toHexString(size) + "-" + Long.toHexString(Files.getLastModifiedTime(target).toMillis()) + "\"";
            String type = ImageTypes.contentTypeFor(target.getFileName().toString());
            return new OpenedFile(target, size, type == null ? "application/octet-stream" : type, etag);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private List<Path> imagesIn(Path directory) {
        return children(directory, p -> Files.isRegularFile(p) && filter.accepts(p.getFileName().toString()));
    }

    private static List<Path> children(Path directory, java.util.function.Predicate<Path> keep) {
        try (Stream<Path> stream = Files.list(directory)) {
            return stream.filter(keep).sorted(BY_NAME).toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Path directory(String folder) {
        Path directory = PathRules.resolveInside(root, folder);
        if (!Files.isDirectory(directory)) throw new NotFoundException("Folder not found.");
        return directory;
    }

    private boolean isInside(Path path) {
        try {
            PathRules.resolveInside(root, relative(path));
            return true;
        } catch (BadPathException e) {
            return false;
        }
    }

    private String relative(Path path) {
        return root.relativize(path.toAbsolutePath().normalize()).toString().replace('\\', '/');
    }

    private StoredImage stored(Path path) {
        try {
            return new StoredImage(relative(path), Files.size(path), Files.getLastModifiedTime(path).toInstant(), ImageTypes.contentTypeFor(path.getFileName().toString()));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
