namespace ImageLibrary.Api;

public sealed record Settings
{
    public string Provider { get; init; } = "local";
    public string LocalRoot { get; init; } = "../sample-images";
    public string AzureConnectionString { get; init; } = "";
    public string AzureContainer { get; init; } = "images";
    public string S3Bucket { get; init; } = "";
    public string? S3Region { get; init; }
    public string? S3EndpointUrl { get; init; }
    public int PageSize { get; init; } = 24;
    public string[] CorsOrigins { get; init; } = ["http://localhost:5173"];
    /// <summary>"signed" makes cloud URLs time-limited.</summary>
    public string AccessMode { get; init; } = "public";
    public string ImageTypes { get; init; } = Api.ImageTypes.Default;

    public bool Signed => AccessMode == "signed";

    /// <summary>Reads configuration. Keys are the same names the other backends use as environment variables.</summary>
    public static Settings From(Func<string, string?> read)
    {
        var d = new Settings();
        var origins = (read("CORS_ORIGINS") ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return new Settings
        {
            Provider = (read("STORAGE_PROVIDER") ?? d.Provider).ToLowerInvariant(),
            LocalRoot = read("LOCAL_ROOT") ?? d.LocalRoot,
            AzureConnectionString = read("AZURE_STORAGE_CONNECTION_STRING") ?? "",
            AzureContainer = read("AZURE_CONTAINER") ?? d.AzureContainer,
            S3Bucket = read("S3_BUCKET") ?? "",
            S3Region = Blank(read("S3_REGION")),
            S3EndpointUrl = Blank(read("S3_ENDPOINT_URL")),
            PageSize = int.TryParse(read("PAGE_SIZE"), out var size) ? size : d.PageSize,
            CorsOrigins = origins.Length > 0 ? origins : d.CorsOrigins,
            AccessMode = (read("ACCESS_MODE") ?? d.AccessMode).ToLowerInvariant(),
            ImageTypes = read("IMAGE_TYPES") ?? d.ImageTypes,
        };
    }

    private static string? Blank(string? value) => string.IsNullOrEmpty(value) ? null : value;
}
