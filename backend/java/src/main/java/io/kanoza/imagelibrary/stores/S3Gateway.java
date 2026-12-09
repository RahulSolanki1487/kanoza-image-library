package io.kanoza.imagelibrary.stores;

import java.net.URI;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

/** ObjectGateway over AWS SDK v2. Grant only s3:ListBucket and s3:GetObject. Set an endpoint URL for MinIO and friends. */
public final class S3Gateway implements ObjectGateway {
    private final S3Client client;
    private final S3Presigner presigner;
    private final String bucket;
    private final String endpoint;

    public S3Gateway(S3Client client, S3Presigner presigner, String bucket, String endpoint) {
        this.client = client;
        this.presigner = presigner;
        this.bucket = bucket;
        this.endpoint = endpoint;
    }

    public static S3Gateway create(String bucket, String region, String endpointUrl) {
        var clientBuilder = S3Client.builder();
        var presignerBuilder = S3Presigner.builder();
        if (region != null) {
            clientBuilder.region(Region.of(region));
            presignerBuilder.region(Region.of(region));
        }
        if (endpointUrl != null) {
            clientBuilder.endpointOverride(URI.create(endpointUrl)).serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
            presignerBuilder.endpointOverride(URI.create(endpointUrl)).serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
        }
        return new S3Gateway(clientBuilder.build(), presignerBuilder.build(), bucket, endpointUrl);
    }

    @Override
    public RawPage list(String prefix, String cursor, int limit) {
        ListObjectsV2Response response = client.listObjectsV2(ListObjectsV2Request.builder()
                .bucket(bucket).prefix(prefix).delimiter("/").maxKeys(limit).continuationToken(cursor).build());
        List<RawObject> objects = response.contents().stream()
                .map(o -> new RawObject(o.key(), o.size(), o.lastModified(), null, extras(o.storageClassAsString(), o.eTag())))
                .toList();
        String next = response.nextContinuationToken();
        return new RawPage(response.commonPrefixes().stream().map(p -> p.prefix()).toList(), objects, next == null || next.isEmpty() ? null : next);
    }

    @Override
    public Optional<RawObject> head(String path) {
        try {
            var meta = client.headObject(HeadObjectRequest.builder().bucket(bucket).key(path).build());
            return Optional.of(new RawObject(path, meta.contentLength(), meta.lastModified(), meta.contentType(), extras(meta.storageClassAsString(), meta.eTag())));
        } catch (NoSuchKeyException e) {
            return Optional.empty();
        } catch (S3Exception e) {
            if (e.statusCode() == 404) return Optional.empty();
            throw e;
        }
    }

    @Override
    public String url(String path, Duration expiresIn) {
        if (expiresIn != null) {
            return presigner.presignGetObject(GetObjectPresignRequest.builder()
                    .signatureDuration(expiresIn).getObjectRequest(r -> r.bucket(bucket).key(path)).build()).url().toString();
        }
        String base = endpoint == null ? "https://" + bucket + ".s3.amazonaws.com" : endpoint.replaceAll("/+$", "") + "/" + bucket;
        return base + "/" + path;
    }

    private static Map<String, String> extras(String storageClass, String etag) {
        Map<String, String> metadata = new LinkedHashMap<>();
        metadata.put("storageClass", storageClass == null ? "STANDARD" : storageClass);
        if (etag != null) metadata.put("etag", etag.replace("\"", ""));
        return metadata;
    }
}
