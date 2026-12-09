namespace ImageLibrary.Api.Stores;

/// <summary>Read-only. There is deliberately no way to write, rename or delete.</summary>
public interface IImageStore
{
    Task<Listing> ListAsync(ListRequest request, CancellationToken ct = default);

    Task<StoredImage?> StatAsync(string path, CancellationToken ct = default);
}

public sealed record OpenedFile(Stream Content, long Length, string ContentType, string ETag);

/// <summary>Only stores that hold the bytes themselves (local disk) have this; cloud stores hand out URLs.</summary>
public interface IFileSource
{
    OpenedFile Open(string path);
}
