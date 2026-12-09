# Kanoza Image Library — Frontend Delivery Plan

Companion to [architecture.md](architecture.md). Scope: the web component, its providers, the framework wrappers and demos, plus read-only sample backends in Python, C# and Java used as reference (not published). Each phase ends in something demonstrable and merges through its own `feature/*` branch and PR (tests, typecheck and size check green before merge).

## Phase 0 — Foundations (2 days)
- Layout like `kanoza-file-explorer`: npm workspaces `packages/core|react|vue|angular`, `backend/{python,dotnet,java}`, `backend/sample-images`, `docs/`, `e2e/`.
- TypeScript ~5.9, Vitest + happy-dom, ESLint, `.editorconfig`, changesets.
- CI: frontend job (typecheck, test, build, `check-size`) plus one job per backend (`pytest`, `dotnet test`, `mvn test`).
- ADRs: web-component core, provider interface, no-SDK cloud access, thumbnail policy (none in v1).
- **Exit:** empty skeleton builds and tests green in CI.

## Phase 1 — Core + URL array (1 week)
- Types, `ImageProvider` contract, `ImageLibraryError`, `StaticImageProvider` (strings and objects, URL allowlist, filter, in-memory paging and search).
- `<kanoza-image-library>` element built with **Bootstrap 5.3 markup and utilities** in light DOM: grid, pager (Prev/Next and numbered), states (loading, empty, error), density, `theme` attribute.
- **SCSS theme package** (`packages/core/scss`): `_variables.scss` (`!default`, derived from Bootstrap variables), `_maps.scss`, `_mixins.scss`, `_image-library.scss`, `_index.scss` entry; `--kz-*` CSS custom properties with `--bs-*` fallbacks; compiled `dist/image-library.css`; `kz-` BEM class names documented as public API.
- **Full customisation:** every part (root, toolbar, breadcrumb, search, count, folder, cell, pager, overlay, viewer bar, tools, stage, nav, progress, panel, badge, states, kbd) has `--kz-<part>-*` tokens for bg, color, border (colour, width, style), radius, padding, shadow and hover/active/focus/disabled/selected variants, each falling back to the global tokens; matching `$kz-*` Sass variables and maps; `kz-theme()` mixin and `data-kz-theme` for named themes; `labels` property for text.
- Build step compiles SCSS (Dart Sass) in CI; a **theming test** compiles the partials with overridden variables and with a rebranded Bootstrap (`$primary`) and asserts the output; a Playwright check confirms runtime `--kz-*` overrides and `data-bs-theme="dark"`.
- Lazy loading, `srcset`, placeholder, no layout shift.
- React demo with an `items` array.
- **Exit:** a page of URLs renders as a responsive, themable, paged grid; core under 10 KB gzip so far.

## Phase 2 — Viewer (2 weeks)
- Lightbox: open/close, next/previous across pages, neighbour preload, download.
- **Counts and position:** "Image 3 of 24" in the viewer; "Showing 1–24 of 137 images" in the grid header; "24+" wording when the total is unknown; updates with search and paging; announced to screen readers.
- **Metadata preview panel (right side, optional):** `show-metadata` / `hide-metadata` / `metadata-fields`, toggle button and `I` key, bottom sheet on narrow screens, `<dl>` with copy buttons, `metadataTemplate` slot; dimensions read from the loaded image; optional lazy EXIF reader (`/exif`) for JPEG/TIFF; provider `metadata` map for Azure/S3 extras and backend fields.
- **Zoom in/out** (buttons, keys, wheel, pinch, double-tap), fit/actual size, pan with clamping; **rotate left/right**; pure, unit-tested transform model.
- **Slideshow (auto-play next image):** play/pause, interval, loop, progress ring, pauses on interaction/hidden tab/loading, crosses page boundaries; timer injected, tested with fake timers.
- **Keyboard and accessibility:** full shortcut table with remappable `keymap`, `?` help overlay, roving-tabindex grid, focus trap and restore, `inert` background, `aria-live` announcements, reduced motion, forced-colors, touch targets ≥ 44 px, no pointer-only actions.
- Viewer styled with the same SCSS tokens (`--kz-overlay-bg`, controls) and Bootstrap buttons/icons; lazy-loaded chunk.
- **Exit:** every viewer action works keyboard-only; counts are correct for known and unknown totals; the metadata panel shows, hides and updates per image; slideshow plays and pauses correctly; axe has no violations on grid and open viewer; manual screen-reader pass done.

## Phase 3 — Cloud providers (1 week)
- `S3Provider`: `ListObjectsV2` XML, prefixes → folders, continuation token, `url-resolver` hook for presigned URLs.
- `AzureBlobProvider`: List Blobs XML, `BlobPrefix` → folders, `NextMarker`, SAS appended to image URLs.
- Shared `ImageFilter` and "fill the page" loop; `thumb-template`; folder navigation and breadcrumbs; typed `CORS` and `EXPIRED` errors; refresh of expiring URLs.
- Tests against recorded XML fixtures plus a mock endpoint server (no cloud account needed); optionally verify against MinIO and Azurite locally.
- **Exit:** the same demo browses a public S3 bucket and an Azure container with a SAS; each provider chunk ≤ 2.5 KB gzip including shared helpers (measured: about 2.1 KB). Verified against the in-repo mock cloud (`tools/mock-cloud`), not real AWS/Azure or MinIO/Azurite yet.

