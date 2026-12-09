from collections.abc import Iterator
from typing import Protocol, runtime_checkable

from ..images import Listing, ListRequest, StoredImage


class NotFound(LookupError):
    """The folder or image does not exist (or is not an image)."""


class ImageStore(Protocol):
    """Read-only. There is deliberately no way to write, rename or delete."""

    def list(self, request: ListRequest) -> Listing: ...

    def stat(self, path: str) -> StoredImage | None: ...


class OpenedFile(Protocol):
    size: int
    content_type: str
    etag: str

    def read(self, start: int, end: int) -> Iterator[bytes]:
        """Yields bytes `start..end` inclusive."""


@runtime_checkable
class FileSource(Protocol):
    """Only stores that hold the bytes themselves (local disk) have this; cloud stores hand out URLs."""

    def open(self, path: str) -> OpenedFile: ...
