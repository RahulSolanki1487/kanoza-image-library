import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { isBrowserUnsupported } from '../src/core/format.js';
import type { FetchInit, Fetcher } from '../src/providers/cloud-http.js';
import { HttpImageProvider } from '../src/providers/http-provider.js';
import type { ImageQuery } from '../src/types.js';

const API = 'http://api.test/api/images';

interface Fixture {
  name: string;
  request: { path: string; query: Record<string, string> };
  response: { status: number; body: unknown };
  expect: {
    itemIds?: string[];
    folderIds?: string[];
    totalCount?: number;
    nextCursor?: string;
    itemId?: string;
    expiresAt?: string;
    errorCode?: string;
    message?: string;
  };
}

const dir = join(__dirname, '..', '..', '..', 'backend', 'contract-fixtures');
const fixtures: Fixture[] = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as Fixture);

const json = (body: unknown, status = 200): Response =>
  new Response(body === undefined || body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const replying = (body: unknown, status = 200): Fetcher => async () => json(body, status);
const query = (extra: Partial<ImageQuery> = {}): ImageQuery => ({ folder: '', page: 1, pageSize: 24, ...extra });

describe('contract fixtures', () => {
  it('finds the shared fixtures', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(10);
  });

  for (const fixture of fixtures) {
    it(`replays ${fixture.name}`, async () => {
      const asked: string[] = [];
      const fetcher: Fetcher = async (url) => {
        asked.push(url);
        return json(fixture.response.body, fixture.response.status);
      };
      const provider = new HttpImageProvider({ url: API, fetcher });
      const { query: q, path } = fixture.request;
      const expected = fixture.expect;

      if (path.endsWith('/item')) {
        const item = await provider.refresh(q.id ?? '');
        const url = new URL(asked[0] ?? '');
        expect(url.pathname).toBe('/api/images/item');
        expect(Object.fromEntries(url.searchParams)).toEqual({ id: q.id });
        expect(item.id).toBe(expected.itemId);
        expect(item.expiresAt).toBe(expected.expiresAt);
        return;
      }

      const run = provider.list({
        folder: q.path ?? '',
        page: Number(q.page),
        pageSize: Number(q.pageSize),
        ...(q.token ? { cursor: q.token } : {}),
        ...(q.q ? { q: q.q } : {}),
      });
      if (expected.errorCode) {
        await expect(run).rejects.toMatchObject({ name: 'ImageLibraryError', code: expected.errorCode, message: expected.message });
        return;
      }
      const page = await run;
      expect(Object.fromEntries(new URL(asked[0] ?? '').searchParams)).toEqual(q); // exactly the documented query
      expect(page.items.map((i) => i.id)).toEqual(expected.itemIds);
      if (expected.folderIds) expect(page.folders.map((f) => f.id)).toEqual(expected.folderIds);
      expect(page.totalCount).toBe(expected.totalCount);
      expect(page.nextCursor).toBe(expected.nextCursor);
      for (const item of page.items) expect(item.src).toMatch(/^http:\/\/api\.test\/api\/images\/file\?path=|^https:/); // relative src resolved
    });
  }
});

