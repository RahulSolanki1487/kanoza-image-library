/** All user-visible text, so apps can translate it through the `labels` property. */
export interface Labels {
  rootFolder: string;
  breadcrumb: string;
  search: string;
  density: string;
  small: string;
  medium: string;
  large: string;
  folders: (count: number) => string;
  images: string;
  loading: string;
  empty: string;
  emptyHint: string;
  errorTitle: string;
  retry: string;
  pagination: string;
  previous: string;
  next: string;
  page: (n: number) => string;
  /** Phone pager text between Previous and Next; `pages` is undefined when the total is unknown. */
  pageStatus: (page: number, pages: number | undefined) => string;
  changeDensity: string;
  open: (title: string) => string;
  viewer: (title: string) => string;
  viewerTools: string;
  close: string;
  zoomIn: string;
  zoomOut: string;
  zoomLevel: (percent: number) => string;
  fit: string;
  rotateLeft: string;
  rotateRight: string;
  play: string;
  pause: string;
  showDetails: string;
  hideDetails: string;
  download: string;
  previousImage: string;
  nextImage: string;
  imageDetails: string;
  imageStrip: string;
  stripPrevious: string;
  stripNext: string;
  copy: (field: string) => string;
  copied: string;
  slideshowPlaying: string;
  slideshowPaused: string;
  previewUnavailable: string;
  previewUnsupported: string;
  shortcuts: string;
  shortcutsTitle: string;
  hintPlay: string;
  hintNavigate: string;
  hintZoom: string;
  hintRotate: string;
  hintDetails: string;
  hintShortcuts: string;
}

export const defaultLabels: Labels = {
  rootFolder: 'Library',
  breadcrumb: 'Breadcrumb',
  search: 'Search images',
  density: 'Density',
  small: 'S',
  medium: 'M',
  large: 'L',
  folders: (n) => (n === 1 ? '1 folder' : `${n} folders`),
  images: 'Images',
  loading: 'Loading images…',
  empty: 'No images here',
  emptyHint: 'Try another folder or clear the search.',
  errorTitle: 'Couldn’t load images',
  retry: 'Try again',
  pagination: 'Pagination',
  previous: 'Previous',
  next: 'Next',
  page: (n) => `Page ${n}`,
  pageStatus: (page, pages) => (pages === undefined ? `Page ${page}` : `Page ${page} of ${pages}`),
  changeDensity: 'Change density',
  open: (title) => title,
  viewer: (title) => `Image viewer: ${title}`,
  viewerTools: 'Viewer tools',
  close: 'Close',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomLevel: (percent) => `Zoom ${percent}%`,
  fit: 'Fit to screen',
  rotateLeft: 'Rotate left',
  rotateRight: 'Rotate right',
  play: 'Play slideshow',
  pause: 'Pause slideshow',
  showDetails: 'Show image details',
  hideDetails: 'Hide image details',
  download: 'Download',
  previousImage: 'Previous image',
  nextImage: 'Next image',
  imageDetails: 'Image details',
  imageStrip: 'Image strip',
  stripPrevious: 'Previous images',
  stripNext: 'Next images',
  copy: (field) => `Copy ${field}`,
  copied: 'Copied',
  slideshowPlaying: 'Slideshow playing',
  slideshowPaused: 'Slideshow paused',
  previewUnavailable: 'Preview unavailable',
  previewUnsupported: "This file type can't be previewed in the browser. Download it to open it.",
  shortcuts: 'All shortcuts',
  shortcutsTitle: 'Keyboard shortcuts',
  hintPlay: 'Play / pause',
  hintNavigate: 'Navigate',
  hintZoom: 'Zoom',
  hintRotate: 'Rotate',
  hintDetails: 'Details',
  hintShortcuts: 'All shortcuts',
};
