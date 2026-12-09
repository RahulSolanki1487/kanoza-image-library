import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/define.js';
import '../src/viewer/kanoza-image-viewer.js';
import type { GalleryState } from '../src/core/gallery-controller.js';
import type { ImageItem } from '../src/types.js';
import { ViewerController, defaultViewerSettings, type ViewerPort } from '../src/viewer/viewer-controller.js';
import type { KanozaImageViewer } from '../src/viewer/kanoza-image-viewer.js';
import type { Timers } from '../src/viewer/slideshow.js';

const all: ImageItem[] = Array.from({ length: 8 }, (_, i) => ({
  id: `img-${i + 1}`,
  src: `https://x.com/${i + 1}.jpg`,
  title: `img-${i + 1}`,
  width: 4000,
  height: 3000,
  sizeBytes: 5_000_000,
  metadata: { camera: 'Fujifilm X-T5', storageClass: 'STANDARD' },
}));

class FakePort implements ViewerPort {
  state: GalleryState = this.build(1);
  readonly pages = 3;
  private build(page: number): GalleryState {
    const items = all.slice((page - 1) * 3, (page - 1) * 3 + 3);
    return { status: 'ready', folder: '', page, pageSize: 3, query: '', folders: [], items, totalCount: 8, hasMore: page < 3 };
  }
  async goToPage(page: number): Promise<void> {
    this.state = this.build(page);
  }
}

class FakeTimers implements Timers {
  private next = 1;
  readonly pending = new Map<number, { cb: () => void; ms: number }>();
  setTimeout(cb: () => void, ms: number): number {
    this.pending.set(this.next, { cb, ms });
    return this.next++;
  }
  clearTimeout(handle: unknown): void {
    this.pending.delete(handle as number);
  }
  async fire(): Promise<void> {
    const [id, entry] = [...this.pending][0] ?? [];
    if (id === undefined || !entry) throw new Error('no timer pending');
    this.pending.delete(id);
    entry.cb();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
}

interface Mounted {
  el: KanozaImageViewer;
  controller: ViewerController;
  timers: FakeTimers;
  port: FakePort;
}

async function mount(props: Partial<KanozaImageViewer> = {}, index = 0): Promise<Mounted> {
  const port = new FakePort();
  const controller = new ViewerController(port, defaultViewerSettings);
  controller.setStage({ w: 800, h: 600 });
  controller.open(index);
  const timers = new FakeTimers();
  const el = document.createElement('kanoza-image-viewer');
  Object.assign(el, { controller, timers, ...props });
  document.body.append(el);
  await el.updateComplete;
  loaded(el, controller);
  await el.updateComplete;
  return { el, controller, timers, port };
}

/** happy-dom does not load images: report the load the way the browser would. */
function loaded(el: Element, controller: ViewerController): void {
  controller.imageLoaded({ w: 4000, h: 3000 });
  void el;
}

const press = (el: Element, key: string, init: KeyboardEventInit = {}): void => {
  (el.querySelector('dialog') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
};
const text = (el: Element, selector: string): string => el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const flush = async (el: KanozaImageViewer): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await el.updateComplete;
};

beforeEach(() => {
  // happy-dom has no layout: give the stage a size so fit/zoom maths is real.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600, x: 0, y: 0, top: 0, left: 0, right: 800, bottom: 600, toJSON: () => ({}) });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('<kanoza-image-viewer> rendering', () => {
  it('is a modal dialog labelled with the image', async () => {
    const { el } = await mount();
    const dialog = el.querySelector('dialog')!;
    expect(dialog.getAttribute('aria-label')).toBe('Image viewer: img-1');
    expect(dialog.hasAttribute('open')).toBe(true);
  });

  it('shows the title and "Image 1 of 8"', async () => {
    const { el } = await mount();
    expect(text(el, '.kz-viewer__title')).toBe('img-1');
    expect(text(el, '.kz-viewer__position')).toBe('Image 1 of 8');
  });

  it('shows the zoom percentage', async () => {
    const { el } = await mount();
    expect(text(el, '.kz-viewer__zoom')).toBe('20%');
  });

  it('gives every tool an accessible name', async () => {
    const { el } = await mount();
    const tools = [...el.querySelectorAll('.kz-viewer__tool')];
    expect(tools.length).toBe(9);
    for (const tool of tools) expect(tool.getAttribute('aria-label')).toBeTruthy();
  });

  it('hides tool groups on request', async () => {
    const { el } = await mount({ hiddenTools: new Set(['zoom', 'rotate', 'download']) });
    const names = [...el.querySelectorAll('.kz-viewer__tool')].map((t) => t.getAttribute('aria-label'));
    expect(names).toEqual(['Fit to screen', 'Play slideshow', 'Show image details', 'Close']);
    expect(el.querySelector('.kz-viewer__zoom')).toBeNull();
  });

  it('announces the image in a polite live region', async () => {
    const { el } = await mount();
    const live = el.querySelector('[role="status"]')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.textContent?.trim()).toBe('Image 1 of 8: img-1');
  });

  it('shows an error state with a download button when the image fails', async () => {
    const { el, controller } = await mount();
    controller.imageFailed();
    await el.updateComplete;
    expect(text(el, '[role="alert"]')).toContain('Preview unavailable');
  });
});

