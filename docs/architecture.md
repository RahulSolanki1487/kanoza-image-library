# Kanoza Image Library — Frontend Component Design

Status: Proposed (frontend only) · 2026-12-09 · Owner: Rahul · Modelled on `kanoza-video-player`'s player package

## Summary

`<kanoza-image-library>` is a lightweight, framework-agnostic web component (Lit, light DOM, Bootstrap 5.3) that displays images from a **source** as a paged thumbnail grid, with a full-screen viewer for the image you click. Thin Angular, React and Vue wrappers sit on top.

**Scope: the component, plus reference samples.** The shipped, versioned product is the component and its wrappers. It has no server of its own and does not upload. Alongside it the repo carries **sample apps and read-only reference backends in C#, Java and Python**, laid out like `kanoza-file-explorer`, so anyone can copy a working end-to-end example. The backends are samples, not a supported service: they implement the documented `HttpImageProvider` contract and are not published to npm.

Out of scope: a production image service, upload, edit, delete, tags, search index, video.

```
Angular / React / Vue component → @kanoza/image-library (core) → HTTP API (Python | C# | Java) → Local | Azure Blob | S3
```

## Repository layout

| Folder | What it is |
| --- | --- |
| `packages/core` | The web component, providers, viewer, styles, types (`@kanoza/image-library`) |
| `packages/react`, `packages/vue`, `packages/angular` | Wrappers, each with a runnable demo app (Angular's publishable library in `packages/angular/lib`) |
| `backend/python`, `backend/dotnet`, `backend/java` | Equivalent read-only sample APIs (FastAPI, ASP.NET Core minimal API, Spring Boot) |
| `backend/sample-images` | A few photos in nested folders for the local provider |
| `docs/` | `architecture.md`, `plan.md`, `GETTING-STARTED.md`, `contract.md`, screenshots |
| `e2e/` | Playwright tests |
| `.github/workflows` | CI (frontend + three backend jobs), publish |

## Sources

Each source is an `ImageProvider`; the grid and viewer never know which one is in use.

| Source | Provider | Needs | Notes |
| --- | --- | --- | --- |
| **Array of URLs** (strings or objects) | `StaticImageProvider` | nothing | Default for small/public galleries, CMS output |
| **AWS S3** | `S3Provider` | Public bucket, or a presigned/credentialed list URL; bucket CORS | Calls `ListObjectsV2` REST directly (XML), no AWS SDK |
| **Azure Blob Storage** | `AzureBlobProvider` | Public container, or container SAS URL (`sp=rl`); container CORS | Calls List Blobs REST directly (XML), no Azure SDK |
| **Any backend** | `HttpImageProvider` | An endpoint returning the JSON contract below | Use for private buckets with server-side signing, filesystem folders, databases. **Reference implementations in Python, C# and Java ship in `backend/`.** |
| **Your own** | any `ImageProvider` | — | Interface below |

**Local files are always served through a backend.** The component never reads the user's disk. A server folder (local disk, network share) is exposed by the `local` storage provider of a reference backend (or your own), which returns the files to the frontend as a collection (`ImagePage` with `items[]` and `folders[]`) through `HttpImageProvider`. There is no browser file picker, drag-and-drop or `showDirectoryPicker` support.

### Credentials rule

The component never holds long-lived secrets. Direct S3/Azure modes accept only **public** or **time-limited URLs** (presigned list URL, SAS token). Apps with private data mint those URLs in their own backend and pass them in, or use `HttpImageProvider` and let the backend list and sign.

## Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Component model | Lit core + Angular / React / Vue wrappers | Same as the video player. |
| Cloud access | Direct REST list calls with `fetch` and a tiny XML parser, **no cloud SDKs** | Keeps the bundle small; SDKs are 100 KB+. |
| Providers | One `ImageProvider` interface; each source is a class registered by name | Open/closed: a new source adds a class and a registration. |
| Thumbnails | **None in v1.** The grid shows the `thumb` URL when an item has one (optional field, `thumb-template` pattern), otherwise `src` scaled by CSS. Nothing generates thumbnails. | Decided: keeps the component and the three backends small. Thumbnail generation can be added later without changing the contract. |
| Paging | Client-side paging over a cursor; numbered pages when the total is known | S3/Azure return no total; static arrays and the local-disk backend do. |
| Grid | CSS grid, `aspect-ratio` cells, `loading="lazy"`, placeholder | No layout shift, no layout library. |
| Viewer | Own small lightbox: zoom in/out, rotate, slideshow (auto-play next image), pan, swipe, full keyboard control | Not Bootstrap-themed otherwise; avoids 20–60 KB libraries. |
| UI | **Bootstrap 5.3 is the design system.** Markup uses Bootstrap components and utilities (`btn`, `btn-group`, `breadcrumb`, `pagination`, `form-control`, `modal`-style dialog, `spinner-border`, `alert`, `ratio`, `visually-hidden`); light DOM so the host's Bootstrap CSS applies. Styling follows the Bootstrap **SCSS theming standard** (see *Theming and rebranding*). | One familiar system; users rebrand the same way they rebrand Bootstrap. |
| Size budget | Grid ≤ 15 KB and lazy-loaded viewer ≤ 12 KB (minified + gzip, excluding `lit`); each cloud source lazy-loaded and ≤ 2.5 KB including the listing helpers it shares | "Lightweight" is a CI-enforced requirement. |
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
  modifiedAt?: string;
  contentType?: string;
  metadata?: Record<string, string>;  // extra labelled fields from the provider (e.g. Azure access tier, S3 storage class, EXIF)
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


**S3Provider.** `GET {endpoint}/?list-type=2&prefix=…&delimiter=/&max-keys=…&continuation-token=…`. Parses `Contents`, `CommonPrefixes`, `NextContinuationToken`. Image URL is `{publicBaseUrl}/{key}` (or the presigned URL pattern the app supplies through `url-resolver`). Works for AWS S3, MinIO, R2, any S3-compatible store with CORS allowing `GET, HEAD`.

**AzureBlobProvider.** `GET {container}?restype=container&comp=list&prefix=…&delimiter=/&maxresults=…&marker=…&{sas}`. Parses `Blob`, `BlobPrefix`, `NextMarker`. Appends the SAS token to each image URL when present. Container CORS must allow `GET`, `HEAD`.

**HttpImageProvider.** `GET {endpoint}?path=&page=&pageSize=&token=&q=` returning JSON (`folders`, `items`, `totalCount?`, `nextToken?`). Optional `GET {endpoint}/item?id=` for refresh. Supports `with-credentials` and `requestHeaders(url)`. The normative description is [`docs/contract.md`](contract.md); the client copies only known fields and validates URLs.

Storage cannot filter by extension, so S3 and Azure providers keep requesting until they have `pageSize` images or the listing ends; an `ImageFilter` (extension list, configurable via `image-types`) decides what counts as an image.

## Reference backends (samples)

Three equivalent implementations of one HTTP contract; the component does not care which is used.

| Folder | Stack | Run | Test |
| --- | --- | --- | --- |
| `backend/python` | FastAPI | `uvicorn app.main:app_factory --factory --port 8081` | `pytest` |
| `backend/dotnet` | ASP.NET Core minimal API (.NET 10) | `dotnet run --project ImageLibrary.Api --urls http://localhost:8081` | `dotnet test` |
| `backend/java` | Spring Boot 3 (Java 17) | `mvn spring-boot:run -Dspring-boot.run.arguments=--server.port=8081` | `mvn test` |

### Contract (`docs/contract.md`)

| Route | Response |
| --- | --- |
| `GET /api/images?path=a/b&page=&pageSize=&token=&q=` | `ImagePage`: `folders[]`, `items[]` (`ImageItem` with `thumb`, `src`, `width`, `height`), `nextToken?`, `totalCount?` |
| `GET /api/images/item?id=` | One `ImageItem` with fresh signed URLs (refresh) |
| `GET /api/images/file?path=` | Original bytes with `Range`, `ETag`; how local-disk images reach the browser (cloud providers return direct or signed URLs instead) |

The normative contract, with field tables and error rules, is [`contract.md`](contract.md).

Paths use `/`, no leading slash, `""` is the root. Errors: `400 {error}` for a bad path, `404 {error}` when missing; non-GET returns 405.

### Storage providers (same three in each language)

| | Local disk | Azure Blob | AWS S3 |
| --- | --- | --- | --- |
| Python env | `STORAGE_PROVIDER=local LOCAL_ROOT=../sample-images` | `STORAGE_PROVIDER=azure AZURE_STORAGE_CONNECTION_STRING=… AZURE_CONTAINER=images` | `STORAGE_PROVIDER=s3 S3_BUCKET=… S3_REGION=…` (`S3_ENDPOINT_URL` for MinIO) |
| .NET | `Storage__Provider=local Storage__LocalRoot=…` | `Storage__Provider=azure …` | `Storage__Provider=s3 …` |
| Java | `STORAGE_PROVIDER=local STORAGE_LOCALROOT=…` | `STORAGE_PROVIDER=azure …` | `STORAGE_PROVIDER=s3 …` |

Also `PAGE_SIZE`, `CORS_ORIGINS`, `ACCESS_MODE` (`public` or `signed`).

Each backend has the same small structure: a **storage interface** (list, stat, open; no write methods), three implementations, a path normaliser (rejects `..`, `\`, symlink escapes), an image filter, and thin route handlers that parse input, call one service and return. Registration picks the provider from config, so a new store is a new class. `fetch`-free, clock and config injected, so each backend is unit-testable with an in-memory fake.

**Samples, not products:** read-only by design; no authentication by default (marked extension points: FastAPI dependency, `.RequireAuthorization()`, Spring Security); give the storage credential read-only access (*Storage Blob Data Reader*, `s3:ListBucket` + `s3:GetObject`).

Each backend fills `ImageItem` with name, path, size, modified date and content type, plus provider extras in `metadata` (Azure access tier and ETag, S3 storage class and ETag, local file times); image dimensions and EXIF are not computed server-side (no image libraries), so the component reads them in the browser. Thumbnails are not part of v1: backends return original URLs (`src`) and may include `width`/`height` when cheaply known. An item may carry an optional `thumb` URL, so a later release or your own backend can add thumbnails with no contract change.

## Component

### Structure

```
<kanoza-image-library>
 ├─ toolbar   breadcrumbs · search · density (S/M/L)
 ├─ grid      <button> cells: <img loading=lazy srcset>, placeholder, focus ring
 ├─ pager     Prev/Next, or numbered pages when totalCount is known
 └─ viewer    modal dialog: toolbar (zoom −/+, fit, rotate ⟲/⟳, play/pause, info, download, close) · stage (zoom/pan) · prev/next · counter "3 of 24" · optional right metadata panel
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
| `source` | `'s3' \| 'azure' \| 'http'` | inferred | Built-in provider by name |
| `endpoint`, `sas-token`, `public-base-url` | string | — | Cloud/HTTP location (S3 / Azure / backend) |
| `provider` | `ImageProvider` | — | Custom source |
| `folder` | string | `""` | Start folder / prefix |
| `page-size` | number | 24 | Images per page |
| `columns` | `'auto' \| number` | `auto` | Density (`auto` = min cell width) |
| `fit` | `'cover' \| 'contain'` | `cover` | Cell cropping |
| `thumb-template` | string | — | e.g. `{base}/_thumbs/320/{key}.webp` when the app has pre-made thumbnails |
| `image-types` | string | `jpg,jpeg,png,gif,webp,avif,svg` | Filter |
| `theme` | `'light' \| 'dark' \| 'auto'` | inherit | Colour mode |
| `hide-folders`, `hide-search`, `hide-download` | boolean | false | Opt out of parts |
| `slideshow-interval` | number (ms) | `4000` | Delay per image while playing (min 1000) |
| `slideshow-loop` | boolean | `true` | Wrap to the first image after the last |
| `slideshow-autostart` | boolean | `false` | Start playing when the viewer opens |
| `zoom-min`, `zoom-max`, `zoom-step` | number | `1`, `8`, `0.25` | Zoom limits and step |
| `hide-viewer-tools` | string | — | Comma list of tools to hide: `zoom,rotate,play,download,fit,info` |
| `show-metadata` | boolean | `false` | Open the viewer with the right-hand metadata panel visible (users can still toggle it) |
| `hide-metadata` | boolean | `false` | Remove the metadata panel and its button entirely |
| `metadata-fields` | string | `name,format,size,dimensions,modified,path` | Ordered fields to show; add `taken,camera,exif,custom` |
| `metadata-position` | `'right' \| 'bottom'` | `right` | Bottom sheet is used automatically on narrow screens |
| `show-count` | boolean | `true` | Show the image counters (grid and viewer) |
| `with-credentials`, `requestHeaders` | boolean, `(url) => headers` | — | HTTP auth |

| Methods | Events |
| --- | --- |
| `open(id)`, `close()`, `next()`, `previous()` | `kanoza-ready`, `kanoza-select`, `kanoza-open`, `kanoza-close` |
| `goToPage(n)`, `openFolder(path)`, `refresh()` | `kanoza-page-change`, `kanoza-folder-change` |
| `zoomIn()`, `zoomOut()`, `setZoom(n)`, `resetZoom()`, `rotateLeft()`, `rotateRight()`, `rotate(deg)` | `kanoza-zoom`, `kanoza-rotate`, `kanoza-slideshow-start`, `kanoza-slideshow-stop`, `kanoza-slideshow-tick` |
| `play()`, `pause()`, `togglePlay()`, `refreshTheme()` | `kanoza-error` (`LIST_FAILED`, `LOAD_FAILED`, `EXPIRED`, `CORS`, `UNSUPPORTED_FORMAT`) |

Theming is described in *Theming and rebranding* below.

### Viewer

**Standard image features:**

| Feature | Behaviour |
| --- | --- |
| **Zoom in / out** | Toolbar buttons, `+` / `-` (and `=`), `Ctrl`+wheel / wheel, pinch, double-click / double-tap (toggle fit ↔ 2×). Steps of `zoom-step` between `zoom-min` and `zoom-max`; zoom centres on the cursor or pinch point; current level shown (e.g. "150%") in a live region. |
| **Fit / reset** | `0` or the Fit button returns to fit-to-screen, zoom 100% and rotation 0. `1` shows actual size (100% of pixels). |
| **Pan** | Drag (mouse/touch) or arrow keys when zoomed (`Shift`+arrows for larger steps); clamped so the image cannot leave the stage. |
| **Rotate** | Rotate left / right in 90° steps (`[` / `]` or `L` / `R`); animated, per-image state reset on navigation (optionally kept with `keep-transform`). Display-only; never alters the file. |
| **Auto-play next image (slideshow)** | Play/Pause button or `Space` / `P`. Advances every `slideshow-interval` ms, crossing page boundaries by loading the next page, wraps if `slideshow-loop`. A progress ring shows time to the next image. Pauses on user interaction (zoom, pan, manual navigation, hover/focus on controls), when the tab is hidden, and when the image is still loading; waits for the next image to load before the countdown starts. Respects `prefers-reduced-motion` (no cross-fade; still advances). Optional fullscreen via `F`. |
| **Position and counts** | The viewer toolbar always shows **where you are**: "Image 3 of 24" (title attribute and `aria-label` carry the file name too). The grid header shows the range and total: "Showing 1–24 of 137 images". When the total is not known (S3/Azure cursor paging, no index), it reads "Image 3 of 24+" and "Showing 1–24", and becomes exact once the last page is reached; folders also show their image count when the provider supplies it. Counts update with search/filter, and the position is announced to screen readers on every change. |
| **Navigation** | Prev/next buttons, `←` / `→` (when not zoomed), `Home` / `End`, swipe; neighbours preloaded, others released. |
| **Metadata panel** | Optional right-hand panel, see below. |
| **Other** | Download button, `Esc` closes. |

**Metadata preview panel (optional).** Enabled with `show-metadata` (open by default) or toggled by the info button / `I` (removed with `hide-metadata`). It sits on the right of the stage; below 768 px it becomes a bottom sheet. The stage resizes so the image is never covered; the open/closed state is remembered for the session (`sessionStorage`).

| Group | Fields | Where they come from |
| --- | --- | --- |
| General | Name, path, format / content type, file size, modified date | Provider (`ImageItem`); every source supplies at least name and path |
| Image | Dimensions (width × height), megapixels, aspect ratio, orientation | `width` / `height` if given, otherwise read from the loaded image (`naturalWidth/Height`) |
| Capture (optional) | Date taken, camera, lens, exposure, ISO, GPS | `metadata`/`takenAt` from the provider, or the **optional lazy EXIF reader** (`@kanoza/image-library/exif`, JPEG/TIFF headers via a ranged request, loaded only when the panel is open and `exif` is in `metadata-fields`) |
| Provider extras | Azure access tier and ETag, S3 storage class, custom keys | `metadata` map |

Behaviour: fields without a value are hidden, not shown as "—"; long values wrap or truncate with a title; dates use `Intl.DateTimeFormat` and sizes `Intl.NumberFormat` in the page locale; values are copyable (button per row); location is shown as text with an optional link only if the app opts in. Metadata is rendered as text (never as HTML). Custom rows or the whole panel can be replaced with the `metadataTemplate` slot/prop. The panel is a labelled `<aside role="complementary">` (`aria-label="Image details"`), is reachable by `Tab` right after the toolbar, uses a description list (`<dl>`), and changes of image update it in place with the polite live region announcing only the image change (not every field). GPS and EXIF are never fetched unless requested.

**Keyboard and accessibility (WCAG 2.2 AA target):**

| Area | Requirement |
| --- | --- |
| Grid | Each cell is a native `<button>` in a labelled list; tab stops by roving `tabindex` with arrow-key movement (`←→↑↓`, `Home`, `End`, `PageUp/PageDown` for pages); `Enter` / `Space` opens. Visible focus ring using `--kz-accent`. |
| Dialog | `role="dialog"`, `aria-modal="true"`, `aria-label` = image title; focus moves to the dialog on open, is **trapped** while open, and returns to the originating cell on close; background is `inert`. `Esc` closes. |
| Controls | Every control is a real `<button>` with an accessible name and `aria-pressed` for play/pause; tooltips are not the only label; tab order follows toolbar order; all actions have shortcuts (table below) and **no function requires a pointer, drag or gesture** (WCAG 2.5.1/2.5.7). |
| Announcements | A polite `aria-live` region announces "Image 3 of 24: Beach", zoom level, rotation, and "Slideshow playing / paused". Slideshow ticks announce the new image title only once per change. |
| Slideshow | Pausable/stoppable by the user at any time (WCAG 2.2.2); never auto-starts unless `slideshow-autostart`; pauses while a control has focus; honours `prefers-reduced-motion`. |
| Visuals | Alt text from `alt` or title; 4.5:1 text and 3:1 control contrast in the default theme and kept by `color-contrast()` for the accent; targets ≥ 44 px on touch; works at 200% browser zoom and in forced-colors mode (uses `currentColor`/system colours). |
| Testing | Unit tests for key maps and focus management; Playwright keyboard-only flows; `axe-core` on grid and open viewer with zero violations; manual NVDA/VoiceOver pass before release. |

**Keyboard shortcuts (viewer):**

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| `Esc` | Close | `Space` / `P` | Play / pause slideshow |
| `←` / `→` | Previous / next (pan when zoomed) | `+` / `=` | Zoom in |
| `Home` / `End` | First / last image | `-` | Zoom out |
| `0` | Fit and reset | `1` | Actual size (100%) |
| `[` / `L` | Rotate left | `]` / `R` | Rotate right |
| `F` | Fullscreen | `D` | Download |
| `I` | Toggle metadata panel | `?` | Show shortcut help |

Shortcuts are ignored while typing in a field, use no browser-reserved combinations, and a `?` overlay lists them. Key bindings live in one table (data, not branches) so apps can remap them through the `keymap` property.

Implementation notes: zoom/pan/rotate use a single CSS `transform` on the stage image driven by a pure transform model (`scale`, `x`, `y`, `rotation`, clamp functions) that is unit-tested without the DOM; the slideshow is a small controller with an injected timer/clock so it is testable with fake timers.

### Performance rules

1. The grid uses `thumb`/`srcset` when an item has them, otherwise `src`.
2. Cells reserve space from `width`/`height` (square default).
3. `loading="lazy"`, `decoding="async"`, first row `fetchpriority="high"`.
4. In-flight list calls abort on page or folder change.
5. Cloud providers and the viewer are dynamic imports; a grid-only page never downloads the viewer.
6. No images in the grid larger than needed: caveat below.

> **Caveat (v1 decision: no thumbnails):** the grid downloads the original images, bounded by lazy loading and the default page size of 24. Large originals make big folders slow on mobile data. Apps that already have smaller copies can point to them with `thumb-template` or an item's `thumb`.

## Theming and rebranding

The component is built **on Bootstrap 5.3** and themed the way Bootstrap itself is: Sass variables for build-time customisation, CSS custom properties for run-time customisation. Rebranding never requires editing library files.

### What ships

| File | Purpose |
| --- | --- |
| `scss/_variables.scss` | Every default, each marked `!default` so users override before import (`$kz-accent`, `$kz-grid-gap`, `$kz-cell-min`, `$kz-radius`, `$kz-overlay-bg`, `$kz-viewer-controls-bg`, …). Defaults derive from Bootstrap variables (`$primary`, `$border-radius`, `$body-bg`, `$font-family-base`) so a rebranded Bootstrap rebrands the component for free. |
| `scss/_maps.scss` | Sass maps for sizes (`$kz-densities: (sm: 120px, md: 180px, lg: 260px)`) and colour roles; merged with user maps, like Bootstrap's `$theme-colors`. |
| `scss/_mixins.scss` | `kz-cell-variant`, `kz-density`, `kz-color-mode` helpers, reusable in custom themes. |
| `scss/_image-library.scss` | The component rules; reads `--kz-*` custom properties, falling back to Bootstrap's `--bs-*`. |
| `scss/_index.scss` (`@use "@kanoza/image-library/scss"`) | Sass module entry with `@forward … show` of the public variables and mixins. |
| `dist/image-library.css` | Precompiled default theme for users without Sass (`@kanoza/image-library/image-library.css`). |

Naming follows Bootstrap: component prefix `kz-`, variables `$kz-*`, CSS variables `--kz-*`, no `!important`, no ID selectors, low specificity, so apps override with plain CSS.

### Three ways to rebrand

1. **Sass (build time, recommended).** Override defaults when importing, and recompile with your own Bootstrap overrides in one pass:

```scss
@use "@kanoza/image-library/scss" with (
  $kz-accent: #0f766e,
  $kz-radius: 0.75rem,
  $kz-grid-gap: 1rem,
  $kz-cell-min: 200px
);
```
   Or the classic Bootstrap order: set `$primary`, `$border-radius` etc., import Bootstrap's `functions`, `variables` and `maps`, then the component partials, then `bootstrap`. Bootstrap changes flow through.
2. **CSS custom properties (run time, no rebuild).** Override on `:root`, a wrapper, or the element itself, including per-instance themes:

```css
kanoza-image-library {
  --kz-accent: #0f766e;
  --kz-radius: .75rem;
  --kz-grid-gap: 1rem;
  --kz-cell-min: 200px;
  --kz-overlay-bg: rgb(0 0 0 / .9);
}
```
3. **Bootstrap color modes.** `data-bs-theme="dark"` on any ancestor (or `theme="light|dark|auto"` on the element, which sets it) switches colours through Bootstrap's `--bs-*` variables; `$kz-enable-dark-mode` mirrors Bootstrap's `$enable-dark-mode`.

### Tokens

| CSS variable | Sass variable | Styles | Default |
| --- | --- | --- | --- |
| `--kz-accent` | `$kz-accent` | Focus ring, selected cell, active page, viewer controls | `var(--bs-primary)` |
| `--kz-accent-contrast` | computed with `color-contrast()` | Text on accent | auto |
| `--kz-bg`, `--kz-surface`, `--kz-text`, `--kz-muted`, `--kz-border` | `$kz-bg`, … | Surfaces, text, borders | `--bs-body-bg`, `--bs-tertiary-bg`, `--bs-body-color`, `--bs-secondary-color`, `--bs-border-color` |
| `--kz-radius` | `$kz-radius` | Cells, buttons, viewer | `var(--bs-border-radius)` |
| `--kz-font` | `$kz-font-family` | Text | `var(--bs-body-font-family)` |
| `--kz-grid-gap` | `$kz-grid-gap` | Gap between cells | `.5rem` |
| `--kz-cell-min` | `$kz-cell-min` | Minimum cell width (drives `columns="auto"`) | `180px` |
| `--kz-cell-aspect` | `$kz-cell-aspect` | Cell ratio (`1 / 1`, `4 / 3`, …) | `1 / 1` |
| `--kz-overlay-bg` | `$kz-overlay-bg` | Viewer backdrop | `rgb(0 0 0 / .85)` |
| `--kz-hover-scale`, `--kz-transition` | `$kz-hover-scale`, `$kz-transition` | Cell hover effect and motion (disabled by `prefers-reduced-motion`) | `1.02`, `.15s ease` |

### Per-part tokens (everything is customisable)

**Rule: every visual property of every part has its own token, and each falls back to the global token above.** Set only the global ones for a quick rebrand, or override a single part. Per part the pattern is the same: `--kz-<part>-bg`, `-color`, `-border-color`, `-border-width`, `-border-style`, `-radius`, `-padding`, `-shadow`, `-font-size`, plus `-hover-*`, `-active-*`, `-focus-*`, `-disabled-*` and `-selected-*` variants of bg, color and border-color where the part has that state. Each has a matching `$kz-<part>-*` Sass variable (`!default`) and a Sass map entry, so build-time and run-time overrides cover the same surface.

| Part (`<part>`) | Class | Example tokens |
| --- | --- | --- |
| `root` | `.kz-root` | `--kz-root-bg`, `--kz-root-border-color`, `--kz-root-border-width`, `--kz-root-radius`, `--kz-root-padding` |
| `toolbar` | `.kz-toolbar` | `--kz-toolbar-bg`, `--kz-toolbar-border-color`, `--kz-toolbar-color` |
| `breadcrumb` | `.kz-breadcrumb` | `--kz-breadcrumb-color`, `--kz-breadcrumb-link-color`, `--kz-breadcrumb-divider-color` |
| `search` | `.kz-search` | `--kz-search-bg`, `--kz-search-border-color`, `--kz-search-focus-border-color`, `--kz-search-placeholder-color` |
| `count` | `.kz-count` | `--kz-count-color`, `--kz-count-strong-color`, `--kz-count-font-size` |
| `folder` | `.kz-folder` | `--kz-folder-bg`, `--kz-folder-border-color`, `--kz-folder-hover-bg`, `--kz-folder-icon-color` |
| `cell` | `.kz-cell` | `--kz-cell-bg`, `--kz-cell-border-color`, `--kz-cell-border-width`, `--kz-cell-radius`, `--kz-cell-shadow`, `--kz-cell-hover-border-color`, `--kz-cell-selected-border-color`, `--kz-cell-focus-ring-color`, `--kz-cell-focus-ring-width` |
| `pager` | `.kz-pager` | `--kz-pager-bg`, `--kz-pager-color`, `--kz-pager-border-color`, `--kz-pager-active-bg`, `--kz-pager-active-color`, `--kz-pager-disabled-color` |
| `overlay` | `.kz-viewer` | `--kz-overlay-bg`, `--kz-viewer-blur` |
| `viewer-bar` | `.kz-viewer__bar` | `--kz-viewer-bar-bg`, `--kz-viewer-bar-border-color`, `--kz-viewer-bar-color` |
| `viewer-tool` | `.kz-viewer__tool` | `--kz-viewer-tool-bg`, `--kz-viewer-tool-color`, `--kz-viewer-tool-border-color`, `--kz-viewer-tool-hover-bg`, `--kz-viewer-tool-pressed-bg`, `--kz-viewer-tool-pressed-color`, `--kz-viewer-tool-radius` |
| `stage` | `.kz-viewer__stage` | `--kz-stage-bg`, `--kz-stage-image-radius`, `--kz-stage-image-shadow`, `--kz-stage-image-border-color` |
| `nav` | `.kz-viewer__nav` | `--kz-nav-bg`, `--kz-nav-color`, `--kz-nav-border-color`, `--kz-nav-hover-bg` |
| `progress` | `.kz-viewer__progress` | `--kz-progress-bg`, `--kz-progress-fill` |
| `panel` | `.kz-panel` | `--kz-panel-bg`, `--kz-panel-color`, `--kz-panel-border-color`, `--kz-panel-width`, `--kz-panel-padding` |
| `panel-row` | `.kz-panel__row` | `--kz-panel-label-color`, `--kz-panel-value-color`, `--kz-panel-row-border-color`, `--kz-panel-heading-color` |
| `badge` | `.kz-badge` | `--kz-badge-bg`, `--kz-badge-color`, `--kz-badge-border-color` (slideshow and zoom badges) |
| `state` | `.kz-state` | `--kz-state-color`, `--kz-state-error-bg`, `--kz-state-error-border-color`, `--kz-state-error-color`, `--kz-skeleton-bg` |
| `kbd` | `.kz-kbd` | `--kz-kbd-bg`, `--kz-kbd-color`, `--kz-kbd-border-color` |

Examples:

```css
/* One part */
kanoza-image-library { --kz-cell-border-color: #0f766e; --kz-cell-border-width: 2px; --kz-cell-radius: 12px; }
/* Viewer only */
kanoza-image-library { --kz-overlay-bg: #000; --kz-panel-bg: #fff; --kz-panel-color: #212529; --kz-viewer-tool-pressed-bg: #0f766e; }
```
```scss
@use "@kanoza/image-library/scss" with (
  $kz-cell-border-color: #0f766e,
  $kz-panel-bg: #fff,
  $kz-viewer-tool-radius: 999px
);
```

**Beyond tokens.** The classes in the table are public, low-specificity and `!important`-free, so any property tokens do not cover is a plain CSS rule away (`.kz-cell { filter: grayscale(.2) }`). A `theme-map` Sass map and the `kz-theme()` mixin generate a whole named theme (light, dark, brand) in one call, and `themes` can be applied per instance with `data-kz-theme="brand"`. Parts can also be replaced entirely through the template slots. Icons, text labels and counters' wording (`labels` property for localisation) are customisable too.

**Guarantee and test.** Each token is listed in a generated reference (`docs/THEMING.md`, built from the SCSS maps so it cannot drift), and a CI test fails if a colour, border or background in the compiled CSS is hard-coded instead of reading a token. Contrast-sensitive pairs (accent on accent-contrast, panel text on panel bg) keep their automatic `color-contrast()` defaults, and the docs warn that overriding one side can break WCAG contrast.

### Structure and styling hooks

- Stable BEM-style class names (`.kz-grid`, `.kz-cell`, `.kz-cell__img`, `.kz-pager`, `.kz-viewer`, `.kz-viewer__stage`, `.kz-viewer__toolbar`) are **public API**; changing them is a breaking change.
- Bootstrap utility classes are used where possible, so users can restyle with Bootstrap utilities or their own CSS.
- Optional render slots/templates for cells, empty state, toolbar and viewer info (`<template slot="cell">` in plain JS, `cellTemplate` in React/Vue/Angular), so layout rebranding does not require forking.
- Icons use Bootstrap Icons (peer dependency) by class name; users may swap the icon set through `--kz-icon-*` content tokens or the `icons` property.

### Peer dependencies

`bootstrap ^5.3` and `bootstrap-icons` are peer dependencies, as in `kanoza-file-explorer`; the host controls their versions. `sass` is needed only by users who choose the Sass route.

## Security

- No secrets in the component; only public or time-limited URLs (SAS, presigned).
- URL schemes allowlisted: `http`, `https`, `blob`, `data:image/*`.
- SVG only via `<img>`, never inlined; scripts do not run.
- XML responses parsed with `DOMParser` (no entity expansion issues) and values treated as text; titles rendered with text bindings, never `innerHTML`.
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
| Unit | Counter text (exact / unknown total / filtered), metadata field mapping and formatting, EXIF parsing, providers (static, S3 XML, Azure XML, HTTP), paging, filter, URL allowlist, viewer maths | Vitest, fakes for `fetch` and clock (injected) |
| Provider contract | One shared suite run against every provider using fixtures | Vitest |
| Component | Rendering, events, keyboard map, focus trap and restore, slideshow (fake timers: tick, pause on interaction, loop, page crossing), SSR-safe import | Vitest + happy-dom |
| E2E | Grid → viewer → paging, per source, against a static fixture server + mock S3/Azure XML endpoints; axe | Playwright |
| Budget | Gzip size per entry point | `check-size` script in CI |

SOLID in practice: `fetch`, `Clock` and object-URL creation are injected into providers; the controller depends on `ImageProvider` only; the element renders and delegates, with no source-specific `if` chains (providers register by name).

## Risks and open questions

| Item | Note |
| --- | --- |
| Originals in the grid | v1 ships without thumbnails (decision). Mitigated by lazy loading, page size 24, optional `thumb`/`thumb-template`; revisit in v1.1. |
| Three backends to maintain | Contract tests are shared: one language-neutral fixture set (`backend/contract-fixtures`) that all three suites and the component's HTTP tests replay, so drift is caught in CI. |
| CORS / public listing | S3 and Azure listing needs public list access or a pre-signed list URL; many teams will not allow public listing, so they will use `HttpImageProvider`. |
| HEIC/TIFF/RAW | Not displayable in most browsers; shows a fallback and download. |
| Package scope | `@kanoza/image-library` (confirmed); fix "kinora" in the README. |
