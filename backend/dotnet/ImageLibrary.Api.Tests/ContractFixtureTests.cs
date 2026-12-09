using System.Net;
using System.Text.Json.Nodes;

namespace ImageLibrary.Api.Tests;

public class ContractFixtureTests
{
    // Cursor paging and signed URLs describe cloud-backed servers; auth is not part of this sample.
    private static readonly HashSet<string> CloudOnly = ["list-cursor", "item-refresh", "error-expired", "error-unauthorised"];

    public static TheoryData<string> Names() =>
        new(Backend.LoadFixtures().Select(f => f["name"]!.GetValue<string>()).Where(n => !CloudOnly.Contains(n)));

    /// <summary>Every field in <paramref name="expected"/> must appear in <paramref name="actual"/>; extra fields on the server side are fine.</summary>
    public static List<string> Missing(JsonNode? actual, JsonNode? expected, string at = "")
    {
        switch (expected)
        {
            case JsonArray list:
                if (actual is not JsonArray got || got.Count != list.Count) return [$"{at}: expected {list.Count} entries"];
                return list.SelectMany((e, i) => Missing(got[i], e, $"{at}[{i}]")).ToList();
            case JsonObject obj:
                if (actual is not JsonObject have) return [$"{at}: expected an object"];
                return obj.SelectMany(kv => Missing(have[kv.Key], kv.Value, $"{at}.{kv.Key}")).ToList();
            default:
                return actual?.ToJsonString() == expected?.ToJsonString() ? [] : [$"{at}: expected {expected?.ToJsonString()}, got {actual?.ToJsonString()}"];
        }
    }

    [Fact]
    public void TheSharedFixturesAreFound() => Assert.True(Backend.LoadFixtures().Count() >= 10);

    [Theory]
    [MemberData(nameof(Names))]
    public async Task ReplaysFixture(string name)
    {
        var fixture = Backend.LoadFixtures().Single(f => f["name"]!.GetValue<string>() == name);
        var request = fixture["request"]!;
        var query = string.Join('&', request["query"]!.AsObject().Select(kv => $"{kv.Key}={Uri.EscapeDataString(kv.Value!.GetValue<string>())}"));
        using var client = Backend.App().CreateClient();
        var response = await client.GetAsync($"{request["path"]!.GetValue<string>()}?{query}");
        Assert.Equal(fixture["response"]!["status"]!.GetValue<int>(), (int)response.StatusCode);
        Assert.Empty(Missing(JsonNode.Parse(await response.Content.ReadAsStringAsync()), fixture["response"]!["body"]));
    }
}
