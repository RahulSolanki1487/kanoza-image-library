import { beforeEach, describe, expect, it } from 'vitest';
import type { GalleryState } from '../src/core/gallery-controller.js';
import type { ImageItem } from '../src/types.js';
import { ViewerController, defaultViewerSettings, type ViewerPort } from '../src/viewer/viewer-controller.js';

const make = (from: number, to: number): ImageItem[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ id: `img-${from + i}`, src: `https://x.com/${from + i}.jpg`, title: `img-${from + i}`, width: 4000, height: 3000 }));

/** A fake gallery: three pages of 3, 3 and 2 images (8 in total), page changes are instant. */
class FakePort implements ViewerPort {
  readonly all = make(1, 8);
  readonly pageSize = 3;
  total: number | undefined = 8;
  failNextPage = false;
  state: GalleryState = this.build(1);

  private build(page: number): GalleryState {
    const start = (page - 1) * this.pageSize;
    const items = this.all.slice(start, start + this.pageSize);
    const hasMore = this.total !== undefined ? start + items.length < this.total : start + items.length < this.all.length;
    return { status: 'ready', folder: '', page, pageSize: this.pageSize, query: '', folders: [], items, totalCount: this.total, hasMore };
  }

  get pages(): number | undefined {
    return this.total === undefined ? undefined : Math.ceil(this.total / this.pageSize);
  }

  async goToPage(page: number): Promise<void> {
    if (this.failNextPage) {
      this.failNextPage = false;
      this.state = { ...this.state, status: 'error' };
      return;
    }
    this.state = this.build(page);
  }
}

const stage = { w: 800, h: 600 };
let port: FakePort;
let viewer: ViewerController;

beforeEach(() => {
  port = new FakePort();
  viewer = new ViewerController(port, defaultViewerSettings);
  viewer.setStage(stage);
});

describe('open and close', () => {
  it('opens on an image and announces the position and name', () => {
    expect(viewer.open(1)).toBe(true);
    expect(viewer.state).toMatchObject({ open: true, index: 1, load: 'loading' });
    expect(viewer.state.announce).toBe('Image 2 of 8: img-2');
    expect(viewer.position).toBe('Image 2 of 8');
  });

  it('refuses an index that is not on the page', () => {
    expect(viewer.open(9)).toBe(false);
    expect(viewer.open(-1)).toBe(false);
    expect(viewer.state.open).toBe(false);
  });

  it('closes', () => {
    viewer.open(0);
    viewer.close();
    expect(viewer.state.open).toBe(false);
  });

  it('starts with the panel as the app asked', () => {
    expect(new ViewerController(port, defaultViewerSettings, true).state.panel).toBe(true);
  });
});

describe('navigation', () => {
  it('moves within a page', async () => {
    viewer.open(0);
    expect(await viewer.step(1)).toBe(true);
    expect(viewer.state.index).toBe(1);
    expect(await viewer.step(-1)).toBe(true);
    expect(viewer.state.index).toBe(0);
  });

  it('crosses to the next page and lands on its first image', async () => {
    viewer.open(2);
    expect(await viewer.step(1)).toBe(true);
    expect(port.state.page).toBe(2);
    expect(viewer.state.index).toBe(0);
    expect(viewer.item?.id).toBe('img-4');
    expect(viewer.position).toBe('Image 4 of 8');
  });

  it('crosses back to the previous page and lands on its last image', async () => {
    await port.goToPage(2);
    viewer.open(0);
    expect(await viewer.step(-1)).toBe(true);
    expect(port.state.page).toBe(1);
    expect(viewer.item?.id).toBe('img-3');
  });

  it('stops at the very first and last image without wrap', async () => {
    viewer.open(0);
    expect(await viewer.step(-1)).toBe(false);
    await port.goToPage(3);
    viewer.open(1);
    expect(await viewer.step(1)).toBe(false);
    expect(viewer.item?.id).toBe('img-8');
  });

  it('wraps from the last image to the first and back', async () => {
    await port.goToPage(3);
    viewer.open(1);
    expect(await viewer.step(1, true)).toBe(true);
    expect(port.state.page).toBe(1);
    expect(viewer.item?.id).toBe('img-1');
    expect(await viewer.step(-1, true)).toBe(true);
    expect(port.state.page).toBe(3);
    expect(viewer.item?.id).toBe('img-8');
  });

  it('wraps within one page when there is only one', async () => {
    const small = new FakePort();
    small.total = 3;
    small.state = { ...small.state, hasMore: false, totalCount: 3 };
    const v = new ViewerController(small);
    v.setStage(stage);
    v.open(2);
    expect(await v.step(1, true)).toBe(true);
    expect(v.state.index).toBe(0);
  });

  it('does not "advance" when there is a single image', async () => {
    const one = new FakePort();
    one.state = { ...one.state, items: one.all.slice(0, 1), hasMore: false, totalCount: 1 };
    const v = new ViewerController(one);
    v.open(0);
    expect(await v.step(1, true)).toBe(false);
  });

  it('reports failure when the next page cannot load, and stays put', async () => {
    viewer.open(2);
    port.failNextPage = true;
    expect(await viewer.step(1)).toBe(false);
    expect(viewer.state.index).toBe(2);
  });

  it('jumps to the first and last images across pages', async () => {
    viewer.open(1);
    await viewer.last();
    expect(viewer.item?.id).toBe('img-8');
    await viewer.first();
    expect(viewer.item?.id).toBe('img-1');
  });

  it('with an unknown total, last() goes to the last loaded image and the count has a +', async () => {
    port.total = undefined;
    port.state = { ...port.state, totalCount: undefined };
    viewer.open(0);
    expect(viewer.position).toBe('Image 1 of 3+');
    await viewer.last();
    expect(viewer.state.index).toBe(2);
  });

  it('resets zoom and rotation on a new image unless asked to keep them', async () => {
    viewer.open(0);
    viewer.imageLoaded({ w: 4000, h: 3000 });
    viewer.setZoom(3);
    viewer.rotate(90);
    await viewer.step(1);
    expect(viewer.state.view).toEqual({ zoom: 1, x: 0, y: 0, rotation: 0 });

    const keeper = new ViewerController(port, { ...defaultViewerSettings, keepTransform: true });
    keeper.setStage(stage);
    keeper.open(0);
    keeper.imageLoaded({ w: 4000, h: 3000 });
    keeper.setZoom(3);
    await keeper.step(1);
    expect(keeper.state.view.zoom).toBe(3);
  });
});

