using Amazon.S3;
using Amazon.S3.Model;

namespace ImageLibrary.Api.Stores;

/// <summary>IObjectGateway over AWSSDK.S3. Grant only s3:ListBucket and s3:GetObject. Set a service URL for MinIO and friends.</summary>
public sealed class S3Gateway(IAmazonS3 client, string bucket, string? publicBase = null) : IObjectGateway
{
    public static S3Gateway Create(string bucket, string? region, string? endpointUrl)
    {
        var config = new AmazonS3Config { ForcePathStyle = endpointUrl is not null };
        if (endpointUrl is not null) config.ServiceURL = endpointUrl;
        else if (region is not null) config.RegionEndpoint = Amazon.RegionEndpoint.GetBySystemName(region);
        return new S3Gateway(new AmazonS3Client(config), bucket, endpointUrl);
    }

    public async Task<RawPage> ListAsync(string prefix, string? cursor, int limit, CancellationToken ct = default)
    {
        var response = await client.ListObjectsV2Async(
            new ListObjectsV2Request { BucketName = bucket, Prefix = prefix, Delimiter = "/", MaxKeys = limit, ContinuationToken = cursor }, ct);
        return new RawPage(
            response.CommonPrefixes ?? [],
            (response.S3Objects ?? []).Select(o => new RawObject(o.Key, o.Size, new DateTimeOffset(o.LastModified), null,
                new Dictionary<string, string> { ["storageClass"] = o.StorageClass?.Value ?? "STANDARD", ["etag"] = o.ETag?.Trim('"') ?? "" })).ToList(),
            string.IsNullOrEmpty(response.NextContinuationToken) ? null : response.NextContinuationToken);
    }

    public async Task<RawObject?> HeadAsync(string path, CancellationToken ct = default)
    {
        try
        {
            var meta = await client.GetObjectMetadataAsync(bucket, path, ct);
            return new RawObject(path, meta.ContentLength, new DateTimeOffset(meta.LastModified), meta.Headers.ContentType,
                new Dictionary<string, string> { ["storageClass"] = meta.StorageClass?.Value ?? "STANDARD", ["etag"] = meta.ETag?.Trim('"') ?? "" });
        }
        catch (AmazonS3Exception e) when (e.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public string Url(string path, TimeSpan? expiresIn)
    {
        if (expiresIn is not null)
            return client.GetPreSignedURL(new GetPreSignedUrlRequest { BucketName = bucket, Key = path, Expires = DateTime.UtcNow + expiresIn.Value });
        var baseUrl = publicBase is null ? $"https://{bucket}.s3.amazonaws.com" : $"{publicBase.TrimEnd('/')}/{bucket}";
        return $"{baseUrl}/{path}";
    }
}
