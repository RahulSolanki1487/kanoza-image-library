# Kanoza Image Library — Design & Architecture

Status: Proposed · 2026-12-09 · Owner: Rahul · Modelled on [`kanoza-video-player`](../../kinora-video-player/docs/architecture.md)

## Summary

`<kanoza-image-library>` is one framework-agnostic web component (Lit, light DOM, Bootstrap 5.3) that shows a folder of images from **Azure Blob Storage** or **AWS S3** as a paged thumbnail grid, with a full-screen viewer (lightbox) for the image you click. Thin Angular, React and Vue wrappers sit on top. It is the sibling of `<kanoza-player>` and deliberately uses the same shape, so the two controls feel the same and share concepts:

| Kanoza video player | Kanoza image library |
| --- | --- |
| `<kanoza-player>` | `<kanoza-image-library>` |
| Playback engines (hls.js, Shaka, native) | **Viewer** (lightbox with zoom/pan) and **image loaders** (native, HEIC convert later) |
| `PlaylistProvider` (`HttpProvider`, `StaticProvider`) | `ImageProvider` (`HttpImageProvider`, `StaticImageProvider`) |
| `server/video-api` → S3 / Azure / GCS adapters | `server/image-api` → S3 / Azure adapters (GCS later) |
| `--kanoza-*` CSS tokens, `theme` attribute | Same tokens, plus grid tokens |
| Folder index (SQLite) | Same, reused |

Out of scope for v1: uploading, editing, deleting, albums/tags, face or object search, video.

## Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Component model | Lit web component core + Angular / React / Vue wrappers | One codebase; same as the video player. |
| Storage access | Browser calls **one backend endpoint**; the backend lists storage through per-cloud adapters | Keeps keys and listing permissions off the browser. Cloud-agnostic UI. |
| Storage adapters | `StorageAdapter` interface with `S3Adapter` (AWS SDK v3) and `AzureBlobAdapter` (`@azure/storage-blob`) | Open/closed: GCS or MinIO is a new class and a registration. |
| Access | Public URLs by default; short-lived signed URLs optional (S3 presigned, Azure user-delegation SAS) | Same as the video player. |
| Thumbnails | Never load full-size images in the grid. Use **pre-generated renditions** (default) or a **resizing CDN** | A 6 MB photo in a 200 px cell would make a page of 24 images ~140 MB. |
| Paging | Cursor paging by default; numbered pages when the optional folder index is on | S3 and Azure return no total; the video player solved this with a SQLite index. Reuse it. |
| Grid | CSS grid with `aspect-ratio` cells, `loading="lazy"`, `srcset`, blur placeholder | No layout shift, no JS layout library. A justified "masonry" layout is a later option. |
| Viewer | Own small lightbox: zoom, pan, rotate, keyboard, swipe, preload neighbours | Existing lightbox libraries are not Bootstrap-themed and add 20–60 KB. |
| UI | Bootstrap 5.3 classes in light DOM, `--kanoza-*` tokens | Inherits host theme; identical to the player. |
| License | Apache-2.0 | Same as the player. |

## Requirements and how they are met

| Requirement | How it is met | Runs in |
| --- | --- | --- |
| Load images from Azure Blob | `AzureBlobAdapter`: List Blobs by `prefix` + `delimiter=/`, `maxresults`, `marker` | Backend |
| Load images from AWS S3 | `S3Adapter`: `ListObjectsV2` with `Prefix`, `Delimiter=/`, `MaxKeys`, `ContinuationToken` | Backend |
| View images | Grid of thumbnails; click opens the viewer with zoom, pan, rotate, next/previous, download | Browser |
| Browse folders | Backend returns `folders[]` (common prefixes) plus `items[]`; component shows breadcrumbs | Both |
| Fast on big folders | Paged (default 24), lazy loading, responsive `srcset`, thumbnails not originals | Both |
| Private buckets | `ACCESS_MODE=signed`; component refreshes expiring URLs before they lapse | Backend + browser |
| Bootstrap look and theming | Light DOM Bootstrap 5.3 markup; `--kanoza-*` variables; `theme="light\|dark\|auto"` | Browser |
| Accessible | Grid is a list of buttons; viewer is a modal dialog with focus trap, `Esc`, arrow keys, alt text | Browser |
| Works without a backend | `StaticImageProvider` takes an array of URLs for small or public galleries | Browser |

## Architecture

