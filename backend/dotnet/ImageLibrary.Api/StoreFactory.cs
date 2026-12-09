using ImageLibrary.Api.Stores;

namespace ImageLibrary.Api;

/// <summary>Chooses the storage provider from settings. A new store is a new entry here, nothing else changes.</summary>
public static class StoreFactory
{
    public static readonly IReadOnlyDictionary<string, Func<Settings, ImageFilter, TimeProvider, IImageStore>> Providers =
        new Dictionary<string, Func<Settings, ImageFilter, TimeProvider, IImageStore>>
        {
            ["local"] = (s, f, _) => new LocalImageStore(s.LocalRoot, f),
            ["azure"] = (s, f, clock) =>
            {
                if (s.AzureConnectionString == "") throw new InvalidOperationException("STORAGE_PROVIDER=azure needs AZURE_STORAGE_CONNECTION_STRING.");
                return new CloudImageStore(AzureGateway.FromConnectionString(s.AzureConnectionString, s.AzureContainer, clock), f, s.Signed, clock);
            },
            ["s3"] = (s, f, clock) =>
            {
                if (s.S3Bucket == "") throw new InvalidOperationException("STORAGE_PROVIDER=s3 needs S3_BUCKET.");
                return new CloudImageStore(S3Gateway.Create(s.S3Bucket, s.S3Region, s.S3EndpointUrl), f, s.Signed, clock);
            },
        };

    public static IImageStore Build(Settings settings, TimeProvider clock)
    {
        if (!Providers.TryGetValue(settings.Provider, out var factory))
            throw new InvalidOperationException($"Unknown STORAGE_PROVIDER '{settings.Provider}'. Use one of: {string.Join(", ", Providers.Keys)}.");
        return factory(settings, new ImageFilter(settings.ImageTypes), clock);
    }
}
