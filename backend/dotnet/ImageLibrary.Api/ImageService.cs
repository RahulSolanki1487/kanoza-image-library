using System.Text.Json.Serialization;
using ImageLibrary.Api.Stores;

namespace ImageLibrary.Api;

public sealed record FolderDto(string Id, string Name, [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Count);

public sealed record ItemDto(
    string Id, string Title, string Src,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ContentType,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] long? SizeBytes,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ModifiedAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyDictionary<string, string>? Metadata,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ExpiresAt);

public sealed record ListDto(
    IReadOnlyList<FolderDto> Folders, IReadOnlyList<ItemDto> Items, int Page, int PageSize,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? TotalCount,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? NextToken);

/// <summary>Turns a validated request into the contract's JSON. Holds no storage logic of its own.</summary>
public sealed class ImageService(IImageStore store, int defaultPageSize = 24)
{
    public const int MaxPageSize = 200;

    public async Task<ListDto> ListAsync(string? path, int? page, int? pageSize, string? token, string? query, CancellationToken ct = default)
    {
        var size = Math.Min(Math.Max(1, pageSize ?? defaultPageSize), MaxPageSize);
        var number = Math.Max(1, page ?? 1);
        var q = query?.Trim();
        var listing = await store.ListAsync(new ListRequest(PathRules.Normalize(path), number, size, string.IsNullOrEmpty(token) ? null : token, string.IsNullOrEmpty(q) ? null : q), ct);
        return new ListDto(
            listing.Folders.Select(f => new FolderDto(f.Path + "/", f.Name, f.Count)).ToList(),
            listing.Images.Select(ToItem).ToList(),
            number, size, listing.Total, string.IsNullOrEmpty(listing.NextCursor) ? null : listing.NextCursor);
    }

    public async Task<ItemDto> ItemAsync(string? id, CancellationToken ct = default) =>
        ToItem(await store.StatAsync(PathRules.Normalize(id), ct) ?? throw new NotFoundException("Image not found."));

    public static string FileUrl(string path) => "/api/images/file?path=" + Uri.EscapeDataString(path);

    public static ItemDto ToItem(StoredImage image) => new(
        image.Path, ImageTypes.TitleFor(image.Path), image.Url ?? FileUrl(image.Path), image.ContentType, image.Size,
        Iso(image.Modified), image.Metadata is { Count: > 0 } ? image.Metadata : null, Iso(image.ExpiresAt));

    private static string? Iso(DateTimeOffset? moment) => moment?.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
}