```mermaid
flowchart TB
  subgraph Wrappers
    A[Angular] & R[React] & V[Vue] & J[Plain JS / CDN]
  end
  subgraph Core["kanoza-image-library core · Lit, light DOM"]
    GC[Gallery controller<br/>paging, folders, selection]
    GR[Grid view<br/>lazy thumbs, placeholders]
    VW[Viewer<br/>lightbox, zoom, pan, preload]
  end
  A & R & V & J --> Core
  GC -->|list + sign| API[server/image-api<br/>GET /api/images]
  API --> AD{StorageAdapter}
  AD --> AZ[(Azure Blob)]
  AD --> S3[(AWS S3)]
  API -.optional.-> IDX[(Folder index · SQLite)]
  GR -. thumbnails .-> CDN[CDN / storage]
  VW -. originals .-> CDN
  CDN --> AZ & S3
  W[Thumbnail worker<br/>Lambda / Azure Function + sharp] -.on upload.-> AZ & S3
```

Metadata goes through the backend; image bytes go straight from storage or the CDN to the browser.

### Packages (monorepo, npm workspaces)

| Package | Contents | Depends on |
| --- | --- | --- |
| `@kanoza/image-library` | Lit element, providers, grid, viewer, styles, types | `lit` |
| `@kanoza/image-library-react` | `createComponent` wrapper | core, `@lit/react` |
| `@kanoza/image-library-angular` | Standalone component | core |
| `@kanoza/image-library-vue` | `defineComponent` wrapper | core |
| `@kanoza/image-api` (`server/image-api`) | Listing + signing service, storage adapters, optional index | AWS SDK v3, `@azure/storage-blob` |
| `@kanoza/image-thumbs` (`server/thumbs`) | Thumbnail generator: pure function + S3 / Azure triggers | `sharp` |
| `apps/demo-*` | One demo per framework | wrappers |
| `e2e` | Playwright tests against Azurite + MinIO | — |

Wrappers and the core are **independent of the video player**. Shared pieces (`StorageAdapter`s, folder index, theme tokens, contrast helper) are first **copied** and then **extracted into `@kanoza/storage` and `@kanoza/theme`** once both products need the same version (Phase 5). Extracting up front would couple two release trains before the image API has settled.

## Frontend design

### Components

```
<kanoza-image-library>          orchestrates; owns state
 ├─ toolbar        breadcrumbs · search · density (S/M/L) · view toggle
 ├─ grid           <button> cells with <img loading=lazy srcset>, placeholder, selected state
 ├─ pager          Prev/Next, or numbered pages when totalCount is known
 └─ viewer         modal dialog: stage (zoom/pan) · filmstrip · info panel · actions
```

### Provider contract (the part that makes storage pluggable)

```ts
type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'gif' | 'svg' | 'other';

interface ImageItem {
  id: string;               // storage key, e.g. "trips/2026/IMG_001.jpg"
  title: string;            // file name without extension
  src: string;              // full-size URL (viewer)
  thumb?: string;           // default grid URL
  srcset?: string;          // "…/w320.webp 320w, …/w640.webp 640w, …"
  width?: number;           // pixels; lets the grid reserve space
  height?: number;
  placeholder?: string;     // tiny blurred data URI or BlurHash
  alt?: string;
  sizeBytes?: number;
  format?: ImageFormat;
  takenAt?: string;         // ISO date from EXIF when known
  expiresAt?: string | null;// set in signed mode
}

interface FolderItem { id: string; name: string; }   // a common prefix

interface ImagePage {
  folders: FolderItem[];
  items: ImageItem[];
  page: number;
  pageSize: number;
  nextCursor?: string;
  totalCount?: number;      // only when the folder index is on
}

interface ImageQuery { folder: string; page?: number; pageSize: number; cursor?: string; q?: string; signal?: AbortSignal }

interface ImageProvider {
  list(query: ImageQuery): Promise<ImagePage>;
  refresh?(id: string): Promise<ImageItem>;   // new signed URL
}
```

`HttpImageProvider` (default when `folder` is set) calls the backend. `StaticImageProvider` pages an in-memory array. Apps can supply their own.

### Public API

```html
<kanoza-image-library
  folder="trips/2026/"
  provider-url="/api/images"
  page-size="24"
  columns="auto"
  theme="auto"
  fit="cover">
</kanoza-image-library>
```

| Attribute / property | Type | Default | Purpose |
| --- | --- | --- | --- |
| `folder`, `provider-url` | string | `/api/images` | Folder through the backend |
| `items` | `ImageItem[]` | — | Static list from the app |
| `provider` | `ImageProvider` | — | Custom source |
| `page-size` | number | 24 | Images per page |
| `columns` | `'auto'` or number | `auto` | Grid density (`auto` = min cell width) |
| `fit` | `'cover' \| 'contain'` | `cover` | Cell cropping |
| `theme` | `'light' \| 'dark' \| 'auto'` | inherit | Colour mode |
| `hide-folders`, `hide-search`, `hide-download` | boolean | false | Opt out of parts |
| `with-credentials`, `requestHeaders` | boolean, `(url) => headers` | — | Auth for API calls |

