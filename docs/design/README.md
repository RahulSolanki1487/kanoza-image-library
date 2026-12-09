# Screen design mockups

Approved visual direction for `<kanoza-image-library>`. Bootstrap 5.3 look, default theme. Images are gradient placeholders.

Live, viewable version (private to the owner until shared): https://claude.ai/artifact/L3zsAjYhGhCrKbwyWBKoMZ

| Screen | Source | What it shows |
| --- | --- | --- |
| 1. Gallery grid (light) | [source/Gallery.dc.html](source/Gallery.dc.html) | Breadcrumbs, search, S/M/L density, "Showing 1-24 of 137 images", folder cards, 6x4 grid with selected cell, numbered pager |
| 2. Viewer with metadata panel | [source/Viewer.dc.html](source/Viewer.dc.html) | "Image 3 of 24", zoom out/in with %, fit, rotate left/right, slideshow play/pause with progress bar, details toggle, download, close; right-hand details panel with copy buttons; shortcut hint bar |
| 3. Mobile | [source/Mobile.dc.html](source/Mobile.dc.html) | Phone grid (touch targets 44 px) and phone viewer with bottom details sheet |
| 5. Carousel viewer | [Canvas](https://claude.ai/artifact/1fYELD8VBu8vVVqqQtBMfA) | Second viewer layout (`viewer-layout="carousel"`): all controls in the top strip, one big image, a scrolling thumbnail strip with step buttons under it, details panel on the right; phone variant |
| 4. States, themes, shortcuts | [source/States.dc.html](source/States.dc.html) | Loading, empty folder, CORS error, unknown total ("24+"), dark theme, teal rebrand with `--kz-*` snippet, shortcut help |

`source/*.dc.html` are Design Component files and `source/canvas.json` is their canvas layout. They render only in the design canvas (they need its `support.js`), so they are stored here as the editable source of the artifact above. They are not part of the shipped package.

The mockups show the default tokens from [../architecture.md](../architecture.md#theming-and-rebranding); the real component must read every colour, border and background from `--kz-*` tokens, not copy the hard-coded values in these files.
