import pytest

from app.files import parse_range


@pytest.mark.parametrize(
    "header, expected",
    [(None, None), ("bytes=0-9", (0, 9)), ("bytes=5-", (5, 99)), ("bytes=-10", (90, 99)), ("bytes=90-500", (90, 99)),
     ("bytes=100-", "bad"), ("bytes=50-10", "bad"), ("bytes=-0", "bad"), ("bytes=0-1,5-6", None), ("items=0-1", None), ("bytes=-", None)],
)
def test_parses_a_single_range(header, expected):
    assert parse_range(header, 100) == expected


def test_serves_the_whole_file_with_validators(client):
    response = client.get("/api/images/file", params={"path": "nature/aurora.jpg"})
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert response.headers["accept-ranges"] == "bytes"
    assert response.headers["etag"].startswith('"')
    assert int(response.headers["content-length"]) == len(response.content) > 1000
    assert response.content[:2] == b"\xff\xd8"  # a real JPEG


def test_serves_a_byte_range(client):
    whole = client.get("/api/images/file", params={"path": "nature/aurora.jpg"}).content
    part = client.get("/api/images/file", params={"path": "nature/aurora.jpg"}, headers={"Range": "bytes=2-11"})
    assert part.status_code == 206
    assert part.content == whole[2:12]
    assert part.headers["content-range"] == f"bytes 2-11/{len(whole)}"


def test_an_unsatisfiable_range_is_416(client):
    response = client.get("/api/images/file", params={"path": "logo.svg"}, headers={"Range": "bytes=99999-"})
    assert response.status_code == 416
    assert response.headers["content-range"].startswith("bytes */")


def test_etag_revalidation_gives_304(client):
    first = client.get("/api/images/file", params={"path": "logo.svg"})
    again = client.get("/api/images/file", params={"path": "logo.svg"}, headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and again.content == b""


def test_svg_has_its_own_content_type(client):
    assert client.get("/api/images/file", params={"path": "logo.svg"}).headers["content-type"].startswith("image/svg+xml")
