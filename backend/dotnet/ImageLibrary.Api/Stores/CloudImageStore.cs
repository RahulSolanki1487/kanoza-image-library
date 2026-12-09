namespace ImageLibrary.Api.Stores;

public sealed record RawObject(string Path, long? Size = null, DateTimeOffset? Modified = null, string? ContentType = null, IReadOnlyDictionary<string, string>? Metadata = null);

public sealed record RawPage(IReadOnlyList<string> Prefixes, IReadOnlyList<RawObject> Objects, string? NextCursor = null);

/// <summary>The few storage calls we need. The SDK adapters implement this; tests use an in-memory fake.</summary>
public interface IObjectGateway
{
    Task<RawPage> ListAsync(string prefix, string? cursor, int limit, CancellationToken ct = default);

    Task<RawObject?> HeadAsync(string path, CancellationToken ct = default);

    /// <summary>A direct URL; with <paramref name="expiresIn"/> a signed, time-limited one.</summary>
    string Url(string path, TimeSpan? expiresIn);
}

/// <summary>Pages by cursor (cloud listings have no total) and keeps listing until the page is full.</summary>
public sealed class CloudImageStore(IObjectGateway gateway, ImageFilter filter, bool signed, TimeProvider clock, TimeSpan? linkLifetime = null) : IImageStore
{
    public const int MaxRequests = 10;
    private readonly TimeSpan _lifetime = linkLifetime ?? TimeSpan.FromHours(1);

    public async Task<Listing> ListAsync(ListRequest request, CancellationToken ct = default)
    {
        var prefix = request.Folder == "" ? "" : request.Folder + "/";
        var needle = request.Query ?? "";
        var images = new List<StoredImage>();
        var folders = new Dictionary<string, Folder>();
        var cursor = request.Cursor;
        for (var i = 0; i < MaxRequests; i++)
        {
            var page = await gateway.ListAsync(prefix, cursor, request.PageSize - images.Count, ct);
            foreach (var name in page.Prefixes)
            {
                var path = name.TrimEnd('/');
                folders.TryAdd(path, new Folder(path, path[(path.LastIndexOf('/') + 1)..]));
            }
            foreach (var raw in page.Objects)
            {
                if (raw.Path.EndsWith('/') || !filter.Accepts(raw.Path)) continue;
                if (needle != "" && !ImageTypes.TitleFor(raw.Path).Contains(needle, StringComparison.OrdinalIgnoreCase)) continue;
                images.Add(ToStored(raw));
            }
            cursor = page.NextCursor;
            if (cursor is null || images.Count >= request.PageSize) break;
        }
        return new Listing(needle == "" ? folders.Values.ToList() : [], images, null, cursor);
    }

    public async Task<StoredImage?> StatAsync(string path, CancellationToken ct = default)
    {
        var raw = filter.Accepts(path) ? await gateway.HeadAsync(path, ct) : null;
        return raw is null ? null : ToStored(raw);
    }

    private StoredImage ToStored(RawObject raw) => new(
        raw.Path, raw.Size, raw.Modified, raw.ContentType ?? ImageTypes.ContentTypeFor(raw.Path), raw.Metadata,
        gateway.Url(raw.Path, signed ? _lifetime : null), signed ? clock.GetUtcNow() + _lifetime : null);
}
