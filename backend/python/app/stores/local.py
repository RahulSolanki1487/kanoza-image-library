from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from ..images import Folder, ImageFilter, Listing, ListRequest, StoredImage, content_type_for
from ..paths import BadPath, resolve_inside
from .base import NotFound

CHUNK = 64 * 1024


def _by_name(name: str) -> str:
    return name.lower()


@dataclass
class LocalFile:
    path: Path
    size: int
    content_type: str
    etag: str

    def read(self, start: int, end: int) -> Iterator[bytes]:
        remaining = end - start + 1
        with self.path.open("rb") as handle:
            handle.seek(start)
            while remaining > 0:
                chunk = handle.read(min(CHUNK, remaining))
                if not chunk:
                    return
                remaining -= len(chunk)
                yield chunk


class LocalImageStore:
    """Images under one folder on disk. Pages by number and knows the total."""

    def __init__(self, root: Path, image_filter: ImageFilter) -> None:
        self._root = root.resolve()
        self._filter = image_filter

    def _images_in(self, directory: Path) -> list[Path]:
        return sorted(
            (p for p in directory.iterdir() if p.is_file() and self._filter.accepts(p.name)),
            key=lambda p: _by_name(p.name),
        )

    def _relative(self, path: Path) -> str:
        return path.relative_to(self._root).as_posix()

    def list(self, request: ListRequest) -> Listing:
        directory = self._directory(request.folder)
        needle = (request.query or "").lower()
        matches = [p for p in self._images_in(directory) if needle in p.name.lower()]
        start = (request.page - 1) * request.page_size
        folders: list[Folder] = []
        if not needle:  # a search lists matching images only
            for child in sorted((p for p in directory.iterdir() if p.is_dir()), key=lambda p: _by_name(p.name)):
                try:
                    resolve_inside(self._root, self._relative(child))  # a symlinked folder may not leave the root
                except BadPath:
                    continue
                folders.append(Folder(self._relative(child), child.name, len(self._images_in(child))))
        return Listing(
            folders=folders,
            images=[self._stored(p) for p in matches[start : start + request.page_size]],
            total=len(matches),
        )

    def stat(self, path: str) -> StoredImage | None:
        try:
            target = resolve_inside(self._root, path)
        except BadPath:
            return None
        if not target.is_file() or not self._filter.accepts(target.name):
            return None
        return self._stored(target)

    def open(self, path: str) -> LocalFile:
        target = resolve_inside(self._root, path)
        if not target.is_file() or not self._filter.accepts(target.name):
            raise NotFound("Image not found.")
        info = target.stat()
        return LocalFile(
            target,
            info.st_size,
            content_type_for(target.name) or "application/octet-stream",
            f'"{info.st_size:x}-{info.st_mtime_ns:x}"',
        )

    def _directory(self, folder: str) -> Path:
        directory = resolve_inside(self._root, folder)
        if not directory.is_dir():
            raise NotFound("Folder not found.")
        return directory

    def _stored(self, path: Path) -> StoredImage:
        info = path.stat()
        return StoredImage(
            path=self._relative(path),
            size=info.st_size,
            modified=datetime.fromtimestamp(info.st_mtime, tz=timezone.utc),
            content_type=content_type_for(path.name),
        )
