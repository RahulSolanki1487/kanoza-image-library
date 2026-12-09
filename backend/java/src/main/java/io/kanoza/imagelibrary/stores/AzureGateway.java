package io.kanoza.imagelibrary.stores;

import com.azure.core.http.rest.PagedResponse;
import com.azure.storage.blob.BlobClient;
import com.azure.storage.blob.BlobContainerClient;
import com.azure.storage.blob.BlobContainerClientBuilder;
import com.azure.storage.blob.models.BlobItem;
import com.azure.storage.blob.models.BlobStorageException;
import com.azure.storage.blob.models.ListBlobsOptions;
import com.azure.storage.blob.sas.BlobSasPermission;
import com.azure.storage.blob.sas.BlobServiceSasSignatureValues;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** ObjectGateway over azure-storage-blob. Use a read-only identity (Storage Blob Data Reader, or a list+read SAS). */
public final class AzureGateway implements ObjectGateway {
    private final BlobContainerClient container;
    private final Clock clock;

    public AzureGateway(BlobContainerClient container, Clock clock) {
        this.container = container;
        this.clock = clock;
    }

    public static AzureGateway fromConnectionString(String connectionString, String container, Clock clock) {
        return new AzureGateway(new BlobContainerClientBuilder().connectionString(connectionString).containerName(container).buildClient(), clock);
    }

    @Override
    public RawPage list(String prefix, String cursor, int limit) {
        ListBlobsOptions options = new ListBlobsOptions().setMaxResultsPerPage(limit);
        if (!prefix.isEmpty()) options.setPrefix(prefix);
        for (PagedResponse<BlobItem> page : container.listBlobsByHierarchy("/", options, null).iterableByPage(cursor)) {
            List<String> prefixes = new ArrayList<>();
            List<RawObject> objects = new ArrayList<>();
            for (BlobItem item : page.getValue()) {
                if (Boolean.TRUE.equals(item.isPrefix())) prefixes.add(item.getName());
                else objects.add(toRaw(item));
            }
            String next = page.getContinuationToken();
            return new RawPage(prefixes, objects, next == null || next.isEmpty() ? null : next);
        }
        return new RawPage(List.of(), List.of(), null);
    }

    @Override
    public Optional<RawObject> head(String path) {
        try {
            var properties = container.getBlobClient(path).getProperties();
            Map<String, String> metadata = new LinkedHashMap<>();
            if (properties.getAccessTier() != null) metadata.put("accessTier", properties.getAccessTier().toString());
            if (properties.getETag() != null) metadata.put("etag", properties.getETag().replace("\"", ""));
            return Optional.of(new RawObject(path, properties.getBlobSize(), properties.getLastModified() == null ? null : properties.getLastModified().toInstant(),
                    properties.getContentType(), metadata));
        } catch (BlobStorageException e) {
            if (e.getStatusCode() == 404) return Optional.empty();
            throw e;
        }
    }

    @Override
    public String url(String path, Duration expiresIn) {
        BlobClient blob = container.getBlobClient(path);
        if (expiresIn == null) return blob.getBlobUrl();
        var values = new BlobServiceSasSignatureValues(OffsetDateTime.ofInstant(clock.instant().plus(expiresIn), ZoneOffset.UTC), new BlobSasPermission().setReadPermission(true));
        return blob.getBlobUrl() + "?" + blob.generateSas(values);
    }

    private static RawObject toRaw(BlobItem item) {
        Map<String, String> metadata = new LinkedHashMap<>();
        var properties = item.getProperties();
        if (properties.getAccessTier() != null) metadata.put("accessTier", properties.getAccessTier().toString());
        if (properties.getETag() != null) metadata.put("etag", properties.getETag().replace("\"", ""));
        return new RawObject(item.getName(), properties.getContentLength(),
                properties.getLastModified() == null ? null : properties.getLastModified().toInstant(), properties.getContentType(), metadata);
    }
}
