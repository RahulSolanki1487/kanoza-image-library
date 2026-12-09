# Kanoza Image Library

A lightweight image gallery and viewer web component for **Angular, React and Vue**, built with Bootstrap 5.3 and fully themeable. It shows images from an array of URLs, AWS S3, Azure Blob Storage or any HTTP backend, with zoom, rotate, slideshow, keyboard accessibility, image counts and an optional metadata panel. Reference backends in Python, C# and Java are planned.

Status: **Phase 1 in place**: the grid component with an array-of-URLs source, paging, search, density, themes and per-part tokens. The viewer (Phase 2), S3 and Azure sources (Phase 3), HTTP provider (Phase 4), reference backends (Phase 5) and framework wrappers (Phase 6) follow; see [docs/plan.md](docs/plan.md).

- Design: [docs/architecture.md](docs/architecture.md)
- Plan: [docs/plan.md](docs/plan.md)
- Screen mockups: [docs/design/](docs/design/README.md)
- Decisions: [docs/adr/](docs/adr/README.md)

## Develop

Requires Node 22+.

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run size
npm run dev   # builds the package and starts the React demo (apps/demo-react)
```

The demo accepts `?theme=dark` and `?brand=1`. Package usage: [packages/core/README.md](packages/core/README.md).

License: Apache-2.0.
