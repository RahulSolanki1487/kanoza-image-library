import { describe, expect, it } from 'vitest';
import { GalleryController, type GalleryState } from '../src/core/gallery-controller.js';
import { ImageLibraryError } from '../src/errors.js';
import { StaticImageProvider } from '../src/providers/static-provider.js';
import type { ImagePage, ImageProvider, ImageQuery } from '../src/types.js';

const urls = Array.from({ length: 50 }, (_, i) => `https://cdn.example.com/img-${i + 1}.jpg`);

function setup(provider: ImageProvider = new StaticImageProvider(urls), pageSize = 24) {
  const states: GalleryState[] = [];
  const controller = new GalleryController(provider, { pageSize }, (s) => states.push(s));
  return { controller, states };
}

describe('GalleryController', () => {
  it('loads the first page and reports loading then ready', async () => {
    const { controller, states } = setup();
    await controller.load();
    expect(states.map((s) => s.status)).toEqual(['loading', 'ready']);
    expect(controller.state.items).toHaveLength(24);
    expect(controller.state.totalCount).toBe(50);
    expect(controller.state.hasMore).toBe(true);
    expect(controller.pages).toBe(3);
  });

  it('jumps to any page when the total is known, and clamps', async () => {
    const { controller } = setup();
    await controller.load();
    await controller.goToPage(3);
    expect(controller.state.page).toBe(3);
    expect(controller.state.items).toHaveLength(2);
    expect(controller.state.hasMore).toBe(false);
    await controller.goToPage(99);
    expect(controller.state.page).toBe(3);
  });

  it('resets to page 1 when the query changes', async () => {
    const { controller } = setup();
    await controller.load();
    await controller.goToPage(2);
    await controller.setQuery('img-4');
    expect(controller.state.page).toBe(1);
    expect(controller.state.totalCount).toBe(11); // img-4, img-40..img-49
  });

  it('wraps provider failures as LIST_FAILED', async () => {
    const failing: ImageProvider = { list: () => Promise.reject(new Error('boom')) };
    const { controller } = setup(failing);
    await controller.load();
    expect(controller.state.status).toBe('error');
    expect(controller.state.error).toBeInstanceOf(ImageLibraryError);
    expect(controller.state.error?.code).toBe('LIST_FAILED');
  });

  it('keeps an ImageLibraryError code as it is', async () => {
    const failing: ImageProvider = { list: () => Promise.reject(new ImageLibraryError('CORS', 'blocked')) };
    const { controller } = setup(failing);
    await controller.load();
    expect(controller.state.error?.code).toBe('CORS');
  });

  it('follows cursors one page at a time when there is no total', async () => {
    const calls: ImageQuery[] = [];
    const cursorProvider: ImageProvider = {
      async list(q): Promise<ImagePage> {
        calls.push(q);
        const next = q.page < 3 ? `cursor-${q.page + 1}` : undefined;
        return { folders: [], items: [], page: q.page, pageSize: q.pageSize, nextCursor: next };
      },
    };
    const { controller } = setup(cursorProvider);
    await controller.load();
    await controller.goToPage(3); // unknown cursor: ignored
    expect(controller.state.page).toBe(1);
    await controller.goToPage(2);
    expect(calls[1]?.cursor).toBe('cursor-2');
    expect(controller.state.hasMore).toBe(true);
    await controller.goToPage(3);
    expect(controller.state.hasMore).toBe(false);
  });

  it('ignores results of a superseded request', async () => {
    let release: (page: ImagePage) => void = () => undefined;
    const slow: ImageProvider = {
      list: (q) =>
        q.q === 'slow'
          ? new Promise<ImagePage>((resolve) => (release = resolve))
          : Promise.resolve({ folders: [], items: [{ id: 'fast', src: 'https://x.com/fast.jpg' }], page: 1, pageSize: 24 }),
    };
    const { controller } = setup(slow);
    const stale = controller.setQuery('slow');
    await controller.setQuery('fast');
    release({ folders: [], items: [{ id: 'old', src: 'https://x.com/old.jpg' }], page: 1, pageSize: 24 });
    await stale;
    expect(controller.state.items.map((i) => i.id)).toEqual(['fast']);
  });
});
