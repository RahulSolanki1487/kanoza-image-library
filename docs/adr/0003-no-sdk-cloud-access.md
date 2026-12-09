# 0003 - Azure and S3 through REST list calls, no cloud SDKs

Status: Accepted - 2026-12-09

## Context
The component must stay lightweight (core <= 15 KB gzip excluding Lit, each cloud provider <= 2 KB gzip) and must never hold long-lived secrets.

## Decision
`S3Provider` calls `ListObjectsV2` and `AzureBlobProvider` calls List Blobs with `fetch`, parsing the XML with `DOMParser`. Direct mode accepts only public access or time-limited URLs (presigned URL, SAS token). Anything private goes through a backend using `HttpImageProvider`. Provider chunks are lazy-loaded.

## Alternatives considered
- AWS and Azure SDKs: 100 KB+ and encourage putting credentials in the browser.

## Consequences
Buckets need CORS and either public listing or a pre-signed list URL. The docs carry the setup checklists.
