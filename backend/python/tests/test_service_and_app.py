import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.images import Folder, Listing, StoredImage
from app.main import create_app
from app.service import ImageService, file_url, to_item
from app.stores.base import NotFound

from .conftest import SAMPLES


class StubStore:
    def __init__(self, listing=None, image=None):
        self.listing, self.image, self.requests = listing or Listing([], []), image, []

    def list(self, request):
        self.requests.append(request)
        return self.listing

    def stat(self, path):
        return self.image


def test_clamps_and_cleans_input_before_calling_the_store():
    store = StubStore()
    ImageService(store, default_page_size=10).list("/a//b/", 0, 9999, "", "  hello ")
    request = store.requests[0]
    assert (request.folder, request.page, request.page_size, request.cursor, request.query) == ("a/b", 1, 200, None, "hello")
    ImageService(store, default_page_size=10).list("", None, None, "tok", None)
    assert (store.requests[1].page_size, store.requests[1].cursor, store.requests[1].query) == (10, "tok", None)


def test_builds_the_contract_body_with_total_or_cursor():
    image = StoredImage("a b/p.jpg", size=5, content_type="image/jpeg")
    counted = ImageService(StubStore(Listing([Folder("a b", "a b", 2)], [image], total=7))).list("", 1, 5, None, None)
    assert counted == {
        "folders": [{"id": "a b/", "name": "a b", "count": 2}],
        "items": [{"id": "a b/p.jpg", "title": "p", "src": "/api/images/file?path=a%20b%2Fp.jpg", "contentType": "image/jpeg", "sizeBytes": 5}],
        "page": 1, "pageSize": 5, "totalCount": 7,
    }
    cursor = ImageService(StubStore(Listing([], [], next_cursor="n1"))).list("", 1, 5, None, None)
    assert cursor["nextToken"] == "n1" and "totalCount" not in cursor


def test_a_direct_url_replaces_the_file_route():
    assert to_item(StoredImage("a.jpg", url="https://s/a.jpg"))["src"] == "https://s/a.jpg"
    assert file_url("é/ü.jpg") == "/api/images/file?path=%C3%A9%2F%C3%BC.jpg"


def test_item_is_not_found_when_the_store_says_so():
    with pytest.raises(NotFound):
        ImageService(StubStore()).item("x.jpg")


# --- the app ---------------------------------------------------------------------------------

def test_bad_paths_are_400_with_a_plain_message(client):
    for path in ["../etc", "a/../..", "a%5Cb"]:
        response = client.get("/api/images", params={"path": path.replace("%5C", "\\")})
        assert response.status_code == 400 and response.json() == {"error": "Invalid path."}


def test_missing_folder_and_image_are_404(client):
    assert client.get("/api/images", params={"path": "missing"}).json() == {"error": "Folder not found."}
    assert client.get("/api/images/item", params={"id": "missing.jpg"}).status_code == 404
    assert client.get("/api/images/file", params={"path": "notes.txt"}).status_code == 404
    assert client.get("/api/images/file", params={"path": "../x"}).status_code == 400


def test_junk_numbers_fall_back_to_defaults(client):
    body = client.get("/api/images", params={"page": "x", "pageSize": "-4"}).json()
    assert (body["page"], body["pageSize"]) == (1, 1)  # -4 is clamped to the minimum


def test_only_get_is_allowed(client):
    for method in ["post", "put", "delete", "patch"]:
        assert getattr(client, method)("/api/images").status_code == 405


def test_item_returns_one_image(client):
    body = client.get("/api/images/item", params={"id": "nature/aurora.jpg"}).json()
    assert body["id"] == "nature/aurora.jpg" and body["contentType"] == "image/jpeg" and body["sizeBytes"] > 0


def test_cors_allows_the_configured_origin_only(client):
    allowed = client.get("/api/images", headers={"Origin": "http://site.test"})
    assert allowed.headers["access-control-allow-origin"] == "http://site.test"
    assert allowed.headers["access-control-allow-credentials"] == "true"
    other = client.get("/api/images", headers={"Origin": "http://evil.test"})
    assert "access-control-allow-origin" not in other.headers


def test_a_cloud_style_store_has_no_file_route():
    app = create_app(Settings(local_root=SAMPLES), store=StubStore())
    response = TestClient(app).get("/api/images/file", params={"path": "a.jpg"})
    assert response.status_code == 404
    assert "direct URLs" in response.json()["error"]


def test_search_through_the_app(client):
    body = client.get("/api/images", params={"path": "nature", "q": "CAN"}).json()
    assert [i["id"] for i in body["items"]] == ["nature/canyon.png"] and body["folders"] == []
