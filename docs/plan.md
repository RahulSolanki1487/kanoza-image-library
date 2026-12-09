# Kanoza Image Library — Frontend Delivery Plan

Companion to [architecture.md](architecture.md). Scope: the web component, its providers and the framework wrappers only. Each phase ends in something demonstrable and merges through its own `feature/*` branch and PR (tests, typecheck and size check green before merge).

## Phase 0 — Foundations (2 days)
- npm workspaces: `packages/image-library`, `packages/react`, `packages/vue`, `packages/angular`, `apps/*`, `e2e`.
- TypeScript ~5.9, Vitest + happy-dom, ESLint, `.editorconfig`, changesets.
- CI: typecheck, test, build, `check-size`.
- ADRs: web-component core, provider interface, no-SDK cloud access, thumbnail policy.
- **Exit:** empty skeleton builds and tests green in CI.

## Phase 1 — Core + URL array (1 week)
- Types, `ImageProvider` contract, `ImageLibraryError`, `StaticImageProvider` (strings and objects, URL allowlist, filter, in-memory paging and search).
- `<kanoza-image-library>` element: grid, pager (Prev/Next and numbered), states (loading, empty, error), density, theme tokens, `theme` attribute.
- Lazy loading, `srcset`, placeholder, no layout shift.
- React demo with an `items` array.
- **Exit:** a page of URLs renders as a responsive, themable, paged grid; core under 10 KB gzip so far.

## Phase 2 — Viewer (1 week)
- Lightbox: open/close, next/previous across pages, zoom/pan/rotate, pinch and swipe, keyboard, neighbour preload, download, info panel.
- Focus trap, ARIA, reduced motion; viewer maths unit-tested; lazy-loaded chunk.
- **Exit:** click-to-view works keyboard-only and on touch; axe has no violations.

## Phase 3 — Cloud providers (1 week)
- `S3Provider`: `ListObjectsV2` XML, prefixes → folders, continuation token, `url-resolver` hook for presigned URLs.
- `AzureBlobProvider`: List Blobs XML, `BlobPrefix` → folders, `NextMarker`, SAS appended to image URLs.
- Shared `ImageFilter` and "fill the page" loop; `thumb-template`; folder navigation and breadcrumbs; typed `CORS` and `EXPIRED` errors; refresh of expiring URLs.
- Tests against recorded XML fixtures plus a mock endpoint server (no cloud account needed); optionally verify against MinIO and Azurite locally.
- **Exit:** the same demo browses a public S3 bucket and an Azure container with a SAS; each provider chunk ≤ 2 KB gzip.

## Phase 4 — HTTP provider + local files (1 week)
- `HttpImageProvider` with the documented JSON contract, `with-credentials`, `requestHeaders`, item refresh. Publish the contract as `docs/contract.md` with an example payload (includes the filesystem-backed server case).
- `LocalFilesProvider`: file input, folder input, drag-and-drop (`accept-drop`), `showDirectoryPicker` with sub-folders on Chromium, flat list elsewhere; canvas thumbnails; object URL lifecycle; "Preview unavailable" state.
- **Exit:** drop a folder of photos and browse them; point at a sample JSON endpoint and browse it.

## Phase 5 — Wrappers, polish, release (1 week)
- React (`@lit/react`), Angular (standalone), Vue wrappers with typed props and events; SSR-safe import check; demos for each.
- Playwright e2e per source; accessibility pass; visual snapshots; size budgets enforced.
- Docs: README, per-source setup (S3/Azure CORS and SAS checklists), theming, API reference.
- **Exit:** v0.1.0 release candidate through changesets.

## Later (not committed)
Justified/masonry layout · multi-select and zip download · slideshow · EXIF panel · GCS provider · IndexedDB-remembered local folders · video items opening `<kanoza-player>`.

## Working rules per phase
1. Interface and fake first. 2. Unit tests. 3. Implement. 4. Wire into the element. 5. Check the diff against SOLID (no `switch` on source or format; `fetch`, clock and object-URL creation injected) before the PR.

## Estimate
About **5–6 weeks** for one developer to v0.1.0. Phases 1–2 (about 2 weeks) already give a working URL-array gallery with viewer.

## Decisions needed from you
1. **Private data:** is "public or time-limited URLs only" acceptable for direct S3/Azure, with `HttpImageProvider` for everything private?
2. **Thumbnails:** are thumbnails available in your storage (`thumb-template`), or must the grid use originals?
3. **Package scope/name:** `@kanoza/image-library` OK? (README says "kinora".)
4. **Browser files:** is a flat list enough outside Chromium?
5. **Frameworks:** do you need all three wrappers in v0.1.0, or React and Angular first?
