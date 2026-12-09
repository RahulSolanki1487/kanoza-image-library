using System.Text.Json.Nodes;
using ImageLibrary.Api;
using ImageLibrary.Api.Stores;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ImageLibrary.Api.Tests;

public static class Backend
{
    /// <summary>`backend/`, found by walking up from the test output folder.</summary>
    public static readonly string Root = Find(AppContext.BaseDirectory);
    public static string Samples => Path.Combine(Root, "sample-images");
    public static string Fixtures => Path.Combine(Root, "contract-fixtures");

    private static string Find(string start)
    {
        for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            if (Directory.Exists(Path.Combine(dir.FullName, "contract-fixtures"))) return dir.FullName;
        throw new DirectoryNotFoundException("backend/contract-fixtures not found above " + start);
    }

    public static IEnumerable<JsonObject> LoadFixtures() =>
        Directory.GetFiles(Fixtures, "*.json").Order().Select(f => JsonNode.Parse(File.ReadAllText(f))!.AsObject());

    public static WebApplicationFactory<Program> App(Dictionary<string, string?>? settings = null)
    {
        var all = new Dictionary<string, string?> { ["LOCAL_ROOT"] = Samples, ["CORS_ORIGINS"] = "http://site.test" };
        foreach (var (key, value) in settings ?? []) all[key] = value;
        return new WebApplicationFactory<Program>().WithWebHostBuilder(b => { foreach (var (k, v) in all) b.UseSetting(k, v); });
    }
}

public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

/// <summary>A bucket in memory: entries are listed in order, `limit` at a time, with an index as the cursor.</summary>
public sealed class FakeGateway(params string[] entries) : IObjectGateway
{
    public List<(string Prefix, string? Cursor, int Limit)> Calls { get; } = [];

    public Task<RawPage> ListAsync(string prefix, string? cursor, int limit, CancellationToken ct = default)
    {
        Calls.Add((prefix, cursor, limit));
        var start = int.Parse(cursor ?? "0");
        var chunk = entries.Skip(start).Take(limit).ToList();
        var end = start + chunk.Count;
        return Task.FromResult(new RawPage(
            chunk.Where(e => e.EndsWith('/')).ToList(),
            chunk.Where(e => !e.EndsWith('/')).Select(e => new RawObject(e, 10, null, null, new Dictionary<string, string> { ["storageClass"] = "STANDARD" })).ToList(),
            end < entries.Length ? end.ToString() : null));
    }

    public Task<RawObject?> HeadAsync(string path, CancellationToken ct = default) =>
        Task.FromResult(entries.Contains(path) ? new RawObject(path, 10) : null);

    public string Url(string path, TimeSpan? expiresIn) => $"https://store/{path}" + (expiresIn is { } e ? $"?sig={(int)e.TotalSeconds}" : "");
}

public sealed class StubStore(Listing? listing = null, StoredImage? image = null) : IImageStore
{
    public List<ListRequest> Requests { get; } = [];

    public Task<Listing> ListAsync(ListRequest request, CancellationToken ct = default)
    {
        Requests.Add(request);
        return Task.FromResult(listing ?? new Listing([], []));
    }

    public Task<StoredImage?> StatAsync(string path, CancellationToken ct = default) => Task.FromResult(image);
}
