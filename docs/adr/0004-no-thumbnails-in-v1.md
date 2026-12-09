# 0004 - No thumbnail generation in v1

Status: Accepted - 2026-12-09

## Context
Thumbnails need a resizing service (worker or CDN) or image libraries in every sample backend.

## Decision
v1 generates no thumbnails. The grid shows an item's optional `thumb` or `srcset` when the app supplies it (or `thumb-template`), otherwise `src` scaled by CSS. Lazy loading and a default page size of 24 bound the cost. The `thumb` field stays in the contract so thumbnails can be added later without a breaking change.

## Alternatives considered
- Backend-generated thumbnails (Pillow, ImageSharp, Thumbnailator) and a worker per cloud: more code in three languages.

## Consequences
Large folders of big originals are slow on mobile data. Revisit in v1.1.
