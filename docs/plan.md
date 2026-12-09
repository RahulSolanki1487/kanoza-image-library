# Kanoza Image Library — Delivery Plan

Companion to [architecture.md](architecture.md). Each phase ends in something demonstrable and merges through its own `feature/*` branch and PR (tests + CI green before merge).

## Phase 0 — Foundations (≈ 2–3 days)
- npm workspaces monorepo: `packages/*`, `server/*`, `apps/*`, `e2e`; TypeScript ~5.9, Vitest, ESLint, `.editorconfig`.
- CI (typecheck, test, build, size) and changesets, copied from the video player.
- `docker-compose.yml`: **Azurite** + **MinIO** (or SeaweedFS); seed script that uploads ~60 sample images across folders, including a HEIC, an SVG and a 20 MB JPEG.
- ADRs 0001–0004: web-component core, thumbnail strategy, storage adapter interface, access/signing.
- **Exit:** `npm test` runs and passes on an empty skeleton; `docker compose up` + seed works.

## Phase 1 — Backend listing (≈ 1 week)
- `StorageAdapter`, `UrlSigner`, `ThumbnailResolver`, `ImageFilter`, `Clock`, `Config` interfaces; `ImageListingService`.
- `S3StorageAdapter`, `AzureStorageAdapter` and `FileSystemStorageAdapter` (list, folders, cursor) + adapter registry keyed by `STORAGE_PROVIDER`.
- Filesystem: `FS_ROOT` containment (real-path, symlink policy), `GET /api/files/*` with Range/ETag, HMAC-signed links.
- `GET /api/images`, `/api/images/item`, `/healthz`; path validation, `ROOT_PREFIX`, CORS.
- Signed mode: S3 presigned + Azure user-delegation SAS.
- Shared **adapter contract test-suite** run against InMemory, temp-dir filesystem, MinIO, Azurite.
- **Exit:** `curl /api/images?folder=trips/` returns identical JSON shape against both clouds locally.

## Phase 2 — Core component, grid only (≈ 1 week)
- `ImageProvider`, `HttpImageProvider`, `StaticImageProvider` (URL strings and objects), `LocalFilesProvider` (file input, folder input, drag-drop, File System Access API), paging controller (Prev/Next, numbered when `totalCount`).
- `<kanoza-image-library>` Lit element (light DOM, Bootstrap): toolbar, breadcrumbs, grid, pager, empty/loading/error states.
- Lazy loading, `srcset`, placeholders, density control, theme tokens, `theme` attribute.
- React demo app first (fastest feedback).
- **Exit:** browse nested folders on both clouds in the demo, 24 per page, no layout shift.

## Phase 3 — Viewer (≈ 1 week)
- Lightbox dialog: open/close, next/previous across pages, zoom/pan/rotate, pinch and swipe, keyboard, preload neighbours, download, info panel (size, dimensions, date).
- Focus trap, `aria-*`, reduced motion; viewer maths unit-tested.
- **Exit:** full click-to-view flow works with keyboard only and on a touch device; axe has zero violations.

## Phase 4 — Thumbnails and formats (≈ 1 week)
- `server/thumbs`: pure `generateRenditions(buffer)` (sharp: orient, resize 320/640/1280/2048, WebP, BlurHash, dimensions) + S3 Lambda handler + Azure Function handler (thin wrappers).
- `PrefixThumbnailResolver` and `CdnQueryThumbnailResolver`; fallback to original with a queued job.
- HEIC/TIFF conversion; SVG-as-`<img>` only; "Preview unavailable" state.
- Filesystem: lazy thumbnail generation with disk cache (`.thumbs`); browser files: canvas downscale thumbnails.
- **Exit:** a 20 MB upload shows a thumbnail within seconds and the grid transfers < 150 KB per image.

## Phase 5 — Wrappers, index, hardening (≈ 1–1.5 weeks)
- Angular (standalone), React, Vue wrappers + demos; SSR-safety check.
- Optional folder index (SQLite `node:sqlite`) with rebuild + events (S3/MinIO, Event Grid, simple shape) → numbered pages and exact totals.
- Extract shared `@kanoza/storage` and `@kanoza/theme` with the video player if both are stable.
- Playwright e2e on Azurite + MinIO; size budget; docs (`docs/setup/storage.md`, README, CORS/IAM checklists).
- **Exit:** v0.1.0 release candidate via changesets.

> Sources delivered by phase: URL array and browser files in Phase 2 (no backend needed, so the demo works on day one); filesystem in Phase 1 and 4; Azure and S3 in Phase 1.

## Phase 6 — Later (not committed)
GCS adapter · justified/masonry layout · multi-select + download-zip · slideshow · upload component · EXIF/geo panel · tags/search index · video items opening `<kanoza-player>`.

## Order of work inside a phase
1. Write the interface and its fake. 2. Write the unit tests. 3. Implement. 4. Wire into HTTP/UI. 5. Check the diff against SOLID before the PR (handlers hold no rules; no `switch` on provider or format; infrastructure injected).

## Estimate
About **6–7 weeks** for one developer to v0.1.0; Phases 1–3 (≈ 3 weeks) already give a working browse-and-view product on both clouds.

## Decisions needed from you
1. **Thumbnails:** pre-generated renditions with a worker (recommended) or a resizing CDN?
2. **Deployment target:** Azure only, AWS only, or both? (Decides which worker handlers ship first.)
3. **Package scope/name:** `@kanoza/image-library` OK? (README says "kinora".)
4. **Backend language:** Node/TypeScript like the video API (recommended, shares code), or .NET?
5. Filesystem mode: is it for local dev only, or a production source (decides whether to ship signed `/api/files` links and the file watcher in v1)?
6. Browser files: is a flat list enough on non-Chromium browsers, or must sub-folders work everywhere?
7. Is the folder index needed in v1, or can numbered paging wait?