| Methods | Events |
| --- | --- |
| `open(id)`, `close()`, `next()`, `previous()` | `kanoza-ready`, `kanoza-select`, `kanoza-open`, `kanoza-close` |
| `goToPage(n)`, `openFolder(path)`, `refresh()` | `kanoza-page-change`, `kanoza-folder-change` |
| `setZoom(n)`, `rotate(deg)`, `refreshTheme()` | `kanoza-error` (`code`: `LIST_FAILED`, `LOAD_FAILED`, `EXPIRED`, `UNSUPPORTED_FORMAT`) |

Theme tokens are the same `--kanoza-*` set as the player, plus `--kanoza-grid-gap`, `--kanoza-cell-min` (min cell width) and `--kanoza-overlay` (viewer backdrop).

### Viewer behaviour

- Opens on click or `Enter`; `Esc` closes; `←/→` navigate across the current page and cross page boundaries by loading the next page.
- Zoom with wheel, pinch, double-tap or `+/-`; pan by drag when zoomed; `0` resets; `R` rotates.
- Preloads the next and previous original; releases others (memory on phones).
- Focus is trapped in a `role="dialog" aria-modal="true"` container and restored to the originating cell on close.
- Honours `prefers-reduced-motion`.

### Performance rules

1. The grid only ever requests `thumb`/`srcset`, never `src`.
2. Every cell has `width`/`height` (or a square default) so nothing shifts as images load.
3. `loading="lazy"` plus `decoding="async"`; first row `fetchpriority="high"`.
4. Placeholder (LQIP / BlurHash) shown until the thumbnail decodes.
5. Aborts in-flight list requests on page change (`AbortController`).
6. Prefetch the next page's metadata when the user nears the end (idle time only).

## Backend design (`server/image-api`)

### Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/images?folder=&page=&pageSize=&cursor=&q=` | List one page → `ImagePage` |
| `GET /api/images/item?id=` | Fresh signed URLs for one image (signed mode) |
| `POST /api/index/rebuild?folder=` · `POST /api/index/events` | Optional folder index (shared-secret protected) |
| `GET /healthz` | Liveness |

### Layers (SOLID, dependencies point inward)

```
HTTP handlers (parse, call one service, return)         ← Fastify/Express routes
        │
ImageListingService  (business rules: filter images, fill the page, map to ImageItem)
        │ depends on interfaces it owns
        ├─ StorageAdapter      list(prefix, cursor, limit) → { entries, folders, nextCursor }
        ├─ UrlSigner           sign(key, ttl) → { url, expiresAt }
        ├─ ThumbnailResolver   renditions(key) → { thumb, srcset, width?, height? }
        ├─ FolderIndexReader / FolderIndexWriter   (optional)
        ├─ Clock, Config      (injected)
        └─ ImageFilter        isImage(entry) — extension / content-type rules in data
```

Implementations (infrastructure): `S3StorageAdapter` + `S3UrlSigner`; `AzureStorageAdapter` + `AzureUrlSigner`; `SqliteFolderIndex`. A **registry** keyed by `STORAGE_PROVIDER` picks the adapter at start-up, so adding GCS is a new class and one registration line, with no `switch` in business code. Test fakes (`InMemoryStorageAdapter`) honour the same contract: same cursor semantics and same failure modes.

### Listing algorithm

Storage cannot filter by extension, so the service keeps calling `adapter.list` until it has `pageSize` images or the listing ends (like the video API). `Delimiter=/` yields sub-folders, returned only on the first page of a folder. Keys outside `ROOT_PREFIX` return 400; `..` and absolute paths are rejected before any storage call.

### Configuration (environment variables)

