namespace ImageLibrary.Api;

/// <summary>The client sent a path that is malformed or tries to leave the root.</summary>
public sealed class BadPathException() : Exception("Invalid path.");

/// <summary>The folder or image does not exist (or is not an image).</summary>
public sealed class NotFoundException(string message) : Exception(message);

public static class PathRules
{
    /// <summary>`a/b` for `a/b/`, `/a//b`, `./a`; rejects anything that could escape or is not portable. The root is "".</summary>
    public static string Normalize(string? path)
    {
        path ??= "";
        if (path.Contains('\0') || path.Contains('\\')) throw new BadPathException();
        var parts = path.Split('/').Where(p => p is not ("" or ".")).ToArray();
        if (parts.Any(p => p == "..")) throw new BadPathException();
        if (parts.Length > 0 && parts[0].Length == 2 && parts[0][1] == ':') throw new BadPathException(); // a Windows drive
        return string.Join('/', parts);
    }

    /// <summary>The real location of <paramref name="relative"/> under <paramref name="root"/>, refusing symlinks that leave it.</summary>
    public static string ResolveInside(string root, string relative)
    {
        var baseDir = RealPath(Path.GetFullPath(root));
        var target = RealPath(Path.GetFullPath(Path.Combine(baseDir, relative)));
        var inside = target == baseDir || target.StartsWith(baseDir + Path.DirectorySeparatorChar, StringComparison.Ordinal);
        return inside ? target : throw new BadPathException();
    }

    /// <summary>Follows symlinks along the path. The file need not exist: a missing tail is kept as it is.</summary>
    private static string RealPath(string full)
    {
        var existing = full;
        var tail = new Stack<string>();
        while (!Path.Exists(existing) && Path.GetDirectoryName(existing) is { } parent)
        {
            tail.Push(Path.GetFileName(existing));
            existing = parent;
        }
        return tail.Aggregate(ResolveAncestors(existing), Path.Combine);
    }

    private static string ResolveAncestors(string path)
    {
        var root = Path.GetPathRoot(path) ?? "";
        var result = root;
        foreach (var part in path[root.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries))
        {
            result = Path.Combine(result, part);
            var link = Directory.Exists(result) ? new DirectoryInfo(result).ResolveLinkTarget(true) : File.Exists(result) ? new FileInfo(result).ResolveLinkTarget(true) : null;
            if (link is not null) result = link.FullName;
        }
        return result;
    }

    public static string FileName(string path) => path[(path.LastIndexOf('/') + 1)..];
}
