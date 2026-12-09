import { describe, expect, it } from 'vitest';
import { StaticImageProvider } from '../src/providers/static-provider.js';
import { ImageLibraryError } from '../src/errors.js';

const urls = Array.from({ length: 30 }, (_, i) => `https://cdn.example.com/photos/img-${i + 1}.jpg`);
const query = { folder: '', page: 1, pageSize: 24 };

describe('StaticImageProvider', () => {
  it('turns strings into items with id, src and title', async () => {
    const page = await new StaticImageProvider(['https://cdn.example.com/a/beach.jpg']).list(query);
    expect(page.items).toEqual([
      { id: 'https://cdn.example.com/a/beach.jpg', src: 'https://cdn.example.com/a/beach.jpg', title: 'beach' },
    ]);
    expect(page.folders).toEqual([]);
  });

  it('keeps object fields and fills missing ones', async () => {
    const provider = new StaticImageProvider([
      { src: 'https://x.com/b.png', thumb: 'https://x.com/b-s.webp', alt: 'Beach', width: 4000, height: 3000 },
    ]);
    const [item] = (await provider.list(query)).items;
    expect(item).toMatchObject({ title: 'b', thumb: 'https://x.com/b-s.webp', alt: 'Beach', width: 4000 });
  });

  it('drops unsafe and duplicate entries', async () => {
    const provider = new StaticImageProvider([
      'javascript:alert(1)',
      'data:text/html,hi',
      'https://x.com/a.jpg',
      'https://x.com/a.jpg',
      { src: 'https://x.com/c.jpg', thumb: 'javascript:alert(1)' },
      { src: '' },
    ]);
    const page = await provider.list(query);
    expect(page.items.map((i) => i.src)).toEqual(['https://x.com/a.jpg']);
    expect(page.totalCount).toBe(1);
  });

  it('pages in memory and reports the total', async () => {
    const provider = new StaticImageProvider(urls);
    const first = await provider.list(query);
    const second = await provider.list({ ...query, page: 2 });
    expect(first.items).toHaveLength(24);
    expect(second.items).toHaveLength(6);
    expect(second.totalCount).toBe(30);
    expect(second.items[0]?.title).toBe('img-25');
  });

  it('filters by title, case-insensitively, and recounts', async () => {
    const page = await new StaticImageProvider(urls).list({ ...query, q: 'IMG-1' });
    expect(page.totalCount).toBe(11); // img-1, img-10..img-19
  });

  it('rejects with ABORTED when the signal is already aborted', async () => {
    const abort = new AbortController();
    abort.abort();
    await expect(new StaticImageProvider(urls).list({ ...query, signal: abort.signal })).rejects.toMatchObject({
      code: 'ABORTED',
    });
    await expect(new StaticImageProvider(urls).list({ ...query, signal: abort.signal })).rejects.toBeInstanceOf(
      ImageLibraryError,
    );
  });
});