## Phase 4 — HTTP provider (1 week)
- `HttpImageProvider` with the documented JSON contract, `with-credentials`, `requestHeaders`, item refresh. Publish the contract as `docs/contract.md` with an example payload (includes the filesystem-backed server case).
- Local-disk images arrive as a collection from the backend (`/api/images`, original bytes from `/api/images/file`); the component has no browser file picker or drag-and-drop. "Preview unavailable" state for formats browsers cannot show (HEIC, TIFF).
- **Exit:** point at a sample JSON endpoint (a mocked local-disk listing) and browse its folders and images. Done against `tools/mock-cloud`, which itself must pass the shared fixtures in `backend/contract-fixtures`.

## Phase 5 — Reference backends (2 weeks)
Build in this order so the contract settles once.
1. **Contract first (2 days):** `docs/contract.md`, JSON schema, language-neutral fixtures in `backend/contract-fixtures`, `backend/sample-images` (nested folders, a large JPEG, an SVG, a HEIC).
2. **Python / FastAPI (4 days):** storage interface, `local`, `azure`, `s3` providers, path normaliser, image filter, routes, `pytest` incl. fixture replay.
3. **C# / ASP.NET Core (3 days):** same structure; `dotnet test` (xUnit) replays the fixtures.
4. **Java / Spring Boot (3 days):** same structure; `mvn test` replays the fixtures.
5. **Run instructions (1 day):** run-from-source steps only (no Docker images). A seed script uploads `sample-images` to Azure (or Azurite) and S3 (or MinIO) for anyone who already runs those emulators.
- Rule for each: storage interface has no write methods; handlers hold no rules; config and clock injected; path traversal and symlink-escape tests.
- **Exit:** the same demo app browses local disk, Azure and S3 through each of the three backends, switching backend with `?api=`; all three pass the shared fixtures. All three are required for v1. Status: all three backends built and passing the fixtures, with identical JSON; local disk verified end to end in the demo, cloud providers verified at unit level (S3 and the C#/Java Azure adapters not yet against real or emulated services).

## Phase 6 — Wrappers, demos, docs, release (1.5 weeks)
- React (`@lit/react`), Angular (standalone library in `packages/angular/lib`), Vue wrappers with typed props and events; SSR-safe import check; each wrapper has a runnable **sample app** with a backend picker (Python 8081, C# 8082, Java 8083, or custom URL) plus `?api=` and `?mode=dark`, and built-in sample data when no API is given.
- Sample apps include a **theme switcher** (default, a Sass-compiled custom brand, dark) to demonstrate rebranding; Playwright e2e per source and per backend; accessibility pass; screenshots script (`tools/capture-screenshots.mjs`) for the README; size budgets enforced.
- Docs: `docs/THEMING.md` (generated token reference per part, the three rebrand routes, token table, Sass `@use … with` and classic Bootstrap import order, example brand themes, dark mode), README with screenshots, `docs/GETTING-STARTED.md` (Route A: run a sample backend; Route B: bring your own API), `backend/README.md` (run, test, storage table, safety), CORS/SAS/presign checklists, theming, API reference, `docs/PUBLISHING.md`.
- **Exit:** **v1.0.0** release through changesets. Backends are in the repo but not published; no Docker images.

## Later (not committed)
Justified/masonry layout · multi-select and zip download · EXIF panel · GCS provider · video items opening `<kanoza-player>`.

## Working rules per phase
1. Interface and fake first. 2. Unit tests. 3. Implement. 4. Wire into the element. 5. Check the diff against SOLID (no `switch` on source or format; `fetch`, clock and object-URL creation injected) before the PR.

## Estimate
About **9–10 weeks** for one developer to v1 (component and wrappers ≈ 6.5 weeks, reference backends ≈ 2 weeks, docs and release ≈ 1 week). Phases 1–2 (about 3 weeks) already give a working URL-array gallery with viewer. Backends can run in parallel with Phases 2–4 if a second person is available.

## Scope decided earlier
- Release is **v1**; **all three backends (Python, C#, Java) are required** for it.
- **No Docker images**; samples run from source.
- The sample app runs the component against any of the three backends.

## Decisions (all resolved)
- **Private data:** both modes. Direct S3/Azure accepts only public or time-limited URLs (SAS, presigned); anything private goes through a backend with `HttpImageProvider`.
- **Thumbnails:** none in v1. The grid shows originals (or an optional `thumb`/`thumb-template` the app supplies). Revisit in v1.1.
- **Viewer features (v1):** zoom in/out, rotate left/right, slideshow with auto-play of the next image, and full keyboard accessibility (WCAG 2.2 AA target).
- **Counts and metadata:** the viewer shows "Image N of M" and the grid shows the range and total; an optional right-hand metadata panel (`show-metadata`) shows file, image, capture and provider fields.
- **Design system:** Bootstrap 5.3 with the SCSS theming standard (`!default` variables, maps, mixins, `--kz-*` CSS variables, `kz-` class prefix); users rebrand by Sass override, CSS variables or Bootstrap colour modes.
- **Package name:** `@kanoza/image-library`; fix "kinora" in the README.
- **Local files:** always served through a backend API and delivered to the frontend as a collection. No browser file picker, drag-and-drop or directory handle in v1.
- **Wrappers:** React, Angular and Vue all ship in v1 (assumed from "all three backends in v1"; tell me if you want fewer).
