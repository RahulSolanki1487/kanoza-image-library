import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Fetcher } from '../src/providers/cloud-http.js';
import { AzureBlobProvider } from '../src/providers/azure-provider.js';
import type { ImageQuery } from '../src/types.js';
import { AZURE_URL, SAS, mockFetch, replying } from './support/mock-fetch.js';

const query = (extra: Partial<ImageQuery> = {}): ImageQuery => ({ folder: '', page: 1, pageSize: 24, ...extra });
const fixture = (name: string): string => readFileSync(join(__dirname, 'fixtures', name), 'utf8');
const make = (fetcher: Fetcher, extra: Partial<ConstructorParameters<typeof AzureBlobProvider>[0]> = {}) =>
  new AzureBlobProvider({ containerUrl: AZURE_URL, sasToken: SAS, fetcher, ...extra });

describe('AzureBlobProvider', () => {
  it('lists images and folders for the root', async () => {
    const { fetcher } = mockFetch();
    const page = await make(fetcher).list(query());
    expect(page.items.map((i) => i.id)).toEqual(['cover.svg']);
    expect(page.folders.map((f) => f.id)).toEqual(['city/', 'nature/', 'people/']);
    expect(page.totalCount).toBeUndefined();
  });

  it('describes each blob and appends the SAS to its URL', async () => {
    const { fetcher } = mockFetch();
    const [item] = (await make(fetcher).list(query())).items;
    expect(item).toMatchObject({
      id: 'cover.svg',
      title: 'cover',
      src: `http://mock/azure/images/cover.svg?${SAS}`,
      contentType: 'image/svg+xml',
      modifiedAt: '2026-03-14T09:30:00.000Z',
      metadata: { accessTier: 'Hot' },
      expiresAt: '2099-01-01T00:00:00.000Z', // read from the token's `se`
    });
    expect(item?.sizeBytes).toBeGreaterThan(0);
  });

  it('asks for a delimited, prefixed, size-limited listing with the SAS', async () => {
    const { fetcher, calls } = mockFetch();
    await make(fetcher).list(query({ folder: 'nature', pageSize: 7 }));
    const url = new URL(calls[0] ?? '');
    expect(url.pathname).toBe('/azure/images');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      restype: 'container', comp: 'list', delimiter: '/', maxresults: '7', prefix: 'nature/', sig: 'abc',
    });
  });

  it('pages by marker, once each, in order', async () => {
    const { fetcher } = mockFetch();
    const provider = make(fetcher);
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await provider.list(query({ folder: 'nature/', pageSize: 5, cursor }));
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor && pages < 10);
    expect(seen).toHaveLength(12);
    expect(new Set(seen).size).toBe(12);
  });

  it('keeps listing past non-image blobs to fill the page, and searches by name', async () => {
    const { fetcher } = mockFetch();
    const full = await make(fetcher).list(query({ folder: 'nature/', pageSize: 13 }));
    expect(full.items).toHaveLength(12);
    expect(full.folders.map((f) => f.id)).toEqual(['nature/raw/']);
    const found = await make(fetcher).list(query({ folder: 'city/', q: 'harbor' }));
    expect(found.items.map((i) => i.id)).toEqual(['city/harbor-lights.svg']);
  });

  it('works on a public container with no SAS', async () => {
    const { fetcher, calls } = mockFetch();
    const provider = new AzureBlobProvider({ containerUrl: AZURE_URL, fetcher });
    await expect(provider.list(query())).rejects.toMatchObject({ code: 'LIST_FAILED' }); // the mock requires a SAS
    expect(calls[0]).not.toContain('&sig');
    const open = new AzureBlobProvider({ containerUrl: AZURE_URL, fetcher: replying(fixture('azure-list.xml')) });
    const [item] = (await open.list(query({ folder: 'trips/', pageSize: 1 }))).items;
    expect(item?.src).toBe('http://mock/azure/images/trips/lake%20view.png'); // no "?" without a token
    expect(item?.expiresAt).toBeUndefined();
  });

  it('accepts a container SAS URL as the container URL', async () => {
    const { fetcher } = mockFetch();
    const provider = new AzureBlobProvider({ containerUrl: `${AZURE_URL}?${SAS}`, fetcher });
    const [item] = (await provider.list(query())).items;
    expect(item?.src).toBe(`http://mock/azure/images/cover.svg?${SAS}`);
  });

  it('takes a SAS with a leading question mark', async () => {
    const { fetcher } = mockFetch();
    const [item] = (await make(fetcher, { sasToken: `?${SAS}` }).list(query())).items;
    expect(item?.src).toBe(`http://mock/azure/images/cover.svg?${SAS}`);
  });

  it('reads a recorded Azure response: blobs, prefixes, marker, properties', async () => {
    const page = await make(replying(fixture('azure-list.xml')), { sasToken: '' }).list(query({ folder: 'trips/', pageSize: 1 }));
    expect(page.items).toEqual([
      expect.objectContaining({
        id: 'trips/lake view.png',
        title: 'lake view',
        sizeBytes: 4096,
        contentType: 'image/png',
        modifiedAt: '2024-07-02T10:15:30.000Z',
        metadata: { accessTier: 'Cool', etag: '0x8DC9A1B2C3D4E5F' },
      }),
    ]);
    expect(page.folders).toEqual([{ id: 'trips/2023/', name: '2023' }]);
    expect(page.nextCursor).toMatch(/^2!92!/);
  });

  describe('expiring SAS', () => {
    it('fetches a fresh token from a function for each listing and refresh', async () => {
      const { fetcher } = mockFetch();
      let n = 0;
      const sasToken = vi.fn(() => `sv=1&sp=rl&se=2099-01-0${++n}T00:00:00Z&sig=s${n}`);
      const provider = make(fetcher, { sasToken });
      const [item] = (await provider.list(query())).items;
      expect(item?.src).toContain('sig=s1');
      const fresh = await provider.refresh('cover.svg');
      expect(fresh).toMatchObject({ id: 'cover.svg', title: 'cover', expiresAt: '2099-01-02T00:00:00.000Z' });
      expect(fresh.src).toContain('sig=s2');
    });

    it('reports EXPIRED when the token has run out', async () => {
      const { fetcher } = mockFetch({ now: () => Date.parse('2100-01-01T00:00:00Z') });
      await expect(make(fetcher).list(query())).rejects.toMatchObject({ code: 'EXPIRED' });
    });
  });

  describe('failures', () => {
    it('reports CORS when the request cannot be made', async () => {
      await expect(make(async () => Promise.reject(new TypeError('Failed to fetch'))).list(query())).rejects.toMatchObject({ code: 'CORS' });
    });

    it('reports LIST_FAILED without echoing the body', async () => {
      const error = await make(replying('<Error><Code>AuthorizationFailure</Code><Message>secret</Message></Error>', 403)).list(query()).catch((e: Error) => e);
      expect(error).toMatchObject({ code: 'LIST_FAILED' });
      expect((error as Error).message).not.toContain('secret');
    });

    it('rejects documents that are not container listings', async () => {
      await expect(make(replying('<ListBucketResult/>')).list(query())).rejects.toMatchObject({ code: 'LIST_FAILED' });
    });
  });
});