describe('zoom, pan and rotate', () => {
  beforeEach(() => {
    viewer.open(0);
    viewer.imageLoaded({ w: 4000, h: 3000 });
  });

  it('zooms in and out in steps and announces the level', () => {
    viewer.zoomIn();
    expect(viewer.state.view.zoom).toBe(1.25);
    expect(viewer.state.announce).toBe('Zoom 25%'); // 20% fit * 1.25
    viewer.zoomOut();
    expect(viewer.state.view.zoom).toBe(1);
  });

  it('does nothing before the image size is known', () => {
    const fresh = new ViewerController({ ...port, state: { ...port.state, items: [{ id: 'a', src: 'https://x.com/a.jpg' }] }, pages: 1, goToPage: async () => undefined });
    fresh.setStage(stage);
    fresh.open(0);
    fresh.zoomIn();
    expect(fresh.state.view.zoom).toBe(1);
  });

  it('fits and resets rotation', () => {
    viewer.setZoom(4);
    viewer.rotate(90);
    viewer.fit();
    expect(viewer.state.view).toEqual({ zoom: 1, x: 0, y: 0, rotation: 0 });
  });

  it('shows actual size', () => {
    viewer.actualSize();
    expect(viewer.state.view.zoom).toBeCloseTo(5);
    expect(viewer.percent).toBe(100);
  });

  it('toggles between fit and 2x', () => {
    viewer.toggleZoom();
    expect(viewer.state.view.zoom).toBe(2);
    viewer.toggleZoom();
    expect(viewer.state.view.zoom).toBe(1);
  });

  it('pans only while zoomed', () => {
    viewer.pan(50, 0);
    expect(viewer.state.view.x).toBe(0);
    viewer.setZoom(3);
    viewer.pan(50, 0);
    expect(viewer.state.view.x).toBe(50);
  });

  it('rotates and announces', () => {
    viewer.rotate(90);
    expect(viewer.state.view.rotation).toBe(90);
    expect(viewer.state.announce).toBe('Rotated 90 degrees');
    viewer.rotate(-90);
    viewer.rotate(-90);
    expect(viewer.state.view.rotation).toBe(270);
  });

  it('re-clamps when the stage shrinks', () => {
    viewer.setZoom(4);
    viewer.pan(9999, 0);
    const wide = viewer.state.view.x;
    viewer.setStage({ w: 400, h: 300 });
    expect(Math.abs(viewer.state.view.x)).toBeLessThanOrEqual(Math.abs(wide) * 2);
  });

  it('marks a failed image', () => {
    viewer.imageFailed();
    expect(viewer.state.load).toBe('error');
  });
});

describe('actions', () => {
  beforeEach(() => {
    viewer.open(0);
    viewer.imageLoaded({ w: 4000, h: 3000 });
  });

  it('arrow keys change image when not zoomed', async () => {
    expect(viewer.run('right')).toBe(true);
    await Promise.resolve();
    expect(viewer.state.index).toBe(1);
    viewer.run('left');
    await Promise.resolve();
    expect(viewer.state.index).toBe(0);
  });

  it('arrow keys pan when zoomed, and Shift pans further', () => {
    viewer.setZoom(4);
    viewer.run('right');
    expect(viewer.state.view.x).toBe(-60);
    viewer.run('left', true);
    expect(viewer.state.view.x).toBe(180);
    viewer.run('up');
    expect(viewer.state.view.y).toBe(60);
    expect(viewer.state.index).toBe(0);
  });

  it('up and down do nothing when not zoomed', () => {
    expect(viewer.run('up')).toBe(false);
  });

  it('toggles the details panel and the shortcut help', () => {
    viewer.run('info');
    expect(viewer.state.panel).toBe(true);
    viewer.run('info');
    expect(viewer.state.panel).toBe(false);
    viewer.run('help');
    expect(viewer.state.help).toBe(true);
  });

  it('leaves play, fullscreen, download and close to the element', () => {
    for (const action of ['togglePlay', 'fullscreen', 'download', 'close'] as const) expect(viewer.run(action)).toBe(false);
  });

  it('notifies subscribers and stops after unsubscribe', () => {
    let calls = 0;
    const off = viewer.subscribe(() => calls++);
    viewer.zoomIn();
    expect(calls).toBeGreaterThan(0);
    const seen = calls;
    off();
    viewer.zoomIn();
    expect(calls).toBe(seen);
  });
});
