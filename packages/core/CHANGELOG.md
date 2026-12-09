# @kanoza/image-library

## 1.0.0

### Major Changes

- d15926e: First stable release. A themeable Bootstrap 5.3 image grid and viewer web component with URL-array, S3, Azure Blob and HTTP sources, wrappers for React, Vue and Angular, and reference backends in Python, C# and Java (in the repository, not published).

### Minor Changes

- b1552b4: Add a second viewer layout, `viewer-layout="carousel"` (`viewerLayout` in the wrappers): one big image, a scrolling thumbnail strip with step buttons under it, details panel on the right, and a stacked phone version. New `--kz-strip-*` tokens and labels `imageStrip`, `stripPrevious`, `stripNext`.
- 43bf482: Add `layout="carousel"` (`layout` in the wrappers): the page itself becomes the carousel, with the big image, thumbnail strip and details panel inline instead of a popup viewer. Search, folders and paging keep working and restart on the first image. `layout="grid"` stays the default.
- 3a34740: Add the image viewer: zoom, rotate, slideshow, keyboard shortcuts, counts, and an optional details panel.
- e242249: Add S3 and Azure Blob sources (`source="s3"` / `source="azure"`), folder prefixes, image-type filtering, `thumb-template`, and automatic refresh of expiring signed URLs.
- 424d45e: Add `source="http"` (HttpImageProvider) with a documented JSON contract, `with-credentials`, `requestHeaders` and item refresh; the viewer explains and offers a download for formats browsers cannot show (HEIC, TIFF, RAW).

### Patch Changes

- 11e737c: Phone grid matches the design: search with one density button, scrolling folder chips, three columns, and a Previous / Page x of y / Next pager. New labels `changeDensity` and `pageStatus`.
- 108fcc2: Phone viewer now matches the design: title and close on top, tool row under the image, details as a bottom sheet with a handle, opaque background.
- 2b45bb0: Fix the viewer disappearing when navigating past the first or last image of a page (the dialog was re-created and never reopened).
