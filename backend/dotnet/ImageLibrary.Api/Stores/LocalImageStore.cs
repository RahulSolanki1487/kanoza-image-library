namespace ImageLibrary.Api.Stores;

/// <summary>Images under one folder on disk. Pages by number and knows the total.</summary>
public sealed class LocalImageStore(string root, ImageFilter filter) : IImageStore, IFileSource
{
    private readonly string _root = Path.GetFullPath(root);

    public Task<Listing> ListAsync(ListRequest request, CancellationToken ct = default)
    {
        var directory = Directory(request.Folder);
        var needle = request.Query ?? "";
        var matches = ImagesIn(directory).Where(f => f.Name.Contains(needle, StringComparison.OrdinalIgnoreCase)).ToList();
        var folders = new List<Folder>();
        if (needle == "") // a search lists matching images only
        {
            foreach (var child in new DirectoryInfo(directory).EnumerateDirectories().OrderBy(d => d.Name, StringComparer.OrdinalIgnoreCase))
            {
                if (!IsInside(child.FullName)) continue; // a symlinked folder may not leave the root
                folders.Add(new Folder(Relative(child.FullName), child.Name, ImagesIn(child.FullName).Count()));
            }
        }
        var page = matches.Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).Select(f => Stored(f.FullName)).ToList();
        return Task.FromResult(new Listing(folders, page, matches.Count));
    }

    public Task<StoredImage?> StatAsync(string path, CancellationToken ct = default)
    {
        try
        {
            var target = PathRules.ResolveInside(_root, path);
            return Task.FromResult(File.Exists(target) && filter.Accepts(target) ? Stored(target) : null);
        }
        catch (BadPathException)
        {
            return Task.FromResult<StoredImage?>(null);
        }
    }

    public OpenedFile Open(string path)
    {
        var target = PathRules.ResolveInside(_root, path);
        if (!File.Exists(target) || !filter.Accepts(target)) throw new NotFoundException("Image not found.");
        var info = new FileInfo(target);
        var etag = $"\"{info.Length:x}-{info.LastWriteTimeUtc.Ticks:x}\"";
        return new OpenedFile(info.OpenRead(), info.Length, ImageTypes.ContentTypeFor(target) ?? "application/octet-stream", etag);
    }

    private IEnumerable<FileInfo> ImagesIn(string directory) =>
        new DirectoryInfo(directory).EnumerateFiles().Where(f => filter.Accepts(f.Name)).OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase);

    private string Directory(string folder)
    {
        var directory = PathRules.ResolveInside(_root, folder);
        return System.IO.Directory.Exists(directory) ? directory : throw new NotFoundException("Folder not found.");
    }

    private bool IsInside(string path)
    {
        try { PathRules.ResolveInside(_root, Relative(path)); return true; }
        catch (BadPathException) { return false; }
    }

    private string Relative(string full) => Path.GetRelativePath(_root, full).Replace('\\', '/');

    private StoredImage Stored(string full)
    {
        var info = new FileInfo(full);
        return new StoredImage(Relative(full), info.Length, new DateTimeOffset(info.LastWriteTimeUtc, TimeSpan.Zero), ImageTypes.ContentTypeFor(full));
    }
}
