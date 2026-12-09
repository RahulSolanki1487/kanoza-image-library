import { describe, expect, it } from 'vitest';
import { ThumbTemplateProvider } from '../src/providers/thumb-template.js';
import { StaticImageProvider } from '../src/providers/static-provider.js';
import type { ImageItem, ImageProvider } from '../src/types.js';

const inner: ImageProvider = {
  list: async () => ({ folders: [], items: [{ id: 'a b/pic 1.jpg', src: 'https://x/pic.jpg' }], page: 1, pageSize: 24 }),
};

describe('ThumbTemplateProvider', () => {
  it('fills {base}, {key} and {name} into each thumb', async () => {
    const provider = new ThumbTemplateProvider(inner, '{base}/_thumbs/320/{key}.webp', 'https://cdn.example.com/');
    const [item] = (await provider.list({ folder: '', page: 1, pageSize: 24 })).items;
    expect(item?.thumb).toBe('https://cdn.example.com/_thumbs/320/a%20b/pic%201.jpg.webp');
    expect(item?.src).toBe('https://x/pic.jpg');
    const named = new ThumbTemplateProvider(inner, 'https://t/{name}');
    expect((await named.list({ folder: '', page: 1, pageSize: 24 })).items[0]?.thumb).toBe('https://t/pic%201.jpg');
  });

  it('skips a thumb that would not be a safe URL', async () => {
    const provider = new ThumbTemplateProvider(inner, 'javascript:{key}');
    expect((await provider.list({ folder: '', page: 1, pageSize: 24 })).items[0]?.thumb).toBeUndefined();
  });

  it('offers refresh only when the wrapped provider does, and decorates the result', async () => {
    expect(new ThumbTemplateProvider(new StaticImageProvider([]), 'https://t/{key}').refresh).toBeUndefined();
    const withRefresh: ImageProvider = { ...inner, refresh: async (id): Promise<ImageItem> => ({ id, src: 'https://x/new.jpg' }) };
    const fresh = await new ThumbTemplateProvider(withRefresh, 'https://t/{key}').refresh?.('k.jpg');
    expect(fresh).toEqual({ id: 'k.jpg', src: 'https://x/new.jpg', thumb: 'https://t/k.jpg' });
  });
});
