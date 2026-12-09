package io.kanoza.imagelibrary;

import io.kanoza.imagelibrary.stores.AzureGateway;
import io.kanoza.imagelibrary.stores.CloudImageStore;
import io.kanoza.imagelibrary.stores.ImageStore;
import io.kanoza.imagelibrary.stores.LocalImageStore;
import io.kanoza.imagelibrary.stores.S3Gateway;
import java.time.Clock;
import java.util.Map;

/** Chooses the storage provider from settings. A new store is a new entry here, nothing else changes. */
public final class StoreFactory {
    @FunctionalInterface
    public interface Provider {
        ImageStore create(Settings settings, ImageFilter filter, Clock clock);
    }

    public static final Map<String, Provider> PROVIDERS = Map.of(
            "local", (s, f, clock) -> new LocalImageStore(s.localRoot(), f),
            "azure", (s, f, clock) -> {
                if (s.azureConnectionString().isEmpty()) throw new IllegalStateException("STORAGE_PROVIDER=azure needs AZURE_STORAGE_CONNECTION_STRING.");
                return new CloudImageStore(AzureGateway.fromConnectionString(s.azureConnectionString(), s.azureContainer(), clock), f, s.signed(), clock);
            },
            "s3", (s, f, clock) -> {
                if (s.s3Bucket().isEmpty()) throw new IllegalStateException("STORAGE_PROVIDER=s3 needs S3_BUCKET.");
                return new CloudImageStore(S3Gateway.create(s.s3Bucket(), s.s3Region(), s.s3EndpointUrl()), f, s.signed(), clock);
            });

    private StoreFactory() {}

    public static ImageStore build(Settings settings, Clock clock) {
        Provider provider = PROVIDERS.get(settings.provider());
        if (provider == null) {
            throw new IllegalStateException("Unknown STORAGE_PROVIDER '" + settings.provider() + "'. Use one of: " + String.join(", ", PROVIDERS.keySet().stream().sorted().toList()) + ".");
        }
        return provider.create(settings, new ImageFilter(settings.imageTypes()), clock);
    }
}
