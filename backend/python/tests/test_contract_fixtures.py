import pytest

from .conftest import load_fixtures

# Cursor paging and signed URLs describe cloud-backed servers; auth is not part of this sample.
CLOUD_ONLY = {"list-cursor", "item-refresh", "error-expired", "error-unauthorised"}
FIXTURES = [f for f in load_fixtures() if f["name"] not in CLOUD_ONLY]


def missing(actual, expected, at=""):
    """Fields in `expected` that `actual` lacks or has different. Extra fields on the server side are fine."""
    if isinstance(expected, list):
        if not isinstance(actual, list) or len(actual) != len(expected):
            return [f"{at}: expected {len(expected)} entries"]
        return [m for i, (a, e) in enumerate(zip(actual, expected)) for m in missing(a, e, f"{at}[{i}]")]
    if isinstance(expected, dict):
        if not isinstance(actual, dict):
            return [f"{at}: expected an object"]
        return [m for k, e in expected.items() for m in missing(actual.get(k), e, f"{at}.{k}")]
    return [] if actual == expected else [f"{at}: expected {expected!r}, got {actual!r}"]


def test_the_shared_fixtures_are_found():
    assert len(load_fixtures()) >= 10


@pytest.mark.parametrize("fixture", FIXTURES, ids=lambda f: f["name"])
def test_replays_fixture(client, fixture):
    request = fixture["request"]
    response = client.get(request["path"], params=request["query"])
    assert response.status_code == fixture["response"]["status"]
    assert missing(response.json(), fixture["response"]["body"]) == []
