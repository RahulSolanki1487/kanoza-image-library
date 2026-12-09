export type PageToken = number | '…';

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, pages: number): number {
  return Math.min(Math.max(1, Math.floor(page)), pages);
}

/**
 * Page numbers to show, with ellipses, e.g. 1 … 5 6 7 … 12. `max` is the number of slots and
 * must be odd and at least 7; the result never has more than `max` entries.
 */
export function pageWindow(current: number, pages: number, max = 7): PageToken[] {
  if (pages <= max) return Array.from({ length: pages }, (_, i) => i + 1);
  const run = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (current <= max - 3) return [...run(1, max - 2), '…', pages];
  if (current >= pages - (max - 4)) return [1, '…', ...run(pages - (max - 3), pages)];
  const side = Math.floor((max - 5) / 2);
  return [1, '…', ...run(current - side, current + side), '…', pages];
}

export interface CountInput {
  page: number;
  pageSize: number;
  shown: number;
  totalCount?: number | undefined;
  hasMore: boolean;
}

/** "Showing 1–24 of 137 images". Without a total: "Showing 1–24" (and "24+" style when more exist). */
export function countText({ page, pageSize, shown, totalCount, hasMore }: CountInput): string {
  if (shown === 0) return totalCount === 0 ? '0 images' : 'No images';
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  if (totalCount !== undefined) return `Showing ${from}–${to} of ${totalCount} ${totalCount === 1 ? 'image' : 'images'}`;
  return hasMore ? `Showing ${from}–${to}+` : `Showing ${from}–${to}`;
}

export interface PositionInput {
  /** Index within the current page, from 0. */
  index: number;
  page: number;
  pageSize: number;
  /** Images on the current page. */
  shown: number;
  totalCount?: number | undefined;
  hasMore: boolean;
}

/**
 * "Image 3 of 137". When the source cannot give a total the number is what is loaded so far,
 * marked with "+" while more pages exist ("Image 3 of 24+") and exact on the last page.
 */
export function positionText({ index, page, pageSize, shown, totalCount, hasMore }: PositionInput): string {
  const before = (page - 1) * pageSize;
  const position = before + index + 1;
  if (totalCount !== undefined) return `Image ${position} of ${totalCount}`;
  return `Image ${position} of ${before + shown}${hasMore ? '+' : ''}`;
}
