from datetime import datetime, timezone
from urllib.parse import quote

from .images import Folder, ListRequest, StoredImage, title_for
from .paths import normalize
from .stores.base import ImageStore, NotFound

MAX_PAGE_SIZE = 200


def _iso(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def file_url(path: str) -> str:
    return f"/api/images/file?path={quote(path, safe='')}"


def to_item(image: StoredImage) -> dict:
    item: dict = {
        "id": image.path,
        "title": title_for(image.path),
        "src": image.url or file_url(image.path),
    }
    if image.content_type:
        item["contentType"] = image.content_type
    if image.size is not None:
        item["sizeBytes"] = image.size
    if image.modified:
        item["modifiedAt"] = _iso(image.modified)
    if image.metadata:
        item["metadata"] = dict(image.metadata)
    if image.expires_at:
        item["expiresAt"] = _iso(image.expires_at)
    return item


def to_folder(folder: Folder) -> dict:
    entry: dict = {"id": f"{folder.path}/", "name": folder.name}
    if folder.count is not None:
        entry["count"] = folder.count
    return entry


class ImageService:
    """Turns a validated request into the contract's JSON. Holds no storage logic of its own."""

    def __init__(self, store: ImageStore, default_page_size: int = 24) -> None:
        self._store = store
        self._default_page_size = default_page_size

    def list(self, path: str, page: int | None, page_size: int | None, token: str | None, query: str | None) -> dict:
        size = min(max(1, page_size or self._default_page_size), MAX_PAGE_SIZE)
        number = max(1, page or 1)
        listing = self._store.list(
            ListRequest(normalize(path), number, size, token or None, (query or "").strip() or None)
        )
        body: dict = {
            "folders": [to_folder(f) for f in listing.folders],
            "items": [to_item(i) for i in listing.images],
            "page": number,
            "pageSize": size,
        }
        if listing.total is not None:
            body["totalCount"] = listing.total
        if listing.next_cursor:
            body["nextToken"] = listing.next_cursor
        return body

    def item(self, image_id: str) -> dict:
        image = self._store.stat(normalize(image_id))
        if image is None:
            raise NotFound("Image not found.")
        return to_item(image)
