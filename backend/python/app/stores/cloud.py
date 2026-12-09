"""Azure Blob and S3 behind one port: the store logic is written once and tested without any SDK."""
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Protocol

from ..images import Folder, ImageFilter, Listing, ListRequest, StoredImage, content_type_for, title_for


@dataclass(frozen=True)
class RawObject:
    path: str
    size: int | None = None
    modified: datetime | None = None
    content_type: str | None = None
    metadata: dict[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class RawPage:
    prefixes: list[str]  # `a/b/` as the store reports them
    objects: list[RawObject]
    next_cursor: str | None = None


class ObjectGateway(Protocol):
    """The few storage calls we need. The SDK adapters implement this; tests use an in-memory fake."""

    def list(self, prefix: str, cursor: str | None, limit: int) -> RawPage: ...

    def head(self, path: str) -> RawObject | None: ...

    def url(self, path: str, expires_in: timedelta | None) -> str:
        """A direct URL; with `expires_in` a signed, time-limited one."""


MAX_REQUESTS = 10


class CloudImageStore:
    """Pages by cursor (cloud listings have no total) and keeps listing until the page is full."""

    def __init__(
        self,
        gateway: ObjectGateway,
        image_filter: ImageFilter,
        *,
        signed: bool,
        link_lifetime: timedelta = timedelta(hours=1),
        clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        self._gateway = gateway
        self._filter = image_filter
        self._signed = signed
        self._lifetime = link_lifetime
        self._clock = clock

    def list(self, request: ListRequest) -> Listing:
        prefix = f"{request.folder}/" if request.folder else ""
        needle = (request.query or "").lower()
        images: list[StoredImage] = []
        folders: dict[str, Folder] = {}
        cursor = request.cursor
        for _ in range(MAX_REQUESTS):
            page = self._gateway.list(prefix, cursor, request.page_size - len(images))
            for name in page.prefixes:
                path = name.rstrip("/")
                folders.setdefault(path, Folder(path, path.rsplit("/", 1)[-1]))
            for raw in page.objects:
                if raw.path.endswith("/") or not self._filter.accepts(raw.path):
                    continue
                if needle and needle not in title_for(raw.path).lower():
                    continue
                images.append(self._stored(raw))
            cursor = page.next_cursor
            if cursor is None or len(images) >= request.page_size:
                break
        return Listing(
            folders=[] if needle else list(folders.values()),
            images=images,
            next_cursor=cursor,
        )

    def stat(self, path: str) -> StoredImage | None:
        raw = self._gateway.head(path)
        return self._stored(raw) if raw and self._filter.accepts(path) else None

    def _stored(self, raw: RawObject) -> StoredImage:
        expires = self._clock() + self._lifetime if self._signed else None
        return StoredImage(
            path=raw.path,
            size=raw.size,
            modified=raw.modified,
            content_type=raw.content_type or content_type_for(raw.path),
            metadata=raw.metadata,
            url=self._gateway.url(raw.path, self._lifetime if self._signed else None),
            expires_at=expires,
        )
