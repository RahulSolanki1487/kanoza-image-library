"""Serving original bytes: Content-Type, ETag and single-range requests, the way a browser and <img> expect."""
import re
from collections.abc import Iterator

from fastapi import Response
from fastapi.responses import StreamingResponse

from .stores.base import OpenedFile

_RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")


def parse_range(header: str | None, size: int) -> tuple[int, int] | None | str:
    """Returns (start, end), None for "whole file", or "bad" when the range cannot be satisfied."""
    if not header:
        return None
    match = _RANGE.match(header.strip())
    if not match or (match.group(1) == "" and match.group(2) == ""):
        return None  # not a form we serve: ignore it and send everything
    first, last = match.groups()
    if first == "":  # suffix: the last N bytes
        count = int(last)
        if count == 0:
            return "bad"
        return max(0, size - count), size - 1
    start = int(first)
    end = min(int(last), size - 1) if last else size - 1
    return (start, end) if start < size and start <= end else "bad"


def file_response(opened: OpenedFile, range_header: str | None, if_none_match: str | None) -> Response:
    headers = {"ETag": opened.etag, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=300"}
    if if_none_match and opened.etag in [tag.strip() for tag in if_none_match.split(",")]:
        return Response(status_code=304, headers=headers)
    chosen = parse_range(range_header, opened.size)
    if chosen == "bad":
        return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{opened.size}"})
    if chosen is None:
        start, end, status = 0, opened.size - 1, 200
    else:
        start, end = chosen  # type: ignore[misc]
        status = 206
        headers["Content-Range"] = f"bytes {start}-{end}/{opened.size}"
    headers["Content-Length"] = str(max(0, end - start + 1))
    body: Iterator[bytes] = opened.read(start, end) if opened.size else iter(())
    return StreamingResponse(body, status_code=status, media_type=opened.content_type, headers=headers)
