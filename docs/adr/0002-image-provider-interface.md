# 0002 - One `ImageProvider` interface for every source

Status: Accepted - 2026-12-09

## Context
Images come from a URL array, S3, Azure Blob, or any HTTP backend (local disk is always served by a backend). The grid and viewer must not care which.

## Decision
A small interface `ImageProvider { list(query): Promise<ImagePage>; refresh?(id): Promise<ImageItem> }`. Each source is a class registered by name; adding a source adds a class and a registration, with no `switch` on source type. Providers receive `fetch` and the clock through the constructor. Local files are never read in the browser.

## Alternatives considered
- Source-specific code paths inside the element: breaks open/closed and makes testing need the network.

## Consequences
All providers share one contract test suite. A custom provider is a plain object.
