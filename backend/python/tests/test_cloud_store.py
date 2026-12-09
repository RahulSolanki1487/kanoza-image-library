from datetime import datetime, timedelta, timezone

from app.images import ImageFilter, ListRequest
from app.stores.cloud import CloudImageStore, RawObject, RawPage

NOW = datetime(2030, 1, 1, tzinfo=timezone.utc)


class FakeGateway:
    """A bucket in memory: entries are listed in order, `limit` at a time, with an index as the cursor."""

    def __init__(self, entries: list[str]):
        self.entries = entries
        self.calls: list[tuple[str, str | None, int]] = []

    def list(self, prefix, cursor, limit):
        self.calls.append((prefix, cursor, limit))
        start = int(cursor or 0)
        chunk = self.entries[start : start + limit]
        end = start + len(chunk)
        prefixes = [e for e in chunk if e.endswith("/")]
        objects = [RawObject(e, size=10, metadata={"storageClass": "STANDARD"}) for e in chunk if not e.endswith("/")]
        return RawPage(prefixes, objects, str(end) if end < len(self.entries) else None)

    def head(self, path):
        return RawObject(path, size=10) if path in self.entries else None

    def url(self, path, expires_in):
        return f"https://store/{path}" + (f"?sig={int(expires_in.total_seconds())}" if expires_in else "")


def make(entries, **options):
    gateway = FakeGateway(entries)
    return gateway, CloudImageStore(gateway, ImageFilter(), signed=options.pop("signed", False), clock=lambda: NOW, **options)


def ask(store, size=3, cursor=None, folder="", query=None):
    return store.list(ListRequest(folder, 1, size, cursor, query))


def test_lists_images_and_folders_with_direct_urls():
    _, store = make(["a.jpg", "docs/", "pics/"])
    listing = ask(store)
    assert [(i.path, i.url, i.expires_at) for i in listing.images] == [("a.jpg", "https://store/a.jpg", None)]
    assert [(f.path, f.name, f.count) for f in listing.folders] == [("docs", "docs", None), ("pics", "pics", None)]
    assert listing.total is None and listing.next_cursor is None


def test_keeps_listing_past_non_images_and_asks_only_for_what_is_missing():
    gateway, store = make(["a.jpg", "n.txt", "n2.txt", "b.png", "c.gif", "d.webp"])
    listing = ask(store, size=3)
    assert [i.path for i in listing.images] == ["a.jpg", "b.png", "c.gif"]
    assert [call[2] for call in gateway.calls] == [3, 2]
    assert listing.next_cursor == "5"  # resumes right after the last image used, not after a skipped batch


def test_pages_through_everything_exactly_once_by_cursor():
    entries = [f"{n:02}.jpg" if n % 3 else f"{n:02}.txt" for n in range(20)]
    _, store = make(entries)
    seen, cursor = [], None
    for _ in range(30):
        listing = ask(store, size=4, cursor=cursor)
        seen += [i.path for i in listing.images]
        cursor = listing.next_cursor
        if cursor is None:
            break
    assert seen == [e for e in entries if e.endswith(".jpg")]


def test_gives_up_after_ten_requests_with_a_cursor():
    gateway, store = make([f"{n}.txt" for n in range(50)])
    listing = ask(store, size=2)
    assert len(gateway.calls) == 10
    assert listing.images == [] and listing.next_cursor == "20"


def test_search_filters_by_title_and_hides_folders():
    _, store = make(["sunset.jpg", "sunrise.jpg", "moon.jpg", "x/"])
    listing = ask(store, size=10, query="SUN")
    assert [i.path for i in listing.images] == ["sunset.jpg", "sunrise.jpg"]
    assert listing.folders == []


def test_uses_the_folder_as_a_prefix():
    gateway, store = make([])
    ask(store, folder="a/b")
    assert gateway.calls[0][0] == "a/b/"


def test_ignores_folder_placeholder_objects():
    _, store = make(["pics/"])
    assert ask(store).images == []


def test_signed_mode_issues_time_limited_urls_with_an_expiry():
    _, store = make(["a.jpg"], signed=True, link_lifetime=timedelta(minutes=10))
    image = ask(store).images[0]
    assert image.url == "https://store/a.jpg?sig=600"
    assert image.expires_at == NOW + timedelta(minutes=10)


def test_stat_returns_images_only():
    _, store = make(["a.jpg", "n.txt"])
    assert store.stat("a.jpg").url == "https://store/a.jpg"
    assert store.stat("n.txt") is None
    assert store.stat("missing.jpg") is None


def test_provider_extras_flow_through_as_metadata():
    _, store = make(["a.jpg"])
    assert ask(store).images[0].metadata == {"storageClass": "STANDARD"}
