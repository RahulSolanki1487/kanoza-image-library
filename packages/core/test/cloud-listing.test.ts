import { describe, expect, it, vi } from 'vitest';
import { ImageLibraryError } from '../src/errors.js';
import {
  extensionFilter,
  fillPage,
  folderFromPrefix,
  normalizePrefix,
  titleFromKey,
  type Batch,
} from '../src/providers/cloud-listing.js';
import type { ImageItem } from '../src/types.js';

const image = (n: number): ImageItem => ({ id: `k${n}`, src: `https://x/${n}.jpg` });

describe('extensionFilter', () => {
  it('accepts the default image types, any case', () => {
    const isImage = extensionFilter();
    expect(['a.jpg', 'a.JPEG', 'a.png', 'a.gif', 'a.webp', 'a.avif', 'a.svg', 'dir/a.Jpg'].every(isImage)).toBe(true);
    expect(['a.txt', 'a.pdf', 'jpg', 'a.jpg.bak', 'a'].some(isImage)).toBe(false);
  });

  it('takes a custom list, with dots and spaces', () => {
    const isImage = extensionFilter(' .png , tiff ');
    expect(isImage('a.png')).toBe(true);
    expect(isImage('a.TIFF')).toBe(true);
    expect(isImage('a.jpg')).toBe(false);
  });
});

describe('key helpers', () => {
  it('titles an object from its last segment without extension', () => {
    expect(titleFromKey('a/b/sunset over sea.jpg')).toBe('sunset over sea');
    expect(titleFromKey('x#1?.png')).toBe('x#1?');
    expect(titleFromKey('.hidden')).toBe('.hidden');
    expect(titleFromKey('archive.tar.gz')).toBe('archive.tar');
  });

  it('names a folder after the last segment of its prefix', () => {
    expect(folderFromPrefix('photos/2024/')).toEqual({ id: 'photos/2024/', name: '2024' });
    expect(folderFromPrefix('top/')).toEqual({ id: 'top/', name: 'top' });
  });

  it('normalises folder ids to a trailing slash and no leading one', () => {
    expect(normalizePrefix('')).toBe('');
    expect(normalizePrefix('/a/b')).toBe('a/b/');
    expect(normalizePrefix('a/b/')).toBe('a/b/');
  });
});

describe('fillPage', () => {
  it('keeps requesting until the page is full, asking only for what is missing', async () => {
    const asked: number[] = [];
    const batches: Batch[] = [
      { images: [image(1)], folders: [], next: 'c1' },
      { images: [], folders: [], next: 'c2' },
      { images: [image(2), image(3)], folders: [], next: 'c3' },
    ];
    const fetchBatch = vi.fn(async (_cursor: string | undefined, limit: number) => {
      asked.push(limit);
      return batches.shift() as Batch;
    });
    const page = await fillPage(fetchBatch, 3, undefined);
    expect(page.items.map((i) => i.id)).toEqual(['k1', 'k2', 'k3']);
    expect(asked).toEqual([3, 2, 2]);
    expect(page.nextCursor).toBe('c3');
    expect(fetchBatch.mock.calls.map((c) => c[0])).toEqual([undefined, 'c1', 'c2']);
  });

  it('stops when the listing ends, with no cursor', async () => {
    const page = await fillPage(async () => ({ images: [image(1)], folders: [] }), 5, 'start');
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeUndefined();
  });

  it('merges folders found across requests without duplicates', async () => {
    const results: Batch[] = [
      { images: [], folders: [{ id: 'a/', name: 'a' }], next: 'n' },
      { images: [image(1)], folders: [{ id: 'a/', name: 'a' }, { id: 'b/', name: 'b' }] },
    ];
    const page = await fillPage(async () => results.shift() as Batch, 3, undefined);
    expect(page.folders.map((f) => f.id)).toEqual(['a/', 'b/']);
  });

  it('gives up after ten requests and hands back a short page with a cursor', async () => {
    const fetchBatch = vi.fn(async (): Promise<Batch> => ({ images: [], folders: [], next: 'more' }));
    const page = await fillPage(fetchBatch, 5, undefined);
    expect(fetchBatch).toHaveBeenCalledTimes(10);
    expect(page.items).toEqual([]);
    expect(page.nextCursor).toBe('more');
  });

  it('stops with ABORTED between requests', async () => {
    const controller = new AbortController();
    const fetchBatch = vi.fn(async (): Promise<Batch> => {
      controller.abort();
      return { images: [], folders: [], next: 'x' };
    });
    await expect(fillPage(fetchBatch, 5, undefined, controller.signal)).rejects.toMatchObject({ code: 'ABORTED' });
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(ImageLibraryError).toBeDefined();
  });
});
