package io.kanoza.imagelibrary;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class PathRulesTest {
    @ParameterizedTest
    @CsvSource(value = {"'',''", "/,''", "a,a", "a/b/,a/b", "/a//b,a/b", "./a/./b,a/b", "a b/ü,a b/ü"})
    void normalises(String raw, String expected) {
        assertEquals(expected, PathRules.normalize(raw));
    }

    @ParameterizedTest
    @ValueSource(strings = {"..", "../x", "a/../b", "a/..", "a\\b", "..\\x", "C:/x", "a\u0000b", "a/b/../../.."})
    void rejectsEscapesAndOddities(String raw) {
        assertThrows(BadPathException.class, () -> PathRules.normalize(raw));
    }

    @Test
    void nullIsTheRoot() {
        assertEquals("", PathRules.normalize(null));
    }

    @Test
    void resolveInsideStaysInRoot(@TempDir Path dir) throws IOException {
        Files.createDirectory(dir.resolve("a"));
        assertEquals(dir.resolve("a").toRealPath(), PathRules.resolveInside(dir, "a"));
        assertEquals(PathRules.resolveInside(dir, ""), PathRules.resolveInside(dir, "."));
        assertThrows(BadPathException.class, () -> PathRules.resolveInside(dir, "../outside"));
    }

    @Test
    void refusesASymlinkThatLeavesTheRoot(@TempDir Path dir) throws IOException {
        Path outside = Files.createDirectory(dir.resolve("outside"));
        Path root = Files.createDirectory(dir.resolve("root"));
        try {
            Files.createSymbolicLink(root.resolve("link"), outside);
        } catch (UnsupportedOperationException | IOException | SecurityException e) {
            return; // this account cannot create symlinks
        }
        assertThrows(BadPathException.class, () -> PathRules.resolveInside(root, "link"));
        assertThrows(BadPathException.class, () -> PathRules.resolveInside(root, "link/inner.jpg"));
        assertDoesNotThrow(() -> PathRules.resolveInside(root, "missing"));
    }
}
