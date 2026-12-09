namespace ImageLibrary.Api.Tests;

public class PathRulesTests
{
    [Theory]
    [InlineData("", "")]
    [InlineData("/", "")]
    [InlineData("a", "a")]
    [InlineData("a/b/", "a/b")]
    [InlineData("/a//b", "a/b")]
    [InlineData("./a/./b", "a/b")]
    [InlineData("a b/ü", "a b/ü")]
    public void Normalises(string raw, string expected) => Assert.Equal(expected, PathRules.Normalize(raw));

    [Theory]
    [InlineData("..")]
    [InlineData("../x")]
    [InlineData("a/../b")]
    [InlineData("a/..")]
    [InlineData("a\\b")]
    [InlineData("..\\x")]
    [InlineData("C:/x")]
    [InlineData("a\0b")]
    [InlineData("a/b/../../..")]
    public void RejectsEscapesAndOddities(string raw) => Assert.Throws<BadPathException>(() => PathRules.Normalize(raw));

    [Fact]
    public void NullIsTheRoot() => Assert.Equal("", PathRules.Normalize(null));

    [Fact]
    public void ResolveInsideStaysInRoot()
    {
        using var dir = new TempDir();
        Directory.CreateDirectory(Path.Combine(dir.Path, "a"));
        Assert.EndsWith("a", PathRules.ResolveInside(dir.Path, "a"));
        Assert.Equal(PathRules.ResolveInside(dir.Path, ""), PathRules.ResolveInside(dir.Path, "."));
        Assert.Throws<BadPathException>(() => PathRules.ResolveInside(dir.Path, "../outside"));
    }

    [Fact]
    public void RefusesASymlinkThatLeavesTheRoot()
    {
        using var dir = new TempDir();
        var outside = Directory.CreateDirectory(Path.Combine(dir.Path, "outside")).FullName;
        var root = Directory.CreateDirectory(Path.Combine(dir.Path, "root")).FullName;
        try { Directory.CreateSymbolicLink(Path.Combine(root, "link"), outside); }
        catch (Exception e) when (e is UnauthorizedAccessException or IOException) { return; } // this account cannot create symlinks
        Assert.Throws<BadPathException>(() => PathRules.ResolveInside(root, "link"));
        Assert.Throws<BadPathException>(() => PathRules.ResolveInside(root, "link/inner.jpg"));
    }
}

public sealed class TempDir : IDisposable
{
    public string Path { get; } = Directory.CreateTempSubdirectory("kanoza-").FullName;

    public void Dispose()
    {
        try { Directory.Delete(Path, true); } catch (IOException) { }
    }
}