| Variable | Meaning |
| --- | --- |
| `STORAGE_PROVIDER` | `s3` or `azure` |
| `ACCESS_MODE` | `public` (default) or `signed` |
| `SIGNED_URL_TTL_SECONDS` | default 3600 |
| `ROOT_PREFIX` | confines listing |
| `PUBLIC_BASE_URL` | CDN / custom domain |
| `THUMB_STRATEGY` | `prefix` (pre-generated), `cdn-query` (resizing CDN) or `none` |
| `THUMB_PREFIX`, `THUMB_WIDTHS` | e.g. `_thumbs/`, `320,640,1280` |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` | S3 / MinIO / R2; credentials from the AWS chain |
| `AZURE_STORAGE_ACCOUNT` (+ managed identity) or `AZURE_STORAGE_CONNECTION_STRING` | Azure |
| `INDEX_PATH`, `INDEX_EVENTS_TOKEN` | optional folder index |
| `CORS_ORIGINS` | allowed origins |

### Cloud specifics

| | AWS S3 | Azure Blob |
| --- | --- | --- |
| List | `ListObjectsV2` (max 1000) | List Blobs (max 5000) |
| Folder split | `Prefix` + `Delimiter=/` → `CommonPrefixes` | `prefix` + `delimiter=/` → `BlobPrefix` |
| Cursor | `NextContinuationToken` | `NextMarker` |
| Public | bucket policy or CloudFront OAC | container public-access level, or Front Door/CDN |
| Signed | presigned GET (SigV4) | user-delegation SAS (prefer) or account-key SAS |
| Auth | IAM role / credential chain | Managed identity (`DefaultAzureCredential`); role *Storage Blob Data Reader* + *Delegator* |
| Upload event | S3 Event Notification → Lambda/EventBridge | Event Grid `BlobCreated` → Function |
| Local dev | MinIO or SeaweedFS | Azurite |

## Thumbnails and formats

**Never serve originals to the grid.** Two strategies behind `ThumbnailResolver`:

1. **`prefix` (default, cloud-neutral).** A worker triggered by upload events (Lambda for S3, Azure Function for Blob) uses `sharp` to write `_thumbs/320/<key>.webp`, `640`, `1280`, and records width/height. The resolver builds the URLs from the key. Missing renditions fall back to the original (slow but correct) and queue a generation job. Also fixes EXIF orientation, and can emit a ~20-byte BlurHash into object metadata.
2. **`cdn-query`.** A resizing CDN (CloudFront + image-handler Lambda, Azure Front Door + Function, Cloudflare Images, imgproxy) takes `?w=640&fmt=webp`. No stored renditions; per-request cost and a CDN dependency.

| Format | Browser support | Handling |
| --- | --- | --- |
| JPEG, PNG, WebP, GIF | All | Direct |
| AVIF | Chrome, Firefox, Safari 16.4+ | Direct; WebP/JPEG rendition as fallback |
| SVG | All | Load **only through `<img>`**, never inline; scripts do not run. Not resized. |
| HEIC/HEIF | Safari only | Thumbnail worker converts to JPEG/WebP; viewer uses the converted rendition |
| TIFF, RAW, BMP | Unreliable | Convert in the worker; otherwise show "Preview unavailable" and offer download |

## Security

- The browser never receives storage credentials; only URLs (public or time-limited).
- Path handling: normalise, reject `..`, enforce `ROOT_PREFIX` on every request.
- Index endpoints require a shared secret; unset means not served.
- Least-privilege storage roles: list + read only; the thumbnail worker alone gets write on `_thumbs/`.
- Bucket **CORS**: `GET, HEAD` from site origins (needed for `fetch`-based download and canvas); correct `Content-Type` on upload; `Cache-Control: public, max-age=31536000, immutable` on renditions.
- Signed URLs: the component refreshes ~60 s before `expiresAt` through `refresh(id)` without closing the viewer.
- Alt text defaults to the title; apps can supply real `alt`.
- Dependency licences limited to permissive (Apache-2.0 / MIT / BSD).

## Testing strategy

| Level | What | Tools |
| --- | --- | --- |
| Unit | Providers, paging, key/path validation, listing service, signer wrappers, viewer maths (zoom/pan clamp), format detection | Vitest; **fakes for every injected dependency** (clock, adapter, signer) |
| Contract | One shared adapter test-suite run against `InMemory`, `S3` (MinIO) and `Azure` (Azurite) so all honour the same contract | Vitest + docker compose |
| Component | Element rendering, events, keyboard, focus trap, SSR safety | Vitest + jsdom/happy-dom |
| E2E | Grid → open viewer → navigate → paginate, against Azurite and MinIO; axe accessibility; visual snapshots | Playwright |
| Budget | Core bundle size check in CI (target ≤ 15 KB gzip, excluding `lit`) | size script |

## Risks and open questions

| Item | Note |
| --- | --- |
| Thumbnail strategy | `prefix` needs a worker per cloud; `cdn-query` needs a CDN product. Default to `prefix`; confirm which cloud(s) you deploy to. |
| Index with several API instances | SQLite file is single-instance; a Redis/DB implementation of the same two interfaces is the escape hatch (as in video ADR 0005). |
| Very large originals (50 MB+) | Viewer should prefer a 2048 px "large" rendition and offer the original on demand. |
| Shared code with the video player | Copy first, extract in Phase 5 once APIs are stable. |
| Naming | Repo folder is `kanoza-image-library`; the README title says `kinora-`. Confirm the `@kanoza/*` scope. |
