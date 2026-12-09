# Kanoza Image Library — Frontend Component Design

Status: Proposed (frontend only) · 2026-12-09 · Owner: Rahul · Modelled on `kanoza-video-player`'s player package

## Summary

`<kanoza-image-library>` is a lightweight, framework-agnostic web component (Lit, light DOM, Bootstrap 5.3) that displays images from a **source** as a paged thumbnail grid, with a full-screen viewer for the image you click. Thin Angular, React and Vue wrappers sit on top.

**Scope: the component only.** It has no server of its own, no thumbnail worker and no upload. It reads images from sources the app already has. Anything server-side is a contract the component consumes (see *Source contracts*), not something this project builds.

Out of scope: backend/API, thumbnail generation, upload, edit, delete, tags, search index, video.

## Sources

Each source is an `ImageProvider`; the grid and viewer never know which one is in use.

| Source | Provider | Needs | Notes |
| --- | --- | --- | --- |
| **Array of URLs** (strings or objects) | `StaticImageProvider` | nothing | Default for small/public galleries, CMS output |
| **AWS S3** | `S3Provider` | Public bucket, or a presigned/credentialed list URL; bucket CORS | Calls `ListObjectsV2` REST directly (XML), no AWS SDK |
| **Azure Blob Storage** | `AzureBlobProvider` | Public container, or container SAS URL (`sp=rl`); container CORS | Calls List Blobs REST directly (XML), no Azure SDK |
| **Any backend** | `HttpImageProvider` | An endpoint returning the JSON contract below | Use for private buckets with server-side signing, filesystem folders, databases |
| **Files in the browser** (file input, folder input, drag-and-drop, `showDirectoryPicker`) | `LocalFilesProvider` | nothing | Object URLs; nothing is uploaded |
| **Your own** | any `ImageProvider` | — | Interface below |

"Filesystem" is covered two ways: the user's own disk through `LocalFilesProvider`, and a server folder through any backend that implements the `HttpImageProvider` contract.

### Credentials rule

The component never holds long-lived secrets. Direct S3/Azure modes accept only **public** or **time-limited URLs** (presigned list URL, SAS token). Apps with private data mint those URLs in their own backend and pass them in, or use `HttpImageProvider` and let the backend list and sign.

## Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Component model | Lit core + Angular / React / Vue wrappers | Same as the video player. |
| Cloud access | Direct REST list calls with `fetch` and a tiny XML parser, **no cloud SDKs** | Keeps the bundle small; SDKs are 100 KB+. |
| Providers | One `ImageProvider` interface; each source is a class registered by name | Open/closed: a new source adds a class and a registration. |
| Thumbnails | Component picks the best URL it is given (`thumb`, `srcset`), and can derive one by template (`thumb-template`), but never makes them | Generation is server/CDN work. |
| Paging | Client-side paging over a cursor; numbered pages when the total is known | S3/Azure return no total; static and local sources do. |
| Grid | CSS grid, `aspect-ratio` cells, `loading="lazy"`, placeholder | No layout shift, no layout library. |
| Viewer | Own small lightbox (zoom, pan, rotate, keyboard, swipe) | Not Bootstrap-themed otherwise; avoids 20–60 KB libraries. |
| UI | Bootstrap 5.3 classes, light DOM, `--kanoza-*` tokens | Inherits the host theme; same as the player. |
| Size budget | Core ≤ 15 KB gzip excluding `lit`; cloud providers lazy-loaded and ≤ 2 KB each | "Lightweight" is a CI-enforced requirement. |
| License | Apache-2.0 | Same as the player. |

## Architecture

```mermaid
flowchart TB
  subgraph Wrappers
    A[Angular] & R[React] & V[Vue] & J[Plain JS / CDN]
  end
  subgraph Core["kanoza-image-library · Lit, light DOM"]
    GC[Gallery controller<br/>paging, folders, selection]
    GR[Grid view]
    VW[Viewer / lightbox]
  end
  A & R & V & J --> Core
  GC --> P{ImageProvider}
  P --> ST[StaticImageProvider<br/>array of URLs]
  P --> LF[LocalFilesProvider<br/>File / directory handle]
  P --> S3[S3Provider<br/>ListObjectsV2 REST]
  P --> AZ[AzureBlobProvider<br/>List Blobs REST]
  P --> HP[HttpImageProvider<br/>JSON contract]
  S3 -.-> S3B[(S3 bucket)]
  AZ -.-> AZB[(Azure container)]
  HP -.-> BE[Your backend]
  GR & VW -. image bytes .-> CDN[Storage / CDN / blob URLs]
```

### Packages

| Package | Contents | Depends on |
| --- | --- | --- |
| `@kanoza/image-library` | Element, providers, grid, viewer, styles, types | `lit` |
| `@kanoza/image-library-react` | `createComponent` wrapper | core, `@lit/react` |
| `@kanoza/image-library-angular` | Standalone component | core |
| `@kanoza/image-library-vue` | `defineComponent` wrapper | core |
| `apps/demo-*` | One demo per framework | wrappers |
| `e2e` | Playwright against a static fixture server and mock S3/Azure endpoints | — |

