namespace ImageLibrary.Api;

public static class ImageTypes
{
    public const string Default = "jpg,jpeg,png,gif,webp,avif,svg,heic,heif,tif,tiff";

    private static readonly Dictionary<string, string> ContentTypes = new()
    {
        ["jpg"] = "image/jpeg", ["jpeg"] = "image/jpeg", ["png"] = "image/png", ["gif"] = "image/gif", ["webp"] = "image/webp",
        ["avif"] = "image/avif", ["svg"] = "image/svg+xml", ["heic"] = "image/heic", ["heif"] = "image/heif",
        ["tif"] = "image/tiff", ["tiff"] = "image/tiff",
    };

    public static string Extension(string path)
    {
        var name = path[(path.LastIndexOf('/') + 1)..];
        var dot = name.LastIndexOf('.');
        return dot > 0 ? name[(dot + 1)..].ToLowerInvariant() : "";
    }

    public static string? ContentTypeFor(string path) => ContentTypes.GetValueOrDefault(Extension(path));

    public static string TitleFor(string path)
    {
        var name = path[(path.LastIndexOf('/') + 1)..];
        var dot = name.LastIndexOf('.');
        return dot > 0 ? name[..dot] : name;
    }
}

/// <summary>Storage cannot filter by type, so each store asks this.</summary>
public sealed class ImageFilter(string types = ImageTypes.Default)
{
    private readonly HashSet<string> _types = types.Split(',').Select(t => t.Trim().TrimStart('.').ToLowerInvariant()).Where(t => t != "").ToHashSet();

    public bool Accepts(string path) => _types.Contains(ImageTypes.Extension(path));
}

public sealed record Folder(string Path, string Name, int? Count = null);

public sealed record StoredImage(
    string Path,
    long? Size = null,
    DateTimeOffset? Modified = null,
    string? ContentType = null,
    IReadOnlyDictionary<string, string>? Metadata = null,
    string? Url = null, // a direct or signed URL; null means "serve it through /api/images/file"
    DateTimeOffset? ExpiresAt = null);

public sealed record ListRequest(string Folder, int Page, int PageSize, string? Cursor = null, string? Query = null);

/// <summary><paramref name="Total"/> is known for local disk; <paramref name="NextCursor"/> is set by stores that page by cursor.</summary>
public sealed record Listing(IReadOnlyList<Folder> Folders, IReadOnlyList<StoredImage> Images, int? Total = null, string? NextCursor = null);
