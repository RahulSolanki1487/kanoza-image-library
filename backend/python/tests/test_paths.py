import pytest

from app.paths import BadPath, normalize, resolve_inside


@pytest.mark.parametrize(
    "raw, expected",
    [("", ""), ("/", ""), ("a", "a"), ("a/b/", "a/b"), ("/a//b", "a/b"), ("./a/./b", "a/b"), ("a b/ü", "a b/ü")],
)
def test_normalises(raw, expected):
    assert normalize(raw) == expected


@pytest.mark.parametrize("raw", ["..", "../x", "a/../b", "a/..", "a\\b", "..\\x", "C:/x", "a\x00b", "a/b/../../.."])
def test_rejects_escapes_and_oddities(raw):
    with pytest.raises(BadPath):
        normalize(raw)


def test_resolve_inside_stays_in_root(tmp_path):
    (tmp_path / "a").mkdir()
    assert resolve_inside(tmp_path, "a") == (tmp_path / "a").resolve()
    assert resolve_inside(tmp_path, "") == tmp_path.resolve()


def test_resolve_inside_refuses_a_symlink_that_leaves_the_root(tmp_path):
    outside = tmp_path / "outside"
    outside.mkdir()
    root = tmp_path / "root"
    root.mkdir()
    try:
        (root / "link").symlink_to(outside, target_is_directory=True)
    except OSError:
        pytest.skip("this account cannot create symlinks")
    with pytest.raises(BadPath):
        resolve_inside(root, "link")
