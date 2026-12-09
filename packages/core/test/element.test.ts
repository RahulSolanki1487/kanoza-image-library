import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/define.js';
import type { KanozaImageLibrary } from '../src/index.js';

const urls = Array.from({ length: 30 }, (_, i) => `https://cdn.example.com/photos/img-${i + 1}.jpg`);

async function mount(props: Partial<KanozaImageLibrary> = {}): Promise<KanozaImageLibrary> {
  const el = document.createElement('kanoza-image-library');
  Object.assign(el, { items: urls, ...props });
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('.kz-grid, .kz-state, kanoza-image-viewer')).not.toBeNull());
  await el.updateComplete;
  return el;
}

const cells = (el: Element): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.kz-cell')];
const count = (el: Element): string => el.querySelector('.kz-count')?.textContent?.trim() ?? '';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('<kanoza-image-library>', () => {
  it('registers once and renders in light DOM', async () => {
    const el = await mount();
    expect(el.shadowRoot).toBeNull();
    expect(el.classList.contains('kz-root')).toBe(true);
    expect(customElements.get('kanoza-image-library')).toBeDefined();
  });

  it('renders one page of cells with a count', async () => {
    const el = await mount();
    expect(cells(el)).toHaveLength(24);
    expect(count(el)).toBe('Showing 1–24 of 30 images');
    expect(cells(el)[0]?.getAttribute('aria-label')).toBe('img-1');
  });

  it('uses thumb when given and the original otherwise', async () => {
    const el = await mount({ items: [{ src: 'https://x.com/a.jpg', thumb: 'https://x.com/a-s.jpg' }, 'https://x.com/b.jpg'] });
    const srcs = [...el.querySelectorAll<HTMLImageElement>('.kz-cell__img')].map((i) => i.getAttribute('src'));
    expect(srcs).toEqual(['https://x.com/a-s.jpg', 'https://x.com/b.jpg']);
  });

  it('never renders unsafe URLs', async () => {
    const el = await mount({ items: ['javascript:alert(1)', 'https://x.com/ok.jpg'] });
    expect(cells(el)).toHaveLength(1);
    expect(el.innerHTML).not.toContain('javascript:');
  });

  it('lazy-loads images after the first row', async () => {
    const el = await mount();
    const imgs = [...el.querySelectorAll<HTMLImageElement>('.kz-cell__img')];
    expect(imgs[0]?.getAttribute('loading')).toBe('eager');
    expect(imgs[10]?.getAttribute('loading')).toBe('lazy');
  });

  it('goes to the next page and fires kanoza-page-change', async () => {
    const el = await mount();
    const changed = vi.fn();
    el.addEventListener('kanoza-page-change', (e) => changed((e as CustomEvent).detail));
    el.querySelector<HTMLButtonElement>('.kz-pager .page-item:last-child .page-link')?.click();
    await vi.waitFor(() => expect(cells(el)).toHaveLength(6));
    expect(changed).toHaveBeenCalledWith({ page: 2 });
    expect(count(el)).toBe('Showing 25–30 of 30 images');
    expect(el.querySelector('.page-item:last-child')?.classList.contains('disabled')).toBe(true);
  });

  it('hides the pager when there is one page', async () => {
    const el = await mount({ items: urls.slice(0, 5) });
    expect(el.querySelector('.kz-pager')).toBeNull();
  });

  it('filters by search after a short delay', async () => {
    const el = await mount();
    vi.useFakeTimers();
    const input = el.querySelector<HTMLInputElement>('.kz-search')!;
    input.value = 'img-3';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(300);
    vi.useRealTimers();
    await vi.waitFor(() => expect(count(el)).toBe('Showing 1–2 of 2 images')); // img-3, img-30
  });

  it('fires kanoza-select with the item and index', async () => {
    const el = await mount();
    const selected = vi.fn();
    el.addEventListener('kanoza-select', (e) => selected((e as CustomEvent).detail));
    cells(el)[2]?.click();
    expect(selected).toHaveBeenCalledOnce();
    expect(selected.mock.calls[0]?.[0]).toMatchObject({ index: 2, item: { title: 'img-3' } });
  });

  it('moves focus with arrow keys using a roving tabindex', async () => {
    const el = await mount();
    expect(cells(el).map((c) => c.tabIndex).filter((i) => i === 0)).toHaveLength(1);
    const grid = el.querySelector('.kz-grid')!;
    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await el.updateComplete;
    expect(cells(el)[1]?.tabIndex).toBe(0);
    expect(cells(el)[0]?.tabIndex).toBe(-1);
    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await el.updateComplete;
    expect(cells(el)[23]?.tabIndex).toBe(0);
    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await el.updateComplete;
    expect(cells(el)[0]?.tabIndex).toBe(0);
  });

  it('density buttons set data-density and aria-pressed', async () => {
    const el = await mount();
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('.kz-density .kz-tool')];
    buttons[2]?.click();
    await el.updateComplete;
    expect(el.getAttribute('data-density')).toBe('lg');
    expect(buttons[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false');
  });

  it('sets a fixed column count', async () => {
    const el = await mount({ columns: '4' });
    const grid = el.querySelector<HTMLElement>('.kz-grid')!;
    expect(grid.getAttribute('data-columns')).toBe('4');
    expect(grid.getAttribute('style')).toContain('--kz-columns:4');
  });

  it('applies the theme attribute', async () => {
    const el = await mount({ theme: 'dark' });
    expect(el.getAttribute('data-bs-theme')).toBe('dark');
    el.theme = undefined;
    await el.updateComplete;
    expect(el.hasAttribute('data-bs-theme')).toBe(false);
  });

  it('hides the count when show-count is false', async () => {
    const el = await mount({ showCount: false });
    expect(el.querySelector('.kz-count')).toBeNull();
  });

  it('shows the empty state', async () => {
    const el = await mount({ items: [] });
    expect(el.querySelector('.kz-state')?.textContent).toContain('No images here');
  });

  it('shows an error with retry and fires kanoza-error', async () => {
    const failing = { list: () => Promise.reject(new Error('blocked')) };
    const el = document.createElement('kanoza-image-library');
    const errored = vi.fn();
    el.addEventListener('kanoza-error', (e) => errored((e as CustomEvent).detail));
    el.provider = failing;
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')).not.toBeNull());
    expect(errored).toHaveBeenCalledWith({ code: 'LIST_FAILED', message: 'blocked' });
    expect(el.querySelector('[role="alert"] button')?.textContent).toContain('Try again');
  });

  it('reloads when items change', async () => {
    const el = await mount();
    el.items = urls.slice(0, 3);
    await vi.waitFor(() => expect(cells(el)).toHaveLength(3));
  });

  it('translates text through labels', async () => {
    const el = await mount({ labels: { search: 'Rechercher' } });
    expect(el.querySelector('.kz-search')?.getAttribute('aria-label')).toBe('Rechercher');
  });

  describe('layout="carousel"', () => {
    const viewer = (el: Element): HTMLElement | null => el.querySelector('kanoza-image-viewer');

    it('shows the carousel on the page instead of the grid', async () => {
      const el = await mount({ layout: 'carousel' });
      await vi.waitFor(() => expect(el.querySelector('dialog[data-inline]')).not.toBeNull());
      expect(el.querySelector('.kz-grid')).toBeNull();
      const dialog = el.querySelector('dialog') as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      expect(dialog.dataset.layout).toBe('carousel');
      expect(el.querySelectorAll('.kz-strip__thumb')).toHaveLength(24);
      expect(el.querySelector('[data-tool="close"]')).toBeNull();
    });

    it('stays open on Escape and on close()', async () => {
      const el = await mount({ layout: 'carousel' });
      await vi.waitFor(() => expect(el.querySelector('dialog[data-inline]')).not.toBeNull());
      el.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      el.close();
      await el.updateComplete;
      expect((el.querySelector('dialog') as HTMLDialogElement).open).toBe(true);
    });

    it('starts on the first image of the next page', async () => {
      const el = await mount({ layout: 'carousel' });
      await vi.waitFor(() => expect(viewer(el)).not.toBeNull());
      await el.goToPage(2);
      await vi.waitFor(() => expect(el.querySelector('.kz-viewer__title')?.textContent).toBe('img-25'));
    });

    it('switches back to the grid', async () => {
      const el = await mount({ layout: 'carousel' });
      await vi.waitFor(() => expect(viewer(el)).not.toBeNull());
      el.layout = 'grid';
      await vi.waitFor(() => expect(cells(el)).toHaveLength(24));
      expect(viewer(el)).toBeNull();
    });
  });
});
