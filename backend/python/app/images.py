"""What counts as an image, and the shapes the stores and the service exchange."""
from dataclasses import dataclass, field
from datetime import datetime

DEFAULT_TYPES = "jpg,jpeg,png,gif,webp,avif,svg,heic,heif,tif,tiff"

CONTENT_TYPES = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp",
    "avif": "image/avif", "svg": "image/svg+xml", "heic": "image/heic", "heif": "image/heif",
    "tif": "image/tiff", "tiff": "image/tiff",
}


def extension(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    dot = name.rfind(".")
    return name[dot + 1 :].lower() if dot > 0 else ""


def content_type_for(path: str) -> str | None:
    return CONTENT_TYPES.get(extension(path))


def title_for(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    dot = name.rfind(".")
    return name[:dot] if dot > 0 else name


class ImageFilter:
    """Storage cannot filter by type, so each store asks this."""

    def __init__(self, types: str = DEFAULT_TYPES) -> None:
        self._types = {t.strip().lstrip(".").lower() for t in types.split(",") if t.strip()}

    def accepts(self, path: str) -> bool:
        return extension(path) in self._types


@dataclass(frozen=True)
class Folder:
    path: str  # `a/b`, no trailing slash
    name: str
    count: int | None = None


@dataclass(frozen=True)
class StoredImage:
    path: str
    size: int | None = None
    modified: datetime | None = None
    content_type: str | None = None
    metadata: dict[str, str] = field(default_factory=dict)
    url: str | None = None  # a direct or signed URL; None means "serve it through /api/images/file"
    expires_at: datetime | None = None


@dataclass(frozen=True)
class ListRequest:
    folder: str
    page: int
    page_size: int
    cursor: str | None = None
    query: str | None = None


@dataclass(frozen=True)
class Listing:
    folders: list[Folder]
    images: list[StoredImage]
    total: int | None = None  # known for local disk
    next_cursor: str | None = None  # set by stores that page by cursor
