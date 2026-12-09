using System.Net;
using System.Text.Json.Nodes;
using ImageLibrary.Api.Stores;

namespace ImageLibrary.Api.Tests;

public class ServiceTests
{
    [Fact]
    public async Task ClampsAndCleansInputBeforeCallingTheStore()
    {
        var store = new StubStore();
        var service = new ImageService(store, 10);
        await service.ListAsync("/a//b/", 0, 9999, "", "  hello ");
        Assert.Equal(new ListRequest("a/b", 1, 200, null, "hello"), store.Requests[0]);
        await service.ListAsync("", null, null, "tok", null);
        Assert.Equal(new ListRequest("", 1, 10, "tok", null), store.Requests[1]);
    }

    [Fact]
    public async Task BuildsTheContractBodyWithATotal()
    {
        var image = new StoredImage("a b/p.jpg", 5, null, "image/jpeg");
        var body = await new ImageService(new StubStore(new Listing([new Folder("a b", "a b", 2)], [image], 7))).ListAsync("", 1, 5, null, null);
        Assert.Equal(new FolderDto("a b/", "a b", 2), body.Folders.Single());
        Assert.Equal("/api/images/file?path=a%20b%2Fp.jpg", body.Items.Single().Src);
        Assert.Equal(("p", "image/jpeg", 5L), (body.Items[0].Title, body.Items[0].ContentType, body.Items[0].SizeBytes));
        Assert.Equal(7, body.TotalCount);
        Assert.Null(body.NextToken);
    }

    [Fact]
    public async Task CursorStoresReturnANextTokenAndNoTotal()
    {
        var body = await new ImageService(new StubStore(new Listing([], [], null, "n1"))).ListAsync("", 1, 5, null, null);
        Assert.Equal("n1", body.NextToken);
        Assert.Null(body.TotalCount);
    }

    [Fact]
    public void ADirectUrlReplacesTheFileRoute()
    {
        Assert.Equal("https://s/a.jpg", ImageService.ToItem(new StoredImage("a.jpg", Url: "https://s/a.jpg")).Src);
        Assert.Equal("/api/images/file?path=%C3%A9%2F%C3%BC.jpg", ImageService.FileUrl("é/ü.jpg"));
    }

    [Fact]
    public async Task ItemIsNotFoundWhenTheStoreSaysSo() =>
        await Assert.ThrowsAsync<NotFoundException>(() => new ImageService(new StubStore()).ItemAsync("x.jpg"));
}

public class AppTests
{
    private static HttpClient Client(Dictionary<string, string?>? settings = null) => Backend.App(settings).CreateClient();

    private static async Task<JsonObject> Json(HttpResponseMessage response) => JsonNode.Parse(await response.Content.ReadAsStringAsync())!.AsObject();

    [Theory]
    [InlineData("../etc")]
    [InlineData("a/../..")]
    [InlineData("a%5Cb")]
    public async Task BadPathsAre400WithAPlainMessage(string path)
    {
        var response = await Client().GetAsync($"/api/images?path={path}");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("Invalid path.", (await Json(response))["error"]!.GetValue<string>());
    }

