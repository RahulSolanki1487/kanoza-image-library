import { isAllowedImageUrl } from '../core/url.js';
import { ImageLibraryError } from '../errors.js';
import type { ImageItem, ImagePage, ImageProvider, ImageQuery, ResolvedUrl } from '../types.js';
import { encodeKey, getText, defaultFetcher, type Fetcher } from './cloud-http.js';
import {
  extensionFilter,
  fillPage,
  folderFromPrefix,
  normalizePrefix,
  titleFromKey,
  type Batch,
} from './cloud-listing.js';
import { childText, children, parseXml } from './cloud-xml.js';

export interface S3Options {
  /** Bucket URL: `https://bucket.s3.region.amazonaws.com`, or path style `http://localhost:9000/bucket`. */
  endpoint: string;
  /** Where images are served from, when it differs from the endpoint (a CDN, say). */
  publicBaseUrl?: string | undefined;
  /** File types to show, as a comma-separated list of extensions. */
  imageTypes?: string | undefined;
  /** Your own URL for a key, e.g. a presigned GET minted by your backend. */
  urlResolver?: ((key: string) => string | ResolvedUrl | Promise<string | ResolvedUrl>) | undefined;
  /** Signs a listing URL (presigned ListObjectsV2) when the bucket is not publicly listable. */
  listUrlResolver?: ((url: string) => string | Promise<string>) | undefined;
  fetcher?: Fetcher | undefined;
}

/** Lists a bucket through the ListObjectsV2 REST call: no SDK, no secrets. */
export class S3Provider implements ImageProvider {
  private readonly endpoint: string;
  private readonly base: string;
  private readonly isImage: (key: string) => boolean;
  private readonly fetcher: Fetcher;

  constructor(private readonly options: S3Options) {
    this.endpoint = options.endpoint.replace(/\/+$/, '');
    this.base = (options.publicBaseUrl ?? options.endpoint).replace(/\/+$/, '');
    this.isImage = extensionFilter(options.imageTypes);
    this.fetcher = options.fetcher ?? defaultFetcher;
  }

  async list(query: ImageQuery): Promise<ImagePage> {
    const prefix = normalizePrefix(query.folder);
    const needle = query.q?.trim().toLowerCase();
    const { items, folders, nextCursor } = await fillPage(
      (cursor, limit) => this.batch(prefix, cursor, limit, needle, query.signal),
      query.pageSize,
      query.cursor,
      query.signal,
    );
    return { folders, items, page: query.page, pageSize: query.pageSize, nextCursor };
  }

  async refresh(id: string): Promise<ImageItem> {
    const resolved = await this.resolve(id);
    return { id, title: titleFromKey(id), ...resolved };
  }

  private async batch(
    prefix: string,
    cursor: string | undefined,
    limit: number,
    needle: string | undefined,
    signal: AbortSignal | undefined,
  ): Promise<Batch> {
    const params = new URLSearchParams({ 'list-type': '2', delimiter: '/', 'max-keys': String(limit) });
    if (prefix) params.set('prefix', prefix);
    if (cursor) params.set('continuation-token', cursor);
    const url = `${this.endpoint}/?${params}`;
    const root = parseXml(await getText(this.fetcher, await (this.options.listUrlResolver?.(url) ?? url), signal));
    if (root.localName !== 'ListBucketResult') {
      throw new ImageLibraryError('LIST_FAILED', 'The endpoint did not return an S3 bucket listing.');
    }
    const keys = children(root, 'Contents')
      .map((entry) => ({
        key: childText(entry, 'Key') ?? '',
        size: Number(childText(entry, 'Size')),
        modified: childText(entry, 'LastModified'),
        etag: childText(entry, 'ETag')?.replaceAll('"', ''),
        storageClass: childText(entry, 'StorageClass'),
      }))
      .filter(({ key }) => this.isImage(key) && (!needle || titleFromKey(key).toLowerCase().includes(needle)));
    const images = await Promise.all(
      keys.map(async (entry): Promise<ImageItem | undefined> => {
        const resolved = await this.resolve(entry.key);
        if (!isAllowedImageUrl(resolved.src)) return undefined;
        const metadata: Record<string, string> = {};
        if (entry.storageClass) metadata.storageClass = entry.storageClass;
        if (entry.etag) metadata.etag = entry.etag;
        return {
          id: entry.key,
          title: titleFromKey(entry.key),
          ...resolved,
          ...(Number.isFinite(entry.size) ? { sizeBytes: entry.size } : {}),
          ...(entry.modified ? { modifiedAt: entry.modified } : {}),
          metadata,
        };
      }),
    );
    return {
      images: images.filter((image): image is ImageItem => image !== undefined),
      folders: children(root, 'CommonPrefixes').flatMap((entry) => {
        const name = childText(entry, 'Prefix');
        return name ? [folderFromPrefix(name)] : [];
      }),
      next: childText(root, 'NextContinuationToken') || undefined,
    };
  }

  private async resolve(key: string): Promise<{ src: string; expiresAt?: string | null }> {
    const custom = await this.options.urlResolver?.(key);
    if (custom === undefined) return { src: `${this.base}/${encodeKey(key)}` };
    return typeof custom === 'string' ? { src: custom } : custom;
  }
}
