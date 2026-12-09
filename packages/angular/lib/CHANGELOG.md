# @kanoza/image-library-angular

## 1.0.0

### Major Changes

- d15926e: First stable release. A themeable Bootstrap 5.3 image grid and viewer web component with URL-array, S3, Azure Blob and HTTP sources, wrappers for React, Vue and Angular, and reference backends in Python, C# and Java (in the repository, not published).

### Minor Changes

- b1552b4: Add a second viewer layout, `viewer-layout="carousel"` (`viewerLayout` in the wrappers): one big image, a scrolling thumbnail strip with step buttons under it, details panel on the right, and a stacked phone version. New `--kz-strip-*` tokens and labels `imageStrip`, `stripPrevious`, `stripNext`.
- 43bf482: Add `layout="carousel"` (`layout` in the wrappers): the page itself becomes the carousel, with the big image, thumbnail strip and details panel inline instead of a popup viewer. Search, folders and paging keep working and restart on the first image. `layout="grid"` stays the default.

### Patch Changes

- Updated dependencies [b1552b4]
- Updated dependencies [43bf482]
- Updated dependencies [11e737c]
- Updated dependencies [108fcc2]
- Updated dependencies [3a34740]
- Updated dependencies [e242249]
- Updated dependencies [424d45e]
- Updated dependencies [d15926e]
- Updated dependencies [2b45bb0]
  - @kanoza/image-library@1.0.0