describe('keyboard', () => {
  it('zooms with + and -, and shows the new level', async () => {
    const { el, controller } = await mount();
    press(el, '+');
    expect(controller.state.view.zoom).toBe(1.25);
    await el.updateComplete;
    expect(text(el, '.kz-viewer__zoom')).toBe('25%');
    press(el, '-');
    expect(controller.state.view.zoom).toBe(1);
  });

  it('rotates with [ and ]', async () => {
    const { el, controller } = await mount();
    press(el, ']');
    expect(controller.state.view.rotation).toBe(90);
    press(el, '[');
    press(el, 'l');
    expect(controller.state.view.rotation).toBe(270);
  });

  it('navigates with arrows, across the page boundary', async () => {
    const { el, controller, port } = await mount({}, 2);
    press(el, 'ArrowRight');
    await flush(el);
    expect(port.state.page).toBe(2);
    expect(controller.item?.id).toBe('img-4');
    expect(text(el, '.kz-viewer__position')).toBe('Image 4 of 8');
  });

  it('pans with arrows when zoomed instead of changing image', async () => {
    const { el, controller } = await mount();
    press(el, '+');
    press(el, '+');
    press(el, '+');
    press(el, 'ArrowRight');
    expect(controller.state.index).toBe(0);
    expect(controller.state.view.x).toBeLessThan(0);
  });

  it('toggles the details panel with I, and the shortcut help with ?', async () => {
    const { el } = await mount();
    expect(el.querySelector('.kz-panel')).toBeNull();
    press(el, 'i');
    await el.updateComplete;
    expect(el.querySelector('.kz-panel')).not.toBeNull();
    press(el, '?', { shiftKey: true });
    await el.updateComplete;
    expect(el.querySelector('.kz-viewer__help')?.textContent).toContain('Zoom in');
    press(el, 'Escape'); // closes help first, not the viewer
    await el.updateComplete;
    expect(el.querySelector('.kz-viewer__help')).toBeNull();
    expect(el.querySelector('dialog')).not.toBeNull();
  });

  it('Esc closes the viewer and tells the app', async () => {
    const { el, controller } = await mount();
    const closed = vi.fn();
    el.addEventListener('kanoza-close', closed);
    press(el, 'Escape');
    expect(controller.state.open).toBe(false);
    expect(closed).toHaveBeenCalledOnce();
  });

  it('ignores browser shortcuts such as Ctrl+D', async () => {
    const { el, controller } = await mount();
    const before = controller.state;
    press(el, 'd', { ctrlKey: true });
    expect(controller.state).toBe(before);
  });

  it('lets Space press a focused button instead of toggling the slideshow', async () => {
    const { el } = await mount();
    const button = el.querySelector('.kz-viewer__tool') as HTMLButtonElement;
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    button.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('honours a remapped key', async () => {
    const { el, controller } = await mount({ keymap: { ...(await import('../src/viewer/keymap.js')).mergeKeymap({ n: 'zoomIn', '+': null }) } });
    press(el, 'n');
    expect(controller.state.view.zoom).toBe(1.25);
    press(el, '+');
    expect(controller.state.view.zoom).toBe(1.25);
  });
});

describe('details panel', () => {
  it('lists the default fields, with dimensions measured', async () => {
    const { el } = await mount();
    press(el, 'i');
    await el.updateComplete;
    const rows = [...el.querySelectorAll('.kz-panel__row')].map((r) => text(r, '.kz-panel__label'));
    expect(rows).toEqual(['Name', 'Path', 'Format', 'Size', 'Dimensions']);
    expect(text(el, '.kz-panel__value')).toBe('img-1');
    expect(el.querySelector('aside')?.getAttribute('aria-label')).toBe('Image details');
  });

  it('follows the image', async () => {
    const { el } = await mount();
    press(el, 'i');
    press(el, 'ArrowRight');
    await flush(el);
    expect(text(el, '.kz-panel__value')).toBe('img-2');
  });

  it('uses the fields the app asks for', async () => {
    const { el } = await mount({ metadataFields: ['camera', 'custom'] });
    press(el, 'i');
    await el.updateComplete;
    const labels = [...el.querySelectorAll('.kz-panel__label')].map((l) => l.textContent?.trim());
    expect(labels).toEqual(['Camera', 'Storage class']);
  });

  it('can be removed entirely', async () => {
    const { el } = await mount({ hideMetadata: true });
    press(el, 'i');
    await el.updateComplete;
    expect(el.querySelector('.kz-panel')).toBeNull();
    expect([...el.querySelectorAll('.kz-viewer__tool')].some((t) => /details/i.test(t.getAttribute('aria-label') ?? ''))).toBe(false);
  });

  it('can be replaced by an app template', async () => {
    const { el } = await mount({ metadataTemplate: (item) => `Custom: ${item.title}` });
    press(el, 'i');
    await el.updateComplete;
    expect(text(el, '.kz-panel')).toContain('Custom: img-1');
    expect(el.querySelector('.kz-panel__row')).toBeNull();
  });

  it('copies a value to the clipboard', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { el } = await mount();
    press(el, 'i');
    await el.updateComplete;
    (el.querySelector('.kz-panel__copy') as HTMLButtonElement).click();
    await flush(el);
    expect(writeText).toHaveBeenCalledWith('img-1');
    expect(text(el, '[role="status"]')).toBe('Copied: Name');
  });
});

describe('slideshow', () => {
  let m: Mounted;
  beforeEach(async () => {
    m = await mount({ interval: 3000 });
  });

  const playButton = (): HTMLButtonElement => m.el.querySelector('.kz-viewer__tool[aria-pressed]') as HTMLButtonElement;

  it('plays and pauses with Space and shows the state', async () => {
    press(m.el, ' ');
    await m.el.updateComplete;
    expect(playButton().getAttribute('aria-pressed')).toBe('true');
    expect(playButton().getAttribute('aria-label')).toBe('Pause slideshow');
    expect(text(m.el, '.kz-badge')).toBe('Slideshow playing');
    expect(text(m.el, '[role="status"]')).toBe('Slideshow playing');
    press(m.el, 'p');
    await m.el.updateComplete;
    expect(playButton().getAttribute('aria-pressed')).toBe('false');
    expect(text(m.el, '[role="status"]')).toBe('Slideshow paused');
    expect(m.el.querySelector('.kz-badge')).toBeNull();
  });

  it('advances after the interval, then waits for the next image to load', async () => {
    const ticks = vi.fn();
    m.el.addEventListener('kanoza-slideshow-tick', (e) => ticks((e as CustomEvent).detail));
    press(m.el, ' ');
    expect([...m.timers.pending.values()][0]?.ms).toBe(3000);
    await m.timers.fire();
    expect(m.controller.state.index).toBe(1);
    expect(ticks).toHaveBeenCalledWith({ index: 1 });
    expect(m.timers.pending.size).toBe(0); // image 2 is still loading
    m.controller.imageLoaded({ w: 4000, h: 3000 });
    expect(m.timers.pending.size).toBe(1);
  });

  it('keeps going across pages and wraps at the end', async () => {
    press(m.el, ' ');
    for (let step = 0; step < 8; step++) {
      await m.timers.fire();
      m.controller.imageLoaded({ w: 4000, h: 3000 });
    }
    expect(m.controller.item?.id).toBe('img-1'); // 1 -> ... -> 8 -> wrapped to 1
    expect(m.port.state.page).toBe(1);
  });

  it('stops at the last image when loop is off', async () => {
    document.body.innerHTML = '';
    m = await mount({ interval: 3000, loop: false }, 7 - 6); // image 2 on page 1
    await m.port.goToPage(3);
    m.controller.open(1); // img-8, the last one
    m.controller.imageLoaded({ w: 4000, h: 3000 });
    press(m.el, ' ');
    await m.timers.fire();
    await m.el.updateComplete;
    expect(playButton().getAttribute('aria-pressed')).toBe('false');
  });

  it('holds while the user is zoomed in and resumes when back to fit', async () => {
    press(m.el, ' ');
    press(m.el, '+');
    expect(m.timers.pending.size).toBe(0);
    press(m.el, '0');
    expect(m.timers.pending.size).toBe(1);
  });

  it('holds while a control has focus', async () => {
    press(m.el, ' ');
    const bar = m.el.querySelector('.kz-viewer__bar')!;
    bar.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(m.timers.pending.size).toBe(0);
    bar.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(m.timers.pending.size).toBe(1);
  });

  it('holds while the tab is hidden', async () => {
    press(m.el, ' ');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(m.timers.pending.size).toBe(0);
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(m.timers.pending.size).toBe(1);
  });

  it('gives the user a full interval after navigating by hand', async () => {
    press(m.el, ' ');
    const first = [...m.timers.pending.keys()][0];
    press(m.el, 'ArrowRight');
    await flush(m.el);
    m.controller.imageLoaded({ w: 4000, h: 3000 });
    expect(m.timers.pending.size).toBe(1);
    expect([...m.timers.pending.keys()][0]).not.toBe(first);
  });

  it('starts by itself with autostart', async () => {
    document.body.innerHTML = '';
    m = await mount({ autostart: true, interval: 2000 });
    expect(playButton().getAttribute('aria-pressed')).toBe('true');
    expect([...m.timers.pending.values()][0]?.ms).toBe(2000);
  });

  it('fires start and stop events', async () => {
    const events: string[] = [];
    for (const name of ['kanoza-slideshow-start', 'kanoza-slideshow-stop']) m.el.addEventListener(name, () => events.push(name));
    press(m.el, ' ');
    press(m.el, ' ');
    expect(events).toEqual(['kanoza-slideshow-start', 'kanoza-slideshow-stop']);
  });

  it('stops the countdown when the viewer closes', async () => {
    press(m.el, ' ');
    press(m.el, 'Escape');
    expect(m.timers.pending.size).toBe(0);
  });
});

describe('events', () => {
  it('fires kanoza-zoom and kanoza-rotate', async () => {
    const { el } = await mount();
    const zoom = vi.fn();
    const rotate = vi.fn();
    el.addEventListener('kanoza-zoom', (e) => zoom((e as CustomEvent).detail));
    el.addEventListener('kanoza-rotate', (e) => rotate((e as CustomEvent).detail));
    press(el, '+');
    press(el, ']');
    expect(zoom).toHaveBeenCalledWith({ zoom: 1.25, percent: 25 });
    expect(rotate).toHaveBeenCalledWith({ rotation: 90 });
  });
});

describe('<kanoza-image-viewer> carousel layout', () => {
  const thumbs = (el: Element): HTMLButtonElement[] => [...el.querySelectorAll<HTMLButtonElement>('.kz-strip__thumb')];

  it('renders no strip in the default layout', async () => {
    const { el } = await mount();
    expect(el.querySelector('dialog')!.getAttribute('data-layout')).toBe('default');
    expect(el.querySelector('.kz-strip')).toBeNull();
    expect(el.querySelector('.kz-viewer__main')).toBeNull();
  });

  it('puts the stage and a strip with one thumbnail per image of the page in a main column', async () => {
    const { el } = await mount({ layout: 'carousel' });
    expect(el.querySelector('dialog')!.getAttribute('data-layout')).toBe('carousel');
    const main = el.querySelector('.kz-viewer__main')!;
    expect(main.querySelector('.kz-viewer__stage')).not.toBeNull();
    expect(thumbs(el)).toHaveLength(3); // the fake page holds three images
    expect(el.querySelector('.kz-strip__track')!.getAttribute('aria-label')).toBe('Image strip');
  });

  it('marks the current thumbnail and makes only it a tab stop', async () => {
    const { el } = await mount({ layout: 'carousel' }, 1);
    const buttons = thumbs(el);
    expect(buttons.map((b) => b.getAttribute('aria-current'))).toEqual([null, 'true', null]);
    expect(buttons.map((b) => b.tabIndex)).toEqual([-1, 0, -1]);
    expect(buttons[1]!.getAttribute('aria-label')).toBe('img-2');
  });

  it('shows the clicked image and follows the keyboard', async () => {
    const { el, controller } = await mount({ layout: 'carousel' });
    thumbs(el)[2]!.click();
    await flush(el);
    expect(controller.state.index).toBe(2);
    expect(text(el, '.kz-viewer__title')).toBe('img-3');
    expect(thumbs(el)[2]!.getAttribute('aria-current')).toBe('true');
    press(el, 'ArrowLeft');
    await flush(el);
    expect(thumbs(el)[1]!.getAttribute('aria-current')).toBe('true');
  });

  it('has previous and next buttons for the strip, named for assistive technology', async () => {
    const { el } = await mount({ layout: 'carousel' });
    const names = [...el.querySelectorAll('.kz-strip__step')].map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Previous images', 'Next images']);
  });

  it('scrolls the strip by most of its width when a step button is used', async () => {
    const { el } = await mount({ layout: 'carousel' });
    const track = el.querySelector<HTMLElement>('.kz-strip__track')!;
    const scrollBy = vi.fn();
    Object.assign(track, { scrollBy });
    Object.defineProperty(track, 'clientWidth', { value: 500 });
    Object.defineProperty(track, 'scrollWidth', { value: 1500 });
    track.dispatchEvent(new Event('scroll')); // the browser reports there is more to the right
    await flush(el);
    (el.querySelectorAll('.kz-strip__step')[1] as HTMLButtonElement).click();
    expect(scrollBy).toHaveBeenCalledWith({ left: 400, behavior: 'smooth' });
  });

  it('turns vertical wheel movement over the strip into sideways scrolling', async () => {
    const { el } = await mount({ layout: 'carousel' });
    const track = el.querySelector<HTMLElement>('.kz-strip__track')!;
    const event = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    track.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(track.scrollLeft).toBe(120);
  });
});

describe('ViewerController.goTo', () => {
  it('moves to another image of the page, and ignores the current one', () => {
    const controller = new ViewerController(new FakePort(), defaultViewerSettings);
    controller.open(0);
    expect(controller.goTo(2)).toBe(true);
    expect(controller.state.index).toBe(2);
    expect(controller.goTo(2)).toBe(false);
    expect(controller.goTo(9)).toBe(false);
  });
});