    [Fact]
    public async Task MissingFolderAndImageAre404()
    {
        using var client = Client();
        var folder = await client.GetAsync("/api/images?path=missing");
        Assert.Equal(HttpStatusCode.NotFound, folder.StatusCode);
        Assert.Equal("Folder not found.", (await Json(folder))["error"]!.GetValue<string>());
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/images/item?id=missing.jpg")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/images/file?path=notes.txt")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/images/file?path=../x")).StatusCode);
    }

    [Fact]
    public async Task JunkNumbersFallBackToDefaults()
    {
        var body = await Json(await Client().GetAsync("/api/images?page=x&pageSize=-4"));
        Assert.Equal((1, 1), (body["page"]!.GetValue<int>(), body["pageSize"]!.GetValue<int>())); // -4 is clamped to the minimum
    }

    [Theory]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    [InlineData("PATCH")]
    public async Task OnlyGetIsAllowed(string method)
    {
        using var client = Client();
        var response = await client.SendAsync(new HttpRequestMessage(new HttpMethod(method), "/api/images"));
        Assert.Equal(HttpStatusCode.MethodNotAllowed, response.StatusCode);
    }

    [Fact]
    public async Task ItemReturnsOneImage()
    {
        var body = await Json(await Client().GetAsync("/api/images/item?id=nature/aurora.jpg"));
        Assert.Equal("nature/aurora.jpg", body["id"]!.GetValue<string>());
        Assert.Equal("image/jpeg", body["contentType"]!.GetValue<string>());
        Assert.True(body["sizeBytes"]!.GetValue<long>() > 0);
    }

    [Fact]
    public async Task CorsAllowsTheConfiguredOriginOnly()
    {
        using var client = Client();
        var allowed = await client.SendAsync(new HttpRequestMessage(HttpMethod.Get, "/api/images") { Headers = { { "Origin", "http://site.test" } } });
        Assert.Equal("http://site.test", allowed.Headers.GetValues("Access-Control-Allow-Origin").Single());
        Assert.Equal("true", allowed.Headers.GetValues("Access-Control-Allow-Credentials").Single());
        var other = await client.SendAsync(new HttpRequestMessage(HttpMethod.Get, "/api/images") { Headers = { { "Origin", "http://evil.test" } } });
        Assert.False(other.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task SearchThroughTheApp()
    {
        var body = await Json(await Client().GetAsync("/api/images?path=nature&q=CAN"));
        Assert.Equal(["nature/canyon.png"], body["items"]!.AsArray().Select(i => i!["id"]!.GetValue<string>()));
        Assert.Empty(body["folders"]!.AsArray());
    }

    [Fact]
    public async Task AMissingRootIsNotFoundWithoutLeakingThePath()
    {
        // A root that does not exist: the folder is "not found", and the message must not leak the path.
        var response = await Client(new() { ["LOCAL_ROOT"] = "/definitely/not/here" }).GetAsync("/api/images");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.DoesNotContain("definitely", await response.Content.ReadAsStringAsync());
    }
}

public class FileRouteTests
{
    private static HttpClient Client() => Backend.App().CreateClient();

    [Fact]
    public async Task ServesTheWholeFileWithValidators()
    {
        var response = await Client().GetAsync("/api/images/file?path=nature/aurora.jpg");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/jpeg", response.Content.Headers.ContentType!.MediaType);
        Assert.Contains("bytes", response.Headers.AcceptRanges);
        Assert.NotNull(response.Headers.ETag);
        var bytes = await response.Content.ReadAsByteArrayAsync();
        Assert.Equal(response.Content.Headers.ContentLength, bytes.Length);
        Assert.Equal([0xFF, 0xD8], bytes[..2]); // a real JPEG
    }

    [Fact]
    public async Task ServesAByteRange()
    {
        using var client = Client();
        var whole = await client.GetByteArrayAsync("/api/images/file?path=nature/aurora.jpg");
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/images/file?path=nature/aurora.jpg") { Headers = { Range = new(2, 11) } };
        var part = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.PartialContent, part.StatusCode);
        Assert.Equal(whole[2..12], await part.Content.ReadAsByteArrayAsync());
        Assert.Equal($"bytes 2-11/{whole.Length}", part.Content.Headers.ContentRange!.ToString());
    }

    [Fact]
    public async Task AnUnsatisfiableRangeIs416()
    {
        using var client = Client();
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/images/file?path=logo.svg") { Headers = { Range = new(99999, null) } };
        Assert.Equal(HttpStatusCode.RequestedRangeNotSatisfiable, (await client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task ETagRevalidationGives304()
    {
        using var client = Client();
        var first = await client.GetAsync("/api/images/file?path=logo.svg");
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/images/file?path=logo.svg") { Headers = { IfNoneMatch = { first.Headers.ETag! } } };
        var again = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.NotModified, again.StatusCode);
    }

    [Fact]
    public async Task SvgHasItsOwnContentType() =>
        Assert.Equal("image/svg+xml", (await Client().GetAsync("/api/images/file?path=logo.svg")).Content.Headers.ContentType!.MediaType);

    [Fact]
    public async Task ACloudStyleStoreHasNoFileRoute()
    {
        using var factory = Backend.App().WithWebHostBuilder(b => b.ConfigureServices(services =>
        {
            services.RemoveAll<IImageStore>();
            services.AddSingleton<IImageStore>(new StubStore());
        }));
        var response = await factory.CreateClient().GetAsync("/api/images/file?path=a.jpg");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("direct URLs", await response.Content.ReadAsStringAsync());
    }
}
