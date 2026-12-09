# Kanoza Image Library

A lightweight image gallery and viewer web component for **Angular, React and Vue**, built with Bootstrap 5.3 and fully themeable. It shows images from an array of URLs, AWS S3, Azure Blob Storage or any HTTP backend, with zoom, rotate, slideshow, keyboard accessibility, image counts and an optional metadata panel. Reference backends in Python, C# and Java are planned.

Status: design complete, **Phase 0 (foundations) in place**. No component yet.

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
```

License: Apache-2.0.
