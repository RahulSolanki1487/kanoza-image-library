import { describe, expect, it } from 'vitest';
import { clampPage, countText, pageCount, pageWindow } from '../src/core/paging.js';

describe('paging', () => {
  it('counts pages, at least one', () => {
    expect(pageCount(0, 24)).toBe(1);
    expect(pageCount(137, 24)).toBe(6);
    expect(pageCount(144, 24)).toBe(6);
  });

  it('clamps page numbers', () => {
    expect(clampPage(0, 6)).toBe(1);
    expect(clampPage(99, 6)).toBe(6);
    expect(clampPage(2.9, 6)).toBe(2);
  });

  it('shows every page when they fit', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('adds ellipses around the current page', () => {
    expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5, '…', 12]);
    expect(pageWindow(6, 12)).toEqual([1, '…', 5, 6, 7, '…', 12]);
    expect(pageWindow(12, 12)).toEqual([1, '…', 8, 9, 10, 11, 12]);
  });

  it('never exceeds the slot count', () => {
    for (let current = 1; current <= 30; current++) {
      expect(pageWindow(current, 30).length).toBeLessThanOrEqual(7);
    }
  });
});

describe('countText', () => {
  it('shows range and total when known', () => {
    expect(countText({ page: 1, pageSize: 24, shown: 24, totalCount: 137, hasMore: true })).toBe(
      'Showing 1–24 of 137 images',
    );
    expect(countText({ page: 6, pageSize: 24, shown: 17, totalCount: 137, hasMore: false })).toBe(
      'Showing 121–137 of 137 images',
    );
  });
  it('uses the singular for one image', () => {
    expect(countText({ page: 1, pageSize: 24, shown: 1, totalCount: 1, hasMore: false })).toBe('Showing 1–1 of 1 image');
  });
  it('omits the total when unknown and marks more pages', () => {
    expect(countText({ page: 1, pageSize: 24, shown: 24, hasMore: true })).toBe('Showing 1–24+');
    expect(countText({ page: 2, pageSize: 24, shown: 10, hasMore: false })).toBe('Showing 25–34');
  });
  it('handles empty results', () => {
    expect(countText({ page: 1, pageSize: 24, shown: 0, totalCount: 0, hasMore: false })).toBe('0 images');
    expect(countText({ page: 1, pageSize: 24, shown: 0, hasMore: false })).toBe('No images');
  });
});

import { positionText } from '../src/core/paging.js';

describe('positionText', () => {
  it('uses the total when known and counts across pages', () => {
    expect(positionText({ index: 2, page: 1, pageSize: 24, shown: 24, totalCount: 137, hasMore: true })).toBe('Image 3 of 137');
    expect(positionText({ index: 0, page: 2, pageSize: 24, shown: 24, totalCount: 137, hasMore: true })).toBe('Image 25 of 137');
  });
  it('marks an unknown total with + while more pages exist', () => {
    expect(positionText({ index: 2, page: 1, pageSize: 24, shown: 24, hasMore: true })).toBe('Image 3 of 24+');
  });
  it('is exact on the last page of an unknown total', () => {
    expect(positionText({ index: 5, page: 2, pageSize: 24, shown: 10, hasMore: false })).toBe('Image 30 of 34');
  });
});
