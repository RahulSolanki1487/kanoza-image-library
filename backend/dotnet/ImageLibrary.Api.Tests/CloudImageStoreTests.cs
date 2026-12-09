using ImageLibrary.Api.Stores;

namespace ImageLibrary.Api.Tests;

public class CloudImageStoreTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static (FakeGateway Gateway, CloudImageStore Store) Make(string[] entries, bool signed = false, TimeSpan? lifetime = null)
    {
        var gateway = new FakeGateway(entries);
        return (gateway, new CloudImageStore(gateway, new ImageFilter(), signed, new FixedClock(Now), lifetime));
    }

    private static Task<Listing> Ask(CloudImageStore store, int size = 3, string? cursor = null, string folder = "", string? query = null) =>
        store.ListAsync(new ListRequest(folder, 1, size, cursor, query));

    [Fact]
    public async Task ListsImagesAndFoldersWithDirectUrls()
    {
        var (_, store) = Make(["a.jpg", "docs/", "pics/"]);
        var listing = await Ask(store);
        Assert.Equal([("a.jpg", "https://store/a.jpg", (DateTimeOffset?)null)], listing.Images.Select(i => (i.Path, i.Url, i.ExpiresAt)));
        Assert.Equal([("docs", "docs", (int?)null), ("pics", "pics", null)], listing.Folders.Select(f => (f.Path, f.Name, f.Count)));
        Assert.Null(listing.Total);
        Assert.Null(listing.NextCursor);
    }

    [Fact]
    public async Task KeepsListingPastNonImagesAndAsksOnlyForWhatIsMissing()
    {
        var (gateway, store) = Make(["a.jpg", "n.txt", "n2.txt", "b.png", "c.gif", "d.webp"]);
        var listing = await Ask(store, 3);
        Assert.Equal(["a.jpg", "b.png", "c.gif"], listing.Images.Select(i => i.Path));
        Assert.Equal([3, 2], gateway.Calls.Select(c => c.Limit));
        Assert.Equal("5", listing.NextCursor); // resumes right after the last image used
    }

    [Fact]
    public async Task PagesThroughEverythingExactlyOnceByCursor()
    {
        var entries = Enumerable.Range(0, 20).Select(n => n % 3 != 0 ? $"{n:00}.jpg" : $"{n:00}.txt").ToArray();
        var (_, store) = Make(entries);
        var seen = new List<string>();
        string? cursor = null;
        for (var i = 0; i < 30; i++)
        {
            var listing = await Ask(store, 4, cursor);
            seen.AddRange(listing.Images.Select(x => x.Path));
            cursor = listing.NextCursor;
            if (cursor is null) break;
        }
        Assert.Equal(entries.Where(e => e.EndsWith(".jpg")), seen);
    }

    [Fact]
    public async Task GivesUpAfterTenRequestsWithACursor()
    {
        var (gateway, store) = Make(Enumerable.Range(0, 50).Select(n => $"{n}.txt").ToArray());
        var listing = await Ask(store, 2);
        Assert.Equal(CloudImageStore.MaxRequests, gateway.Calls.Count);
        Assert.Empty(listing.Images);
        Assert.Equal("20", listing.NextCursor);
    }

    [Fact]
    public async Task SearchFiltersByTitleAndHidesFolders()
    {
        var (_, store) = Make(["sunset.jpg", "sunrise.jpg", "moon.jpg", "x/"]);
        var listing = await Ask(store, 10, query: "SUN");
        Assert.Equal(["sunset.jpg", "sunrise.jpg"], listing.Images.Select(i => i.Path));
        Assert.Empty(listing.Folders);
    }

    [Fact]
    public async Task UsesTheFolderAsAPrefix()
    {
        var (gateway, store) = Make([]);
        await Ask(store, folder: "a/b");
        Assert.Equal("a/b/", gateway.Calls[0].Prefix);
    }

    [Fact]
    public async Task IgnoresFolderPlaceholderObjects()
    {
        var (_, store) = Make(["pics/"]);
        Assert.Empty((await Ask(store)).Images);
    }

    [Fact]
    public async Task SignedModeIssuesTimeLimitedUrlsWithAnExpiry()
    {
        var (_, store) = Make(["a.jpg"], signed: true, lifetime: TimeSpan.FromMinutes(10));
        var image = (await Ask(store)).Images.Single();
        Assert.Equal("https://store/a.jpg?sig=600", image.Url);
        Assert.Equal(Now.AddMinutes(10), image.ExpiresAt);
    }

    [Fact]
    public async Task StatReturnsImagesOnly()
    {
        var (_, store) = Make(["a.jpg", "n.txt"]);
        Assert.Equal("https://store/a.jpg", (await store.StatAsync("a.jpg"))!.Url);
        Assert.Null(await store.StatAsync("n.txt"));
        Assert.Null(await store.StatAsync("missing.jpg"));
    }

    [Fact]
    public async Task ProviderExtrasFlowThroughAsMetadata()
    {
        var (_, store) = Make(["a.jpg"]);
        Assert.Equal("STANDARD", (await Ask(store)).Images[0].Metadata!["storageClass"]);
    }
}
