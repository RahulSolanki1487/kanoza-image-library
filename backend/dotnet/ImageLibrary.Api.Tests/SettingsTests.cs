namespace ImageLibrary.Api.Tests;

public class SettingsTests
{
    private static Settings From(Dictionary<string, string> values) => Settings.From(key => values.GetValueOrDefault(key));

    [Fact]
    public void Defaults()
    {
        var s = From([]);
        Assert.Equal(("local", 24, "public", false), (s.Provider, s.PageSize, s.AccessMode, s.Signed));
    }

    [Fact]
    public void ReadsTheEnvironment()
    {
        var s = From(new()
        {
            ["STORAGE_PROVIDER"] = "S3", ["S3_BUCKET"] = "b", ["S3_REGION"] = "eu-west-1", ["S3_ENDPOINT_URL"] = "http://minio:9000",
            ["PAGE_SIZE"] = "50", ["CORS_ORIGINS"] = "http://a.test, http://b.test", ["ACCESS_MODE"] = "Signed", ["LOCAL_ROOT"] = "/data",
        });
        Assert.Equal(("s3", "b", "eu-west-1", "http://minio:9000", 50), (s.Provider, s.S3Bucket, s.S3Region, s.S3EndpointUrl, s.PageSize));
        Assert.Equal(["http://a.test", "http://b.test"], s.CorsOrigins);
        Assert.True(s.Signed);
        Assert.Equal("/data", s.LocalRoot);
    }

    [Fact]
    public void BuildsTheLocalStore() =>
        Assert.IsType<Stores.LocalImageStore>(StoreFactory.Build(new Settings { LocalRoot = "." }, TimeProvider.System));

    [Fact]
    public void UnknownProviderSaysWhatIsAvailable()
    {
        var error = Assert.Throws<InvalidOperationException>(() => StoreFactory.Build(new Settings { Provider = "ftp" }, TimeProvider.System));
        Assert.Contains("Unknown STORAGE_PROVIDER 'ftp'", error.Message);
        Assert.Contains("local", error.Message);
    }

    [Theory]
    [InlineData("azure", "AZURE_STORAGE_CONNECTION_STRING")]
    [InlineData("s3", "S3_BUCKET")]
    public void CloudProvidersNameTheMissingSetting(string provider, string variable) =>
        Assert.Contains(variable, Assert.Throws<InvalidOperationException>(() => StoreFactory.Build(new Settings { Provider = provider }, TimeProvider.System)).Message);

    [Fact]
    public void EveryDocumentedProviderIsRegistered() =>
        Assert.Equal(["azure", "local", "s3"], StoreFactory.Providers.Keys.Order());
}
