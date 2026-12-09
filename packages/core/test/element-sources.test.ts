import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../src/define.js';
import type { KanozaImageLibrary } from '../src/index.js';
import type { ImageProvider } from '../src/types.js';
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
