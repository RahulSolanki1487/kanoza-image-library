import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/define.js';
import type { KanozaImageLibrary } from '../src/index.js';
import type { ImageProvider } from '../src/types.js';
import type { FetchInit } from '../src/providers/cloud-http.js';
import { AZURE_URL, S3_URL, SAS, mockFetch } from './support/mock-fetch.js';

async function mount(props: Record<string, unknown>): Promise<KanozaImageLibrary> {
  const el = document.createElement('kanoza-image-library');
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

const cells = (el: Element): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.kz-cell')];
const folders = (el: Element): string[] => [...el.querySelectorAll('.kz-folder')].map((f) => f.textContent?.replace(/\s+/g, ' ').trim() ?? '');
const waitForGrid = (el: Element) => vi.waitFor(() => expect(el.querySelector('.kz-grid, .kz-state')).not.toBeNull());
const titles = (el: Element): string[] => cells(el).map((c) => c.getAttribute('aria-label') ?? '');

let mock: ReturnType<typeof mockFetch>;

beforeEach(() => {
  mock = mockFetch();
  vi.stubGlobal('fetch', (url: string, init?: { signal?: AbortSignal }) => mock.fetcher(url, init));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('source="s3"', () => {
  it('browses a bucket: images, folders and folder navigation', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    expect(el.querySelector('img')?.getAttribute('src')).toBe('http://mock/s3/cover.svg');
    expect(folders(el)).toEqual(['city', 'nature', 'people']);
    (el.querySelectorAll('.kz-folder')[1] as HTMLElement).click();
    await vi.waitFor(() => expect(cells(el)).toHaveLength(12));
    expect(el.querySelector('.kz-breadcrumb')?.textContent).toContain('nature');
    expect(folders(el)).toEqual(['raw']);
  });

  it('starts inside a folder and shows the unknown total as "12+" style paging', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL, folder: 'nature/', pageSize: 5 });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(5));
    expect(el.querySelector('.kz-count')?.textContent).toContain('Showing 1–5');
    expect(el.querySelector('.kz-count')?.textContent).not.toContain(' of ');
    expect(el.querySelector('.pagination .page-link:not([disabled])')).not.toBeNull();
  });

  it('applies image-types', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL, imageTypes: 'txt' });
    await vi.waitFor(() => expect(titles(el)).toEqual(['notes']));
  });

  it('uses the app\'s urlResolver property', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL, urlResolver: (key: string) => `https://signed.example/${key}` });
    await vi.waitFor(() => expect(el.querySelector('img')?.getAttribute('src')).toBe('https://signed.example/cover.svg'));
  });

  it('shows a CORS problem as an error and event', async () => {
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    Object.assign(el, { source: 's3', endpoint: S3_URL });
    document.body.append(el);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toMatchObject({ code: 'CORS' });
    await waitForGrid(el);
    expect(el.querySelector('.kz-state')?.textContent).toMatch(/could not|unable|couldn/i);
  });
});

describe('source="azure"', () => {
  it('browses a container with a SAS token', async () => {
    const el = await mount({ source: 'azure', endpoint: AZURE_URL, sasToken: SAS });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    expect(el.querySelector('img')?.getAttribute('src')).toBe(`http://mock/azure/images/cover.svg?${SAS}`);
    expect(folders(el)).toEqual(['city', 'nature', 'people']);
  });

  it('reports an expired SAS', async () => {
    mock = mockFetch({ now: () => Date.parse('2100-01-01T00:00:00Z') });
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    Object.assign(el, { source: 'azure', endpoint: AZURE_URL, sasToken: SAS });
    document.body.append(el);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toMatchObject({ code: 'EXPIRED' });
  });
});

describe('source setup', () => {
  it('reports a missing endpoint instead of staying blank', async () => {
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    el.setAttribute('source', 's3');
    document.body.append(el);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect((errors[0] as { message: string }).message).toContain('endpoint');
  });

  it('reports an unknown source', async () => {
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    el.setAttribute('source', 'ftp');
    document.body.append(el);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
  });

  it('switches source when the attribute changes, ignoring a slow earlier one', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    el.setAttribute('source', 'azure');
    el.setAttribute('endpoint', AZURE_URL);
    el.setAttribute('sas-token', SAS);
    await vi.waitFor(() => expect(el.querySelector('img')?.getAttribute('src')).toContain('/azure/images/'));
  });

  it('adds thumbnails from thumb-template to any source', async () => {
    const el = await mount({ source: 's3', endpoint: S3_URL, thumbTemplate: '{base}/_thumbs/{key}.webp' });
    await vi.waitFor(() => expect(el.querySelector('img')?.getAttribute('src')).toBe('http://mock/s3/_thumbs/cover.svg.webp'));
  });
});

