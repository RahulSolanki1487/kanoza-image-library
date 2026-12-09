using ImageLibrary.Api.Stores;

namespace ImageLibrary.Api.Tests;

public sealed class LocalImageStoreTests : IDisposable
{
    private readonly TempDir _dir = new();
    private readonly LocalImageStore _store;

    public LocalImageStoreTests()
    {
        Directory.CreateDirectory(Path.Combine(_dir.Path, "b"));
        Directory.CreateDirectory(Path.Combine(_dir.Path, "A"));
        foreach (var name in new[] { "z.jpg", "Y.PNG", "m.txt", "a.svg", "b/one.jpg", "b/two.heic", "A/x.gif" })
            File.WriteAllText(Path.Combine(_dir.Path, name), "x");
        _store = new LocalImageStore(_dir.Path, new ImageFilter());
    }

    public void Dispose() => _dir.Dispose();

    private Task<Listing> Ask(string folder = "", int page = 1, int size = 24, string? query = null) =>
        _store.ListAsync(new ListRequest(folder, page, size, null, query));

    [Fact]
    public async Task ListsImagesSortedCaseInsensitivelyAndSkipsOtherFiles() =>
        Assert.Equal(["a.svg", "Y.PNG", "z.jpg"], (await Ask()).Images.Select(i => i.Path));

    [Fact]
    public async Task ListsFoldersSortedWithImageCounts() =>
        Assert.Equal([("A", "A", 1), ("b", "b", 2)], (await Ask()).Folders.Select(f => (f.Path, f.Name, f.Count)));

    [Fact]
    public async Task PagesByNumberAndReportsTheTotal()
    {
        var first = await Ask(page: 1, size: 2);
        var second = await Ask(page: 2, size: 2);
        Assert.Equal(["a.svg", "Y.PNG"], first.Images.Select(i => i.Path));
        Assert.Equal(["z.jpg"], second.Images.Select(i => i.Path));
        Assert.Equal(3, first.Total);
        Assert.Equal(3, second.Total);
        Assert.Null(first.NextCursor);
    }

    [Fact]
    public async Task APagePastTheEndIsEmptyNotAnError() => Assert.Empty((await Ask(page: 9)).Images);

    [Fact]
    public async Task SearchMatchesNamesAndHidesFolders()
    {
        var result = await Ask(query: "Y.p");
        Assert.Equal(["Y.PNG"], result.Images.Select(i => i.Path));
        Assert.Empty(result.Folders);
        Assert.Equal(1, result.Total);
    }

    [Fact]
    public async Task ListsInsideAFolderWithFullPaths() =>
        Assert.Equal(["b/one.jpg", "b/two.heic"], (await Ask("b")).Images.Select(i => i.Path));

    [Theory]
    [InlineData("nope")]
    [InlineData("z.jpg")]
    public async Task MissingFolderOrAFileIsNotFound(string folder) =>
        await Assert.ThrowsAsync<NotFoundException>(() => Ask(folder));

    [Fact]
    public async Task StatDescribesAnImageAndHidesEverythingElse()
    {
        var image = await _store.StatAsync("b/one.jpg");
        Assert.NotNull(image);
        Assert.Equal(1, image.Size);
        Assert.Equal("image/jpeg", image.ContentType);
        Assert.NotNull(image.Modified);
        Assert.Null(await _store.StatAsync("m.txt"));
        Assert.Null(await _store.StatAsync("missing.jpg"));
        Assert.Null(await _store.StatAsync("../x.jpg"));
        Assert.Null(await _store.StatAsync("b"));
    }

    [Fact]
    public void OpenReturnsTheBytesWithTypeAndETag()
    {
        using var opened = _store.Open("z.jpg").Content;
        var file = _store.Open("z.jpg");
        Assert.Equal((1L, "image/jpeg"), (file.Length, file.ContentType));
        Assert.StartsWith("\"", file.ETag);
        file.Content.Dispose();
        Assert.Throws<NotFoundException>(() => _store.Open("m.txt"));
    }
}