## Provider contract

```ts
interface ImageItem {
  id: string;                 // stable key, e.g. object key or URL
  src: string;                // full-size URL (viewer)
  title?: string;             // defaults to file name without extension
  thumb?: string;             // grid URL; falls back to src
  srcset?: string;
  width?: number; height?: number;   // reserve space, avoid layout shift
  placeholder?: string;       // tiny data URI or colour
  alt?: string;
  sizeBytes?: number;
  takenAt?: string;
  expiresAt?: string | null;  // for signed URLs
}

interface FolderItem { id: string; name: string; }

interface ImagePage {
  folders: FolderItem[];
  items: ImageItem[];
  page: number; pageSize: number;
  nextCursor?: string;
  totalCount?: number;
}

interface ImageQuery { folder: string; page?: number; pageSize: number; cursor?: string; q?: string; signal?: AbortSignal }

interface ImageProvider {
  list(query: ImageQuery): Promise<ImagePage>;
  refresh?(id: string): Promise<ImageItem>;     // new signed URL
}
```

All implementations honour the same contract: `list` rejects with a typed `ImageLibraryError` (never returns a half page), honours `signal`, and returns `folders` only for the requested folder.

### Provider details

**StaticImageProvider.** Accepts `(string | Partial<ImageItem>)[]`; strings become `{ id: url, src: url, title: fileName }`. Filters to allowed schemes (`http`, `https`, `blob`, `data:image/*`). Paging, `q` filtering and total are in memory. `items` can be replaced at any time.

**LocalFilesProvider.** Built from `File[]`, `FileList` or a `FileSystemDirectoryHandle` (Chromium: walks sub-folders; elsewhere flat). Creates object URLs lazily and revokes them on removal and `disconnectedCallback`. Thumbnails by downscaling with `createImageBitmap` onto a canvas; unsupported formats (HEIC/RAW) show "Preview unavailable".

**S3Provider.** `GET {endpoint}/?list-type=2&prefix=…&delimiter=/&max-keys=…&continuation-token=…`. Parses `Contents`, `CommonPrefixes`, `NextContinuationToken`. Image URL is `{publicBaseUrl}/{key}` (or the presigned URL pattern the app supplies through `url-resolver`). Works for AWS S3, MinIO, R2, any S3-compatible store with CORS allowing `GET, HEAD`.

**AzureBlobProvider.** `GET {container}?restype=container&comp=list&prefix=…&delimiter=/&maxresults=…&marker=…&{sas}`. Parses `Blob`, `BlobPrefix`, `NextMarker`. Appends the SAS token to each image URL when present. Container CORS must allow `GET`, `HEAD`.

**HttpImageProvider.** `GET {provider-url}?folder=&page=&pageSize=&cursor=&q=` returning `ImagePage` JSON. Optional `GET {provider-url}/item?id=` for refresh. Supports `with-credentials` and `requestHeaders(url)`. This is the documented contract for any backend (including filesystem-backed ones).

Storage cannot filter by extension, so S3 and Azure providers keep requesting until they have `pageSize` images or the listing ends; an `ImageFilter` (extension list, configurable via `image-types`) decides what counts as an image.

## Component

### Structure

```
<kanoza-image-library>
 ├─ toolbar   breadcrumbs · search · density (S/M/L) · optional "Add files" picker
 ├─ grid      <button> cells: <img loading=lazy srcset>, placeholder, focus ring
 ├─ pager     Prev/Next, or numbered pages when totalCount is known
 └─ viewer    modal dialog: stage (zoom/pan) · prev/next · info · download
```

### Public API

```html
<kanoza-image-library
  source="s3"
  endpoint="https://my-bucket.s3.eu-west-1.amazonaws.com"
  folder="trips/2026/"
  page-size="24" columns="auto" theme="auto" fit="cover">
</kanoza-image-library>
```

| Attribute / property | Type | Default | Purpose |
| --- | --- | --- | --- |
| `items` | `(string \| ImageItem)[]` | — | Static array of URLs/objects |
| `files` | `File[] \| FileList \| FileSystemDirectoryHandle` | — | Browser files |
| `source` | `'s3' \| 'azure' \| 'http'` | inferred | Built-in provider by name |
| `endpoint`, `sas-token`, `public-base-url` | string | — | Cloud/HTTP location (S3 / Azure / backend) |
| `provider` | `ImageProvider` | — | Custom source |
| `folder` | string | `""` | Start folder / prefix |
| `page-size` | number | 24 | Images per page |
| `columns` | `'auto' \| number` | `auto` | Density (`auto` = min cell width) |
| `fit` | `'cover' \| 'contain'` | `cover` | Cell cropping |
| `thumb-template` | string | — | e.g. `{base}/_thumbs/320/{key}.webp` when the app has pre-made thumbnails |
| `image-types` | string | `jpg,jpeg,png,gif,webp,avif,svg` | Filter |
| `accept-drop`, `show-picker` | boolean | false | Let users drop / pick local files |
| `theme` | `'light' \| 'dark' \| 'auto'` | inherit | Colour mode |
| `hide-folders`, `hide-search`, `hide-download` | boolean | false | Opt out of parts |
| `with-credentials`, `requestHeaders` | boolean, `(url) => headers` | — | HTTP auth |

