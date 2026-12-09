import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Fetcher } from '../src/providers/cloud-http.js';
import { S3Provider } from '../src/providers/s3-provider.js';
import type { ImageItem, ImageQuery } from '../src/types.js';
import { S3_URL, mockFetch, replying } from './support/mock-fetch.js';

const query = (extra: Partial<ImageQuery> = {}): ImageQuery => ({ folder: '', page: 1, pageSize: 24, ...extra });
const fixture = (name: string): string => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

describe('S3Provider', () => {
  it('lists images and folders for the root', async () => {
    const { fetcher } = mockFetch();
    const page = await new S3Provider({ endpoint: S3_URL, fetcher }).list(query());
    expect(page.items.map((i) => i.id)).toEqual(['cover.svg']); // notes.txt is not an image
    expect(page.folders.map((f) => f.id)).toEqual(['city/', 'nature/', 'people/']);
    expect(page.folders[0]).toEqual({ id: 'city/', name: 'city' });
    expect(page.nextCursor).toBeUndefined();
    expect(page.totalCount).toBeUndefined(); // S3 cannot say
  });

  it('describes each image from the listing', async () => {
    const { fetcher } = mockFetch();
    const [item] = (await new S3Provider({ endpoint: S3_URL, fetcher }).list(query())).items;
    expect(item).toMatchObject({
      id: 'cover.svg',
      title: 'cover',
      src: 'http://mock/s3/cover.svg',
      modifiedAt: '2026-03-14T09:30:00.000Z',
      metadata: { storageClass: 'STANDARD' },
    });
    expect(item?.sizeBytes).toBeGreaterThan(0);
    expect(item?.metadata?.etag).toMatch(/^[0-9a-f]+$/); // quotes stripped
  });

  it('asks S3 for a delimited, prefixed, size-limited listing', async () => {
    const { fetcher, calls } = mockFetch();
    await new S3Provider({ endpoint: `${S3_URL}/`, fetcher }).list(query({ folder: 'nature', pageSize: 5 }));
    const url = new URL(calls[0] ?? '');
    expect(url.pathname).toBe('/s3/');
    expect(Object.fromEntries(url.searchParams)).toEqual({ 'list-type': '2', delimiter: '/', 'max-keys': '5', prefix: 'nature/' });
  });

  it('pages through a folder by continuation token, once each, in order', async () => {
    const { fetcher } = mockFetch();
    const provider = new S3Provider({ endpoint: S3_URL, fetcher });
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const page = await provider.list(query({ folder: 'nature/', pageSize: 5, cursor }));
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor && pages < 10);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(12);
    expect(new Set(seen).size).toBe(12);
    expect(seen).toEqual([...seen].sort());
    expect(seen.every((key) => key.startsWith('nature/') && !key.includes('/raw/'))).toBe(true);
  });

  it('keeps listing past non-image keys to fill the page', async () => {
    const { fetcher, calls } = mockFetch();
    // nature/ has data.json between images; people/ has a placeholder key. Ask for a full page.
    const page = await new S3Provider({ endpoint: S3_URL, fetcher }).list(query({ folder: 'nature/', pageSize: 13 }));
    expect(page.items).toHaveLength(12);
    expect(page.folders.map((f) => f.id)).toEqual(['nature/raw/']);
    expect(page.nextCursor).toBeUndefined();
    expect(calls.length).toBeGreaterThan(1); // had to ask again after the skipped key
  });

  it('filters by name for search, across the folder', async () => {
    const { fetcher } = mockFetch();
    const page = await new S3Provider({ endpoint: S3_URL, fetcher }).list(query({ folder: 'city/', q: 'HARBOR' }));
    expect(page.items.map((i) => i.id)).toEqual(['city/harbor-lights.svg']);
  });

  it('honours a custom image-types list', async () => {
    const { fetcher } = mockFetch();
    const page = await new S3Provider({ endpoint: S3_URL, fetcher, imageTypes: 'txt' }).list(query());
    expect(page.items.map((i) => i.id)).toEqual(['notes.txt']); // the app decides what an image is
  });

  it('serves images from the public base URL when given', async () => {
    const { fetcher } = mockFetch();
    const page = await new S3Provider({ endpoint: S3_URL, publicBaseUrl: 'https://cdn.example.com/', fetcher }).list(query());
    expect(page.items[0]?.src).toBe('https://cdn.example.com/cover.svg');
  });

  it('percent-encodes keys, keeping slashes', async () => {
    const provider = new S3Provider({ endpoint: 'https://b.s3.amazonaws.com', fetcher: replying(fixture('s3-list-page1.xml')) });
    const page = await provider.list(query({ folder: '2024/', pageSize: 2 }));
    expect(page.items.map((i) => i.src)).toEqual([
      'https://b.s3.amazonaws.com/2024/beach%20%26%20sun%20%231.JPG',
      'https://b.s3.amazonaws.com/2024/caf%C3%A9.webp',
    ]);
  });

  it('reads a recorded AWS response: namespace, entities, token, storage class', async () => {
    // Fixture asked for 4 keys, so the provider keeps going with the token: serve page 1 then an end marker.
    const bodies = [fixture('s3-list-page1.xml'), '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><IsTruncated>false</IsTruncated></ListBucketResult>'];
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      return new Response(bodies.shift() ?? '', { status: 200 });
    };
    const page = await new S3Provider({ endpoint: 'https://b.s3.amazonaws.com', fetcher }).list(query({ folder: '2024/', pageSize: 4 }));
    expect(page.items[0]).toMatchObject({ id: '2024/beach & sun #1.JPG', title: 'beach & sun #1', sizeBytes: 2048576, metadata: { storageClass: 'STANDARD_IA', etag: '9b2cf535f27731c974343645a3985328' } });
    expect(page.folders).toEqual([{ id: '2024/hiking/', name: 'hiking' }]);
    expect(new URL(urls[1] ?? '').searchParams.get('continuation-token')).toBe('1ueGcxLPRx1Tr/XYExHnhbYLgveDs2J/wm36Hy4vbOwM=');
  });

  describe('private buckets', () => {
    it('uses the app\'s resolver for image URLs, and keeps their expiry', async () => {
      const { fetcher } = mockFetch();
      const urlResolver = vi.fn(async (key: string) => ({ src: `https://signed.example.com/${key}?sig=1`, expiresAt: '2030-01-01T00:00:00.000Z' }));
      const [item] = (await new S3Provider({ endpoint: S3_URL, fetcher, urlResolver }).list(query())).items;
      expect(urlResolver).toHaveBeenCalledWith('cover.svg');
      expect(item).toMatchObject({ src: 'https://signed.example.com/cover.svg?sig=1', expiresAt: '2030-01-01T00:00:00.000Z' });
    });

    it('accepts a resolver that returns a plain string', async () => {
      const { fetcher } = mockFetch();
      const [item] = (await new S3Provider({ endpoint: S3_URL, fetcher, urlResolver: (key) => `https://s/${key}` }).list(query())).items;
      expect(item?.src).toBe('https://s/cover.svg');
      expect(item?.expiresAt).toBeUndefined();
    });

    it('drops an image whose resolved URL is not safe', async () => {
      const { fetcher } = mockFetch();
      const page = await new S3Provider({ endpoint: S3_URL, fetcher, urlResolver: () => 'javascript:alert(1)' }).list(query());
      expect(page.items).toEqual([]);
    });

    it('signs the listing URL through listUrlResolver', async () => {
      const { fetcher, calls } = mockFetch();
      const listUrlResolver = vi.fn((url: string) => `${url}&X-Amz-Signature=abc`);
      await new S3Provider({ endpoint: S3_URL, fetcher, listUrlResolver }).list(query());
      expect(listUrlResolver).toHaveBeenCalledOnce();
      expect(calls[0]).toContain('X-Amz-Signature=abc');
    });

    it('refreshes one image through the resolver', async () => {
      const { fetcher } = mockFetch();
      let n = 0;
      const provider = new S3Provider({ endpoint: S3_URL, fetcher, urlResolver: (key) => ({ src: `https://s/${key}?v=${++n}`, expiresAt: '2031-01-01T00:00:00.000Z' }) });
      const fresh: ImageItem = await provider.refresh('a/b.png');
      expect(fresh).toMatchObject({ id: 'a/b.png', title: 'b', src: 'https://s/a/b.png?v=1', expiresAt: '2031-01-01T00:00:00.000Z' });
    });
  });

  describe('failures', () => {
    const list = (fetcher: Fetcher, signal?: AbortSignal) =>
      new S3Provider({ endpoint: S3_URL, fetcher }).list(query({ signal }));

    it('reports CORS when the request cannot be made', async () => {
      await expect(list(async () => Promise.reject(new TypeError('Failed to fetch')))).rejects.toMatchObject({ name: 'ImageLibraryError', code: 'CORS' });
    });

    it('reports ABORTED when the caller cancelled', async () => {
      const controller = new AbortController();
      controller.abort();
      await expect(list(async () => Promise.reject(new DOMException('x', 'AbortError')), controller.signal)).rejects.toMatchObject({ code: 'ABORTED' });
    });

    it('reports EXPIRED for an expired presigned URL', async () => {
      const body = '<Error><Code>AccessDenied</Code><Message>Request has expired</Message></Error>';
      await expect(list(replying(body, 403))).rejects.toMatchObject({ code: 'EXPIRED' });
      await expect(list(replying('<Error><Code>ExpiredToken</Code></Error>', 400))).rejects.toMatchObject({ code: 'EXPIRED' });
    });

    it('reports LIST_FAILED for other HTTP errors, without echoing the body', async () => {
      const error = await list(replying('<Error><Code>AccessDenied</Code><Message>secret detail</Message></Error>', 403)).catch((e: Error) => e);
      expect(error).toMatchObject({ code: 'LIST_FAILED' });
      expect((error as Error).message).toBe('The storage endpoint answered 403.');
    });

    it('rejects malformed XML and non-listing documents', async () => {
      await expect(list(replying('<ListBucketResult><oops>'))).rejects.toMatchObject({ code: 'LIST_FAILED' });
      await expect(list(replying('<html><body>Login</body></html>'))).rejects.toMatchObject({ code: 'LIST_FAILED' });
    });
  });
});
