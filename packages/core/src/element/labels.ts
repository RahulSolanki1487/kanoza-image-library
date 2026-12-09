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
  open: (title: string) => string;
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
  open: (title) => title,
};
