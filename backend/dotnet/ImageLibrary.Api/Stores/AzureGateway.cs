using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;

namespace ImageLibrary.Api.Stores;

/// <summary>IObjectGateway over Azure.Storage.Blobs. Use a read-only identity (Storage Blob Data Reader, or a list+read SAS).</summary>
public sealed class AzureGateway(BlobContainerClient container, TimeProvider clock) : IObjectGateway
{
    public static AzureGateway FromConnectionString(string connectionString, string container, TimeProvider clock) =>
        new(new BlobContainerClient(connectionString, container), clock);

    public async Task<RawPage> ListAsync(string prefix, string? cursor, int limit, CancellationToken ct = default)
    {
        var pages = container.GetBlobsByHierarchyAsync(BlobTraits.None, BlobStates.None, "/", prefix == "" ? null : prefix, ct).AsPages(cursor, limit);
        await foreach (var page in pages.WithCancellation(ct))
        {
            var prefixes = page.Values.Where(v => v.IsPrefix).Select(v => v.Prefix).ToList();
            var objects = page.Values.Where(v => v.IsBlob).Select(v => ToRaw(v.Blob.Name, v.Blob.Properties)).ToList();
            return new RawPage(prefixes, objects, string.IsNullOrEmpty(page.ContinuationToken) ? null : page.ContinuationToken);
        }
        return new RawPage([], []);
    }

    public async Task<RawObject?> HeadAsync(string path, CancellationToken ct = default)
    {
        try
        {
            var properties = (await container.GetBlobClient(path).GetPropertiesAsync(cancellationToken: ct)).Value;
            var metadata = new Dictionary<string, string>();
            if (properties.AccessTier is { } tier) metadata["accessTier"] = tier;
            metadata["etag"] = properties.ETag.ToString().Trim('"');
            return new RawObject(path, properties.ContentLength, properties.LastModified, properties.ContentType, metadata);
        }
        catch (Azure.RequestFailedException e) when (e.Status == 404)
        {
            return null;
        }
    }

    public string Url(string path, TimeSpan? expiresIn)
    {
        var blob = container.GetBlobClient(path);
        if (expiresIn is null) return blob.Uri.ToString();
        if (!blob.CanGenerateSasUri) throw new InvalidOperationException("ACCESS_MODE=signed needs a connection string with the account key.");
        return blob.GenerateSasUri(BlobSasPermissions.Read, clock.GetUtcNow() + expiresIn.Value).ToString();
    }

    private static RawObject ToRaw(string name, BlobItemProperties properties)
    {
        var metadata = new Dictionary<string, string>();
        if (properties.AccessTier is { } tier) metadata["accessTier"] = tier.ToString();
        if (properties.ETag is { } etag) metadata["etag"] = etag.ToString().Trim('"');
        return new RawObject(name, properties.ContentLength, properties.LastModified, properties.ContentType, metadata);
    }
}
