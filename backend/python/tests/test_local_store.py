import pytest

from app.images import ImageFilter, ListRequest
from app.stores.base import NotFound
from app.stores.local import LocalImageStore


@pytest.fixture
def store(tmp_path):
    (tmp_path / "b").mkdir()
    (tmp_path / "A").mkdir()
    for name in ["z.jpg", "Y.PNG", "m.txt", "a.svg", "b/one.jpg", "b/two.heic", "A/x.gif"]:
        (tmp_path / name).write_bytes(b"x")
    return LocalImageStore(tmp_path, ImageFilter())


def ask(store, folder="", page=1, size=24, query=None):
    return store.list(ListRequest(folder, page, size, None, query))


def test_lists_images_sorted_case_insensitively_and_skips_other_files(store):
    assert [i.path for i in ask(store).images] == ["a.svg", "Y.PNG", "z.jpg"]


def test_lists_folders_sorted_with_image_counts(store):
    assert [(f.path, f.name, f.count) for f in ask(store).folders] == [("A", "A", 1), ("b", "b", 2)]


def test_pages_by_number_and_reports_the_total(store):
    first, second = ask(store, page=1, size=2), ask(store, page=2, size=2)
    assert [i.path for i in first.images] == ["a.svg", "Y.PNG"]
    assert [i.path for i in second.images] == ["z.jpg"]
    assert first.total == second.total == 3
    assert first.next_cursor is None


def test_a_page_past_the_end_is_empty_not_an_error(store):
    assert ask(store, page=9).images == []


def test_search_matches_names_and_hides_folders(store):
    result = ask(store, query="Y.p")
    assert [i.path for i in result.images] == ["Y.PNG"]
    assert result.folders == [] and result.total == 1


def test_lists_inside_a_folder_with_full_paths(store):
    assert [i.path for i in ask(store, "b").images] == ["b/one.jpg", "b/two.heic"]


def test_missing_folder_is_not_found(store):
    with pytest.raises(NotFound):
        ask(store, "nope")


def test_a_file_is_not_a_folder(store):
    with pytest.raises(NotFound):
        ask(store, "z.jpg")


def test_stat_describes_an_image_and_hides_everything_else(store):
    image = store.stat("b/one.jpg")
    assert image and image.size == 1 and image.content_type == "image/jpeg" and image.modified
    assert store.stat("m.txt") is None
    assert store.stat("missing.jpg") is None
    assert store.stat("../x.jpg") is None
    assert store.stat("b") is None


def test_open_reads_ranges(store):
    opened = store.open("z.jpg")
    assert (opened.size, opened.content_type) == (1, "image/jpeg")
    assert b"".join(opened.read(0, 0)) == b"x"
    with pytest.raises(NotFound):
        store.open("m.txt")
