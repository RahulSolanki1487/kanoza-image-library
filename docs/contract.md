# HTTP contract

What `HttpImageProvider` (`source="http"`) expects from a server. Any backend can implement it: a folder on disk, a database, a proxy that signs cloud URLs. The reference backends in Python, C# and Java (Phase 5) all follow it, and replay the shared fixtures in [`backend/contract-fixtures`](../backend/contract-fixtures).

```html
<kanoza-image-library source="http" endpoint="https://api.example.com/api/images" with-credentials></kanoza-image-library>
```

The server is read-only: three `GET` routes, JSON in, JSON out. Anything else answers `405`.

## `GET {endpoint}`: list a folder

| Query | Meaning |
| --- | --- |
| `path` | Folder to list. `/` separated, no leading slash, `""` is the root. Use the `id` of a folder from an earlier response. |
| `page` | 1-based page number. Servers that know the total use it; cursor servers may ignore it. |
| `pageSize` | Images per page (1 or more). Servers may cap it. |
| `token` | Opaque cursor: the `nextToken` of the previous page. Only sent when you returned one. |
| `q` | Optional name filter, case-insensitive "contains". Absent when not searching. |

Response `200`:

```json
{
  "folders": [{ "id": "nature/raw/", "name": "raw", "count": 1 }],
  "items": [
    {
      "id": "nature/aurora.jpg",
      "title": "aurora",
      "src": "/api/images/file?path=nature%2Faurora.jpg",
      "contentType": "image/jpeg",
      "sizeBytes": 2048576,
      "modifiedAt": "2026-03-14T09:30:00Z",
      "metadata": { "camera": "Fujifilm X-T5" }
    }
  ],
  "page": 1,
  "pageSize": 24,
  "totalCount": 3,
  "nextToken": "opaque"
}
```

- `items` is required; everything else may be left out. `folders` defaults to none.
- **Folders** are the sub-folders of `path` only. `id` is what the client sends back as `path`; `name` is shown; `count` (images directly inside) is optional. Repeat the folders on every page, except while searching: when `q` is present return `folders: []`.
- **Total or cursor:** return `totalCount` when you can count (local disk, a database): the client shows "Showing 1–24 of 137" and numbered pages. When you cannot (cloud listings), omit it and return `nextToken` while more pages exist: the client shows "Showing 1–24" with next/previous, and sends the token back as `token`.
- **Order:** folders and images sorted by name, case-insensitive, so paging is stable.
- **Image fields** (all optional except `src`; `id` defaults to `src`, `title` to the file name):

| Field | Type | Note |
| --- | --- | --- |
| `src` | string | Full-size URL. Absolute, or relative to the endpoint (`/api/images/file?...`). Only `http`, `https`, `blob` and `data:image/*` are accepted; items with anything else are dropped. |
| `thumb`, `srcset` | string | Optional grid image / responsive set. v1 generates no thumbnails. |
| `width`, `height` | number | Pixels, when cheaply known. The viewer measures them otherwise. |
| `sizeBytes`, `modifiedAt`, `takenAt`, `contentType` | number / ISO 8601 string / string | Shown in the details panel. |
| `placeholder` | string | A CSS colour (`#rrggbb`, `rgb()`, `hsl()`) shown until the image loads. Other values are ignored. |
| `metadata` | `{ [label]: string }` | Extra labelled fields (storage class, camera, ...). Non-string values are ignored. |
| `expiresAt` | ISO 8601 string | When a signed `src` stops working. The client asks `/item` for fresh URLs a minute before. |

Unknown fields are ignored; the client copies only the fields above.

## `GET {endpoint}/item?id=`: refresh one image

Returns a single image object (same shape, fresh `src` and `expiresAt`). Used for signed URLs; servers without signing may omit the route (`404`, and the client keeps what it has).

## `GET {endpoint}/file?path=`: original bytes (optional route name)

How local-disk images reach the browser: the file with its real `Content-Type`, `ETag` and `Range` support. The `src` you return points here (or anywhere else); the client never builds this URL itself. Cloud-backed servers return direct or signed URLs in `src` instead.

## Errors

Return a non-2xx status with an optional JSON body:

```json
{ "error": "Folder not found.", "code": "EXPIRED" }
```

| Status | Typical use | Client error |
| --- | --- | --- |
| `400` | Malformed or escaping `path` | `LIST_FAILED` |
| `401`, `403` | Not signed in / not allowed | `LIST_FAILED` (or `EXPIRED` when `code` is `"EXPIRED"`) |
| `404` | Folder does not exist | `LIST_FAILED` |
| `5xx` | Server trouble | `LIST_FAILED` |

`error` is shown to the user as plain text, cut to 200 characters, so keep it free of internal detail; without it the client shows "The server answered 401." A network failure or blocked cross-origin call surfaces as `CORS`.

## Authentication and CORS

- **Cookies:** add `with-credentials`. The server must answer with a specific `Access-Control-Allow-Origin` (not `*`) and `Access-Control-Allow-Credentials: true`.
- **Tokens:** set the `requestHeaders` property to `(url) => ({ Authorization: 'Bearer ...' })`. It runs on every request, so tokens can rotate. The server must allow the header in `Access-Control-Allow-Headers`.
- Images load through `<img>`, so they are fetched without these headers: use cookies, or return signed URLs in `src`.
- Allow `GET, OPTIONS` from your site's origin.

## Formats the browser cannot show

HEIC and TIFF (and camera RAW) are listed like any other image. The grid shows them as broken cells, and the viewer says "This file type can't be previewed in the browser" with a download button. Set `contentType` so this is recognised; the file extension is used as a fallback.

## Safety rules for implementers

- Normalise `path`, reject `..`, absolute paths and anything resolving outside the root, and refuse symlinks that leave it.
- Never let `q` or `path` reach a shell, a SQL string or a glob unescaped.
- No write routes.

## Conformance

Each file in `backend/contract-fixtures` holds a `request`, the `response` a server should give for the sample-images tree, and what the client should make of it (`expect`). Servers must match the fields shown and may add more (sizes, dates, metadata). The component's own tests replay the same files against `HttpImageProvider`, so the client and the three backends cannot drift apart unnoticed.
