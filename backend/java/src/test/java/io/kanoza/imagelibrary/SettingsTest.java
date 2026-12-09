package io.kanoza.imagelibrary;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.kanoza.imagelibrary.stores.LocalImageStore;
import java.nio.file.Path;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class SettingsTest {
    private static Settings from(Map<String, String> values) {
        return Settings.from(values::get);
    }

    @Test
    void defaults() {
        Settings s = from(Map.of());
        assertEquals("local", s.provider());
        assertEquals(24, s.pageSize());
        assertEquals("public", s.accessMode());
        assertFalse(s.signed());
    }

    @Test
    void readsTheEnvironment() {
        Settings s = from(Map.of(
                "STORAGE_PROVIDER", "S3", "S3_BUCKET", "b", "S3_REGION", "eu-west-1", "S3_ENDPOINT_URL", "http://minio:9000", "PAGE_SIZE", "50",
                "CORS_ORIGINS", "http://a.test, http://b.test", "ACCESS_MODE", "Signed", "LOCAL_ROOT", "/data"));
        assertEquals("s3", s.provider());
        assertEquals("b", s.s3Bucket());
        assertEquals("eu-west-1", s.s3Region());
        assertEquals("http://minio:9000", s.s3EndpointUrl());
        assertEquals(50, s.pageSize());
        assertEquals(List.of("http://a.test", "http://b.test"), s.corsOrigins());
        assertTrue(s.signed());
        assertEquals(Path.of("/data"), s.localRoot());
    }

    @Test
    void aJunkPageSizeFallsBackToTheDefault() {
        assertEquals(24, from(Map.of("PAGE_SIZE", "lots")).pageSize());
    }

    @Test
    void buildsTheLocalStore() {
        assertInstanceOf(LocalImageStore.class, StoreFactory.build(Settings.defaults(), Clock.systemUTC()));
    }

    @Test
    void unknownProviderSaysWhatIsAvailable() {
        var error = assertThrows(IllegalStateException.class, () -> StoreFactory.build(from(Map.of("STORAGE_PROVIDER", "ftp")), Clock.systemUTC()));
        assertTrue(error.getMessage().contains("Unknown STORAGE_PROVIDER 'ftp'"));
        assertTrue(error.getMessage().contains("local"));
    }

    @ParameterizedTest
    @CsvSource({"azure,AZURE_STORAGE_CONNECTION_STRING", "s3,S3_BUCKET"})
    void cloudProvidersNameTheMissingSetting(String provider, String variable) {
        var error = assertThrows(IllegalStateException.class, () -> StoreFactory.build(from(Map.of("STORAGE_PROVIDER", provider)), Clock.systemUTC()));
        assertTrue(error.getMessage().contains(variable));
    }

    @Test
    void everyDocumentedProviderIsRegistered() {
        assertEquals(Set.of("azure", "local", "s3"), StoreFactory.PROVIDERS.keySet());
    }
}