describe('expiring image URLs', () => {
  const signedProvider = (): { provider: ImageProvider; refreshed: string[] } => {
    const refreshed: string[] = [];
    const provider: ImageProvider = {
      list: async () => ({
        folders: [],
        items: [{ id: 'a', src: 'https://s/a?v=0', expiresAt: '2000-01-01T00:00:00.000Z', title: 'a' }],
        page: 1,
        pageSize: 24,
      }),
      refresh: async (id) => {
        refreshed.push(id);
        return { id, src: 'https://s/a?v=1', expiresAt: '2099-01-01T00:00:00.000Z' };
      },
    };
    return { provider, refreshed };
  };

  it('asks for fresh URLs when an image fails, and shows the new one', async () => {
    const { provider, refreshed } = signedProvider();
    const el = await mount({ provider });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    el.querySelector('img')?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(el.querySelector('img')?.getAttribute('src')).toBe('https://s/a?v=1'));
    expect(refreshed).toEqual(['a']);
    expect(el.querySelector('.kz-cell--broken')).toBeNull();
  });

  it('reports EXPIRED once when refreshing does not help', async () => {
    const provider: ImageProvider = {
      list: async () => ({ folders: [], items: [{ id: 'a', src: 'https://s/a', expiresAt: '2000-01-01T00:00:00.000Z' }], page: 1, pageSize: 24 }),
      refresh: async () => Promise.reject(new Error('no')),
    };
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    Object.assign(el, { provider });
    document.body.append(el);
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    el.querySelector('img')?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toMatchObject({ code: 'EXPIRED' });
    expect(el.querySelector('.kz-cell--broken')).not.toBeNull();
    el.querySelector('img')?.dispatchEvent(new Event('error')); // a second failure does not refresh again
    await el.updateComplete;
  });

  it('marks a plain broken image without any error event', async () => {
    const errors: unknown[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push(e));
    Object.assign(el, { items: ['https://x/a.jpg'] });
    document.body.append(el);
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    el.querySelector('img')?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(el.querySelector('.kz-cell--broken')).not.toBeNull());
    expect(errors).toHaveLength(0);
  });
});

describe('source="http"', () => {
  const API = 'http://mock/api/images';

  it('browses a server that follows the contract, with a known total', async () => {
    const el = await mount({ source: 'http', endpoint: API });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(2));
    expect(el.querySelector('img')?.getAttribute('src')).toBe('http://mock/api/images/file?path=cover.jpg'); // relative src resolved
    expect(folders(el)).toEqual(['city 1', 'nature 3']);
    expect(el.querySelector('.kz-count')?.textContent).toContain('Showing 1–2 of 2');
  });

  it('opens a folder, pages with page numbers and searches', async () => {
    const el = await mount({ source: 'http', endpoint: API, folder: 'nature', pageSize: 2 });
    await vi.waitFor(() => expect(titles(el)).toEqual(['aurora', 'canyon']));
    expect(el.querySelector('.kz-count')?.textContent).toContain('of 3');
    (el.querySelector('.pagination .page-item:last-child .page-link') as HTMLElement).click();
    await vi.waitFor(() => expect(titles(el)).toEqual(['dunes']));
    const search = el.querySelector('input[type="search"], .kz-search input') as HTMLInputElement;
    search.value = 'CAN';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(titles(el)).toEqual(['canyon']), { timeout: 2000 });
  });

  it('passes requestHeaders and with-credentials to the server', async () => {
    const seen: { headers?: Record<string, string> | undefined; credentials?: string | undefined }[] = [];
    vi.stubGlobal('fetch', (url: string, init?: FetchInit) => {
      seen.push({ headers: init?.headers, credentials: init?.credentials });
      return mock.fetcher(url, init);
    });
    const el = await mount({ source: 'http', endpoint: API, withCredentials: true, requestHeaders: () => ({ Authorization: 'Bearer abc' }) });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(2));
    expect(seen[0]).toEqual({ headers: { Authorization: 'Bearer abc' }, credentials: 'include' });
  });

  it('shows the server\'s own message for a missing folder', async () => {
    const errors: { code: string; message: string }[] = [];
    const el = document.createElement('kanoza-image-library');
    el.addEventListener('kanoza-error', (e) => errors.push((e as CustomEvent).detail));
    Object.assign(el, { source: 'http', endpoint: API, folder: 'missing' });
    document.body.append(el);
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(errors[0]).toEqual({ code: 'LIST_FAILED', message: 'Folder not found.' });
  });

  it('offers a download instead of a preview for HEIC in the viewer', async () => {
    const el = await mount({ source: 'http', endpoint: API, folder: 'nature/raw' });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(1));
    cells(el)[0]?.click();
    await vi.waitFor(() => expect(el.querySelector('kanoza-image-viewer img.kz-viewer__img')).not.toBeNull());
    el.querySelector('kanoza-image-viewer img.kz-viewer__img')?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(el.querySelector('.kz-viewer__error')).not.toBeNull());
    const message = el.querySelector('.kz-viewer__error')?.textContent ?? '';
    expect(message).toContain('Preview unavailable');
    expect(message).toContain("can't be previewed in the browser");
    expect(el.querySelector('.kz-viewer__error .kz-viewer__link')?.textContent?.trim()).toBe('Download');
  });

  it('keeps the generic message for ordinary failures', async () => {
    const el = await mount({ source: 'http', endpoint: API });
    await vi.waitFor(() => expect(cells(el)).toHaveLength(2));
    cells(el)[0]?.click();
    await vi.waitFor(() => expect(el.querySelector('kanoza-image-viewer img.kz-viewer__img')).not.toBeNull());
    el.querySelector('kanoza-image-viewer img.kz-viewer__img')?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(el.querySelector('.kz-viewer__error')).not.toBeNull());
    expect(el.querySelector('.kz-viewer__error')?.textContent).not.toContain("can't be previewed");
  });
});