| Methods | Events |
| --- | --- |
| `open(id)`, `close()`, `next()`, `previous()` | `kanoza-ready`, `kanoza-select`, `kanoza-open`, `kanoza-close` |
| `goToPage(n)`, `openFolder(path)`, `refresh()` | `kanoza-page-change`, `kanoza-folder-change` |
| `setZoom(n)`, `rotate(deg)`, `refreshTheme()` | `kanoza-error` (`LIST_FAILED`, `LOAD_FAILED`, `EXPIRED`, `CORS`, `UNSUPPORTED_FORMAT`) |

Theme tokens: the same `--kanoza-*` set as the player (`accent`, `bg`, `surface`, `text`, `muted`, `border`, `radius`, `font`) plus `--kanoza-grid-gap`, `--kanoza-cell-min`, `--kanoza-overlay`.

### Viewer

`Enter`/click opens; `Esc` closes; `←/→` navigate and cross page boundaries; wheel / pinch / double-tap / `+ -` zoom; drag pans when zoomed; `0` resets; `R` rotates. Preloads neighbours only. Focus trapped in `role="dialog" aria-modal="true"`, restored to the opener on close. Honours `prefers-reduced-motion`.

### Performance rules

1. The grid requests only `thumb`/`srcset`, never `src`.
2. Cells reserve space from `width`/`height` (square default).
3. `loading="lazy"`, `decoding="async"`, first row `fetchpriority="high"`.
4. In-flight list calls abort on page or folder change.
5. Cloud providers and the viewer are dynamic imports; a grid-only page never downloads the viewer.
6. No images in the grid larger than needed: caveat below.

> **Caveat (important for lightweight):** without server-made thumbnails the grid downloads originals. With only the cloud REST providers, you must supply thumbnails (`thumb-template`, or `HttpImageProvider` returning `thumb`) or accept the cost. The default page size (24) and lazy loading bound the damage; the docs say this prominently.

## Security

- No secrets in the component; only public or time-limited URLs (SAS, presigned).
- URL schemes allowlisted: `http`, `https`, `blob`, `data:image/*`.
- SVG only via `<img>`, never inlined; scripts do not run.
- XML responses parsed with `DOMParser` (no entity expansion issues) and values treated as text; titles rendered with text bindings, never `innerHTML`.
- Local files never leave the device; object URLs revoked.
- Signed URLs refreshed ~60 s before `expiresAt` through `provider.refresh(id)`.
- Dependencies: `lit` only at runtime.

## Cloud setup the app owner must do (documented, not built)

| | S3 | Azure Blob |
| --- | --- | --- |
| Listing access | Public `ListBucket`, or presigned list URL from your backend | Public container (list level), or container SAS with `sp=rl` |
| CORS | `GET, HEAD` from site origin; expose `ETag` | `GET, HEAD` from site origin |
| Content-Type | Correct image types on upload | Same |
| Cache | `Cache-Control: public, max-age=31536000, immutable` on thumbnails | Same |

## Testing

| Level | What | Tools |
| --- | --- | --- |
| Unit | Providers (static, local, S3 XML, Azure XML, HTTP), paging, filter, URL allowlist, viewer maths | Vitest, fakes for `fetch` and clock (injected) |
| Provider contract | One shared suite run against every provider using fixtures | Vitest |
| Component | Rendering, events, keyboard, focus trap, SSR-safe import | Vitest + happy-dom |
| E2E | Grid → viewer → paging, per source, against a static fixture server + mock S3/Azure XML endpoints; axe | Playwright |
| Budget | Gzip size per entry point | `check-size` script in CI |

SOLID in practice: `fetch`, `Clock` and object-URL creation are injected into providers; the controller depends on `ImageProvider` only; the element renders and delegates, with no source-specific `if` chains (providers register by name).

## Risks and open questions

| Item | Note |
| --- | --- |
| Originals in the grid | Biggest weakness of a no-backend design; mitigated by `thumb-template`, `HttpImageProvider`, small pages. |
| CORS / public listing | S3 and Azure listing needs public list access or a pre-signed list URL; many teams will not allow public listing, so they will use `HttpImageProvider`. |
| Browser file support | Directory handle is Chromium-only; others get a flat list. |
| HEIC/TIFF/RAW | Not displayable in most browsers; shows a fallback and download. |
| Package scope | `@kanoza/image-library`; README says "kinora" — confirm. |
