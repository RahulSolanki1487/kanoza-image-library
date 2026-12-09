"""Path handling shared by every store: what a client may ask for, and how it maps onto disk."""
from pathlib import Path


class BadPath(ValueError):
    """The client sent a path that is malformed or tries to leave the root."""


def normalize(path: str) -> str:
    """Returns `a/b` for `a/b/`, `/a//b`, `./a`; rejects anything that could escape or is not portable.

    The result has no leading or trailing slash; the root is the empty string.
    """
    if "\x00" in path or "\\" in path:
        raise BadPath("Invalid path.")
    parts = [part for part in path.split("/") if part not in ("", ".")]
    if any(part == ".." for part in parts):
        raise BadPath("Invalid path.")
    if parts and len(parts[0]) == 2 and parts[0][1] == ":":  # a Windows drive such as C:
        raise BadPath("Invalid path.")
    return "/".join(parts)


def resolve_inside(root: Path, relative: str) -> Path:
    """The real location of `relative` under `root`, refusing symlinks that point outside it."""
    base = root.resolve()
    target = (base / relative).resolve()
    if target != base and base not in target.parents:
        raise BadPath("Invalid path.")
    return target


def file_name(path: str) -> str:
    return path.rsplit("/", 1)[-1]