describe('HttpImageProvider', () => {
  it('resolves relative URLs against the endpoint, even on another origin', async () => {
    const provider = new HttpImageProvider({
      url: 'https://api.example.com/v1/images',
      fetcher: replying({ items: [{ id: 'a', src: '/files/a.jpg', thumb: 't/a.jpg' }] }),
    });
    const [item] = (await provider.list(query())).items;
    expect(item).toMatchObject({ src: 'https://api.example.com/files/a.jpg', thumb: 'https://api.example.com/v1/t/a.jpg' });
  });

  it('keeps the endpoint\'s own query string', async () => {
    let seen = '';
    const fetcher: Fetcher = async (url) => ((seen = url), json({ items: [] }));
    await new HttpImageProvider({ url: `${API}?tenant=7`, fetcher }).list(query({ folder: 'a b', q: 'x&y' }));
    const url = new URL(seen);
    expect(url.searchParams.get('tenant')).toBe('7');
    expect(url.searchParams.get('path')).toBe('a b');
    expect(url.searchParams.get('q')).toBe('x&y');
  });

  it('sends no token or search when there are none', async () => {
    let seen = '';
    const fetcher: Fetcher = async (url) => ((seen = url), json({ items: [] }));
    await new HttpImageProvider({ url: API, fetcher }).list(query());
    expect([...new URL(seen).searchParams.keys()]).toEqual(['path', 'page', 'pageSize']);
  });

  it('uses the resolved URL on refresh when the endpoint has a trailing slash', async () => {
    let seen = '';
    const fetcher: Fetcher = async (url) => ((seen = url), json({ id: 'x', src: 'https://s/x.jpg' }));
    await new HttpImageProvider({ url: `${API}/`, fetcher }).refresh('x y');
    expect(seen).toBe('http://api.test/api/images/item?id=x+y');
  });

  describe('authentication', () => {
    it('sends cookies only when asked', async () => {
      const inits: (FetchInit | undefined)[] = [];
      const fetcher: Fetcher = async (_url, init) => (inits.push(init), json({ items: [] }));
      await new HttpImageProvider({ url: API, fetcher }).list(query());
      await new HttpImageProvider({ url: API, fetcher, withCredentials: true }).list(query());
      expect(inits[0]?.credentials).toBeUndefined();
      expect(inits[1]?.credentials).toBe('include');
    });

    it('asks requestHeaders for every request, with the URL, so tokens can rotate', async () => {
      const inits: (FetchInit | undefined)[] = [];
      const fetcher: Fetcher = async (_url, init) => (inits.push(init), json({ items: [], id: 'a', src: 'https://s/a.jpg' }));
      let n = 0;
      const requestHeaders = vi.fn(async (url: string) => (void url, { Authorization: `Bearer t${++n}` }));
      const provider = new HttpImageProvider({ url: API, fetcher, requestHeaders });
      await provider.list(query());
      await provider.refresh('a');
      expect(inits.map((i) => i?.headers?.Authorization)).toEqual(['Bearer t1', 'Bearer t2']);
      expect(requestHeaders.mock.calls[0]?.[0]).toContain('/api/images?');
    });
  });

  describe('untrusted responses', () => {
    const items = async (raw: unknown[]) =>
      (await new HttpImageProvider({ url: API, fetcher: replying({ items: raw }) }).list(query())).items;

    it('drops items with unsafe or missing URLs', async () => {
      const result = await items([
        { id: 'js', src: 'javascript:alert(1)' },
        { id: 'html', src: 'data:text/html,<script>' },
        { id: 'file', src: 'file:///etc/passwd' },
        { id: 'none' },
        { id: 'num', src: 7 },
        null,
        'string',
        { id: 'badthumb', src: '/a.jpg', thumb: 'javascript:1' },
        { id: 'ok', src: '/ok.jpg' },
        { id: 'img', src: 'data:image/png;base64,AAAA' },
      ]);
      expect(result.map((i) => i.id)).toEqual(['ok', 'img']);
    });

    it('copies only known fields and checks their types', async () => {
      const [item] = await items([
        {
          id: 'a', src: '/a.jpg', title: 'A', width: 800, height: '600', sizeBytes: -5, modifiedAt: '2026-01-01T00:00:00Z',
          metadata: { camera: 'X', iso: 100, nested: { a: 1 } }, evil: '<img onerror=x>', __proto__: { polluted: true },
        },
      ]);
      expect(item).toEqual({
        id: 'a', src: 'http://api.test/a.jpg', title: 'A', width: 800, modifiedAt: '2026-01-01T00:00:00Z', metadata: { camera: 'X' },
      });
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('accepts only plain CSS colours as placeholders', async () => {
      const result = await items([
        { id: 'a', src: '/a.jpg', placeholder: '#1a2b3c' },
        { id: 'b', src: '/b.jpg', placeholder: 'rgb(10, 20 ,30)' },
        { id: 'c', src: '/c.jpg', placeholder: 'url(https://tracker/x.gif)' },
        { id: 'd', src: '/d.jpg', placeholder: 'red;background:url(x)' },
      ]);
      expect(result.map((i) => i.placeholder)).toEqual(['#1a2b3c', 'rgb(10, 20 ,30)', undefined, undefined]);
    });

    it('fills id and title from the URL, and removes duplicate ids', async () => {
      const result = await items([{ src: '/pics/sun%20set.jpg' }, { id: 'same', src: '/1.jpg' }, { id: 'same', src: '/2.jpg' }]);
      expect(result.map((i) => [i.id, i.title])).toEqual([['http://api.test/pics/sun%20set.jpg', 'sun set'], ['same', '1']]);
    });

    it('skips malformed folders and ignores a bad total', async () => {
      const page = await new HttpImageProvider({
        url: API,
        fetcher: replying({ items: [], folders: [{ id: 'a/', name: 'a', count: 2 }, { id: 5 }, null, { id: 'b/' }], totalCount: 'many', nextToken: '' }),
      }).list(query());
      expect(page.folders).toEqual([{ id: 'a/', name: 'a', count: 2 }, { id: 'b/', name: 'b/' }]);
      expect(page.totalCount).toBeUndefined();
      expect(page.nextCursor).toBeUndefined();
    });

    it('rejects responses that are not a list', async () => {
      for (const body of [[], 'ok', { items: 'no' }, { folders: [] }, 42]) {
        await expect(new HttpImageProvider({ url: API, fetcher: replying(body) }).list(query())).rejects.toMatchObject({ code: 'LIST_FAILED' });
      }
      await expect(new HttpImageProvider({ url: API, fetcher: async () => new Response('<html>', { status: 200 }) }).list(query())).rejects.toMatchObject({ code: 'LIST_FAILED' });
    });

    it('shortens a long server message and ignores non-string ones', async () => {
      const long = await new HttpImageProvider({ url: API, fetcher: replying({ error: 'x'.repeat(500) }, 500) }).list(query()).catch((e: Error) => e);
      expect((long as Error).message).toHaveLength(200);
      const odd = await new HttpImageProvider({ url: API, fetcher: replying({ error: { trace: 'stack' } }, 500) }).list(query()).catch((e: Error) => e);
      expect((odd as Error).message).toBe('The server answered 500.');
    });

    it('fails a refresh that returns something unusable', async () => {
      await expect(new HttpImageProvider({ url: API, fetcher: replying({ id: 'a', src: 'javascript:1' }) }).refresh('a')).rejects.toMatchObject({ code: 'LIST_FAILED' });
    });
  });

  describe('transport', () => {
    it('reports CORS when the request cannot be made', async () => {
      const provider = new HttpImageProvider({ url: API, fetcher: () => Promise.reject(new TypeError('Failed to fetch')) });
      await expect(provider.list(query())).rejects.toMatchObject({ code: 'CORS' });
    });

    it('reports ABORTED when cancelled', async () => {
      const controller = new AbortController();
      controller.abort();
      const provider = new HttpImageProvider({ url: API, fetcher: () => Promise.reject(new DOMException('x', 'AbortError')) });
      await expect(provider.list(query({ signal: controller.signal }))).rejects.toMatchObject({ code: 'ABORTED' });
    });
  });
});

describe('isBrowserUnsupported', () => {
  const check = (src: string, contentType?: string) => isBrowserUnsupported({ src, contentType });

  it('recognises HEIC, TIFF and RAW by content type or by name', () => {
    expect(check('/f?path=a', 'image/heic')).toBe(true);
    expect(check('/f?path=a', 'image/TIFF')).toBe(true);
    expect(check('https://x/IMG_1.HEIC?sig=1')).toBe(true);
    expect(check('https://x/scan.tif#page=2')).toBe(true);
    expect(check('https://x/a.cr3')).toBe(true);
  });

  it('leaves normal formats alone', () => {
    expect(check('https://x/a.jpg', 'image/jpeg')).toBe(false);
    expect(check('https://x/a.png')).toBe(false);
    expect(check('https://x/heic')).toBe(false);
    expect(check('https://x.heic/photo')).toBe(false);
  });
});
