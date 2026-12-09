package io.kanoza.imagelibrary;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

public final class PathRules {
    private PathRules() {}

    /** `a/b` for `a/b/`, `/a//b`, `./a`; rejects anything that could escape or is not portable. The root is "". */
    public static String normalize(String path) {
        String value = path == null ? "" : path;
        if (value.indexOf('\0') >= 0 || value.indexOf('\\') >= 0) throw new BadPathException();
        List<String> parts = new ArrayList<>();
        for (String part : value.split("/")) {
            if (!part.isEmpty() && !part.equals(".")) parts.add(part);
        }
        if (parts.contains("..")) throw new BadPathException();
        if (!parts.isEmpty() && parts.get(0).length() == 2 && parts.get(0).charAt(1) == ':') throw new BadPathException(); // a Windows drive
        return String.join("/", parts);
    }

    /** The real location of {@code relative} under {@code root}, refusing symlinks that leave it. */
    public static Path resolveInside(Path root, String relative) {
        Path base = real(root.toAbsolutePath().normalize());
        Path target = real(base.resolve(relative).normalize());
        if (!target.equals(base) && !target.startsWith(base)) throw new BadPathException();
        return target;
    }

    /** Follows symlinks along the path. The file need not exist: a missing tail is kept as it is. */
    private static Path real(Path path) {
        Path existing = path;
        List<Path> tail = new ArrayList<>();
        while (existing != null && !Files.exists(existing)) {
            tail.add(0, existing.getFileName());
            existing = existing.getParent();
        }
        if (existing == null) return path;
        try {
            Path resolved = existing.toRealPath();
            for (Path part : tail) resolved = resolved.resolve(part);
            return resolved;
        } catch (IOException e) {
            throw new BadPathException();
        }
    }
}
