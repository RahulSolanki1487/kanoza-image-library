# Kanoza Image Library

A lightweight image gallery and viewer web component for **Angular, React and Vue**, built on Bootstrap 5.3 and fully themeable. It shows images from an array of URLs, AWS S3, Azure Blob Storage or any HTTP backend, with zoom, rotate, slideshow, keyboard access, image counts and an optional details panel. Reference backends in **Python, C# and Java** are included.

![The image grid with folders, search and paging](docs/screenshots/grid-light.png)

| Dark | Brand (Sass-compiled) | Phone |
| --- | --- | --- |
| ![Dark theme](docs/screenshots/grid-dark.png) | ![Harbour brand theme](docs/screenshots/grid-brand.png) | ![Phone layout](docs/screenshots/mobile.png) |

| Viewer | Viewer with details |
| --- | --- |
| ![The viewer](docs/screenshots/viewer.png) | ![The viewer with the details panel open](docs/screenshots/viewer-details.png) |

**Carousel layout**: one big image, a scrolling thumbnail strip, all controls in a top strip and details on the right. Two ways to use it:

- `layout="carousel"` turns the page itself into the carousel, with no popup. Search, folders and paging keep working.
- `viewer-layout="carousel"` keeps the grid and opens the carousel in the popup viewer.

![The carousel on the page (layout="carousel")](docs/screenshots/carousel-page.png)

![The carousel viewer popup (viewer-layout="carousel")](docs/screenshots/viewer-carousel.png)

| Phone viewer | Phone carousel viewer | Phone carousel on the page |
| --- | --- | --- |
| ![Viewer on a phone](docs/screenshots/mobile-viewer.png) | ![Carousel viewer on a phone](docs/screenshots/mobile-carousel.png) | ![Carousel on the page, on a phone](docs/screenshots/mobile-carousel-page.png) |

_Photos in the screenshots and sample apps are from Wikimedia Commons, CC0 or public domain; credits in [apps/demo-shared/public/images/CREDITS.md](apps/demo-shared/public/images/CREDITS.md)._

## Quick start

```bash
npm i @kanoza/image-library bootstrap
```

```ts
import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
import '@kanoza/image-library/define'; // registers <kanoza-image-library>
```

```html
<kanoza-image-library source="http" endpoint="http://localhost:8081/api/images"></kanoza-image-library>
```

Using a framework? Install the wrapper (`@kanoza/image-library-react`, `-vue` or `-angular`); typed props and events are the same in all of them. **[Getting started](docs/GETTING-STARTED.md)** walks through both routes: run a sample backend, or bring your own API.

## What's in the box

| Package or folder | What it is |
| --- | --- |
| [`@kanoza/image-library`](packages/core) | The web component (Lit, light DOM), sources, SCSS and CSS |
| [`@kanoza/image-library-react`](packages/react) | React wrapper |
| [`@kanoza/image-library-vue`](packages/vue) | Vue 3 wrapper |
| [`@kanoza/image-library-angular`](packages/angular/lib) | Angular standalone component |
| [`backend/`](backend/README.md) | Reference backends: Python (8081), C# (8082), Java (8083). Run from source; not published |
| [`apps/`](apps) | One sample app per framework, with a backend picker and theme switcher |

Grid code is about 8 KB gzipped; the viewer and each cloud source load on demand (budgets are enforced in CI).

## Documentation

- [Getting started](docs/GETTING-STARTED.md): install, use in each framework, run a backend, CORS / SAS / presign checklists
- [Theming](docs/THEMING.md): tokens per part, three rebrand routes, dark mode, example brands
- [API reference](docs/API.md): props, events, methods, error codes, custom sources
- [HTTP contract](docs/contract.md): what your server returns
- [Backends](backend/README.md): the three reference servers
- [Publishing](docs/PUBLISHING.md): releases with changesets
- Design: [architecture](docs/architecture.md), [plan](docs/plan.md), [mockups](docs/design/README.md), [decisions](docs/adr/README.md)

## Develop

Requires Node 22+.

```bash
npm install
npm run build          # core, React, Vue and Angular packages
npm run typecheck
npm run lint
npm test
npm run size           # bundle budgets
npm run check:ssr      # every package imports in plain Node
npm run build:demos    # the three sample apps
npm run dev            # React sample on http://localhost:5173
npm run mock-cloud     # fake S3, Azure and HTTP backend on :9100, no accounts needed
```

End-to-end tests (Playwright) run each source against each sample app, and each reference backend, plus accessibility checks:

```bash
npx playwright install chromium     # once (or set PW_CHANNEL=msedge to use installed Edge)
npm run test:e2e                    # backends that are not running are skipped
npm run screenshots                 # regenerates docs/screenshots
```

License: Apache-2.0.
