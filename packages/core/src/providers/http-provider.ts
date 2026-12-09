import { isAllowedImageUrl, titleFromUrl } from '../core/url.js';
import { ImageLibraryError } from '../errors.js';
import type { FolderItem, ImageItem, ImagePage, ImageProvider, ImageQuery } from '../types.js';
import { defaultFetcher, request, type Fetcher } from './cloud-http.js';

export interface HttpProviderOptions {
  /** List endpoint, e.g. `https://api.example.com/api/images` (see docs/contract.md). */
  url: string;
  /** Send cookies with cross-origin requests. */
  withCredentials?: boolean | undefined;
  /** Headers for each request (a bearer token, say). Called every time, so tokens can rotate. */
  requestHeaders?: ((url: string) => Record<string, string> | Promise<Record<string, string>>) | undefined;
  fetcher?: Fetcher | undefined;
}

const MAX_ERROR_TEXT = 200;
const COLOUR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([0-9\s,.%/]+\))$/i;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const count = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined);

/** Reads an image list from any server that follows docs/contract.md: local disk, a database, your own signing proxy. */
export class HttpImageProvider implements ImageProvider {
  private readonly base: URL;
  private readonly fetcher: Fetcher;

  constructor(private readonly options: HttpProviderOptions) {
    this.base = new URL(options.url, globalThis.location?.href);
    this.fetcher = options.fetcher ?? defaultFetcher;
  }

  async list(query: ImageQuery): Promise<ImagePage> {
    const url = new URL(this.base);
    url.searchParams.set('path', query.folder);
    url.searchParams.set('page', String(query.page));
    url.searchParams.set('pageSize', String(query.pageSize));
    if (query.cursor) url.searchParams.set('token', query.cursor);
    if (query.q) url.searchParams.set('q', query.q);
    const body = await this.get(url, query.signal);
    if (!isObject(body) || !Array.isArray(body.items)) {
      throw new ImageLibraryError('LIST_FAILED', 'The server did not return an image list.');
    }
    const seen = new Set<string>();
    const items = body.items.flatMap((raw): ImageItem[] => {
      const item = this.toItem(raw);
      if (!item || seen.has(item.id)) return [];
      seen.add(item.id);
      return [item];
    });
    const folders = (Array.isArray(body.folders) ? body.folders : []).flatMap((raw): FolderItem[] => {
      if (!isObject(raw)) return [];
      const id = typeof raw.id === 'string' ? raw.id : undefined;
      const name = text(raw.name) ?? id;
      const total = count(raw.count);
      return id === undefined || !name ? [] : [{ id, name, ...(total === undefined ? {} : { count: total }) }];
    });
    const total = count(body.totalCount);
    return {
      folders,
      items,
      page: query.page,
      pageSize: query.pageSize,
      nextCursor: text(body.nextToken),
      ...(total === undefined ? {} : { totalCount: total }),
    };
  }

  async refresh(id: string): Promise<ImageItem> {
    const url = new URL(this.base);
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/item`;
    url.search = '';
    url.searchParams.set('id', id);
    const item = this.toItem(await this.get(url));
    if (!item) throw new ImageLibraryError('LIST_FAILED', 'The server did not return the image.');
    return item;
  }

  private async get(url: URL, signal?: AbortSignal): Promise<unknown> {
    const headers = await this.options.requestHeaders?.(url.href);
    const response = await request(this.fetcher, url.href, {
      signal,
      ...(this.options.withCredentials ? { credentials: 'include' as const } : {}),
      ...(headers ? { headers } : {}),
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    if (response.ok) {
      if (body === undefined) throw new ImageLibraryError('LIST_FAILED', 'The server did not return JSON.');
      return body;
    }
    // The server's own message is shown as plain text, shortened; anything else gets a generic line.
    const reported = isObject(body) ? text(body.error)?.slice(0, MAX_ERROR_TEXT) : undefined;
    const expired = isObject(body) && body.code === 'EXPIRED';
    throw new ImageLibraryError(expired ? 'EXPIRED' : 'LIST_FAILED', reported ?? `The server answered ${response.status}.`);
  }

  /** Copies only known fields, checks their types, and resolves relative URLs against the API address. */
  private toItem(raw: unknown): ImageItem | undefined {
    if (!isObject(raw)) return undefined;
    const src = this.resolve(raw.src);
    if (!src) return undefined;
    const thumbRaw = raw.thumb;
    const thumb = thumbRaw === undefined || thumbRaw === null ? undefined : this.resolve(thumbRaw);
    if (thumbRaw !== undefined && thumbRaw !== null && !thumb) return undefined;
    const metadata = isObject(raw.metadata)
      ? Object.fromEntries(Object.entries(raw.metadata).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined;
    const optional = {
      thumb,
      srcset: text(raw.srcset),
      width: count(raw.width),
      height: count(raw.height),
      alt: text(raw.alt),
      sizeBytes: count(raw.sizeBytes),
      takenAt: text(raw.takenAt),
      modifiedAt: text(raw.modifiedAt),
      contentType: text(raw.contentType),
      expiresAt: text(raw.expiresAt),
      placeholder: typeof raw.placeholder === 'string' && COLOUR.test(raw.placeholder) ? raw.placeholder : undefined,
      metadata,
    };
    return {
      id: text(raw.id) ?? src,
      src,
      title: text(raw.title) ?? titleFromUrl(src),
      ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
    };
  }

  private resolve(value: unknown): string | undefined {
    const raw = text(value);
    if (!raw) return undefined;
    let absolute: string;
    try {
      absolute = new URL(raw, this.base).href;
    } catch {
      return undefined;
    }
    return isAllowedImageUrl(absolute) ? absolute : undefined;
  }
}
