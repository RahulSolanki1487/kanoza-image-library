import { isAllowedImageUrl } from '../core/url.js';
import { ImageLibraryError } from '../errors.js';
import type { ImageItem, ImagePage, ImageProvider, ImageQuery } from '../types.js';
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

export interface AzureBlobOptions {
  /**
   * Container URL, e.g. `https://account.blob.core.windows.net/images`. A container SAS URL
   * (with its `?sv=…&sig=…` query) works too.
   */
  containerUrl: string;
  /** SAS token (with or without the leading `?`), or a function returning a fresh one. Needs `sp=rl`. */
  sasToken?: string | (() => string | Promise<string>) | undefined;
  imageTypes?: string | undefined;
  fetcher?: Fetcher | undefined;
}

/** Lists a container through the List Blobs REST call: no SDK, no account keys. */
export class AzureBlobProvider implements ImageProvider {
  private readonly container: string;
  private readonly sas: () => string | Promise<string>;
  private readonly isImage: (key: string) => boolean;
  private readonly fetcher: Fetcher;

  constructor(options: AzureBlobOptions) {
    const url = new URL(options.containerUrl);
    this.container = `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
    const fromOption = options.sasToken ?? url.search;
    const source = typeof fromOption === 'function' ? fromOption : () => fromOption;
    this.sas = async () => String(await source()).replace(/^\?/, '');
    this.isImage = extensionFilter(options.imageTypes);
    this.fetcher = options.fetcher ?? defaultFetcher;
  }

  async list(query: ImageQuery): Promise<ImagePage> {
    const prefix = normalizePrefix(query.folder);
    const needle = query.q?.trim().toLowerCase();
    const sas = await this.sas();
    const { items, folders, nextCursor } = await fillPage(
      (cursor, limit) => this.batch(prefix, cursor, limit, needle, sas, query.signal),
      query.pageSize,
      query.cursor,
      query.signal,
    );
    return { folders, items, page: query.page, pageSize: query.pageSize, nextCursor };
  }

  async refresh(id: string): Promise<ImageItem> {
    return { id, title: titleFromKey(id), ...this.locate(id, await this.sas()) };
  }

  private async batch(
    prefix: string,
    cursor: string | undefined,
    limit: number,
    needle: string | undefined,
    sas: string,
    signal: AbortSignal | undefined,
  ): Promise<Batch> {
    const params = new URLSearchParams({ restype: 'container', comp: 'list', delimiter: '/', maxresults: String(limit) });
    if (prefix) params.set('prefix', prefix);
    if (cursor) params.set('marker', cursor);
    const root = parseXml(await getText(this.fetcher, `${this.container}?${params}${sas ? `&${sas}` : ''}`, signal));
    if (root.localName !== 'EnumerationResults') {
      throw new ImageLibraryError('LIST_FAILED', 'The endpoint did not return an Azure container listing.');
    }
    const blobs = children(children(root, 'Blobs')[0] ?? root, 'Blob');
    const images = blobs.flatMap((blob): ImageItem[] => {
      const name = childText(blob, 'Name') ?? '';
      if (!this.isImage(name) || (needle && !titleFromKey(name).toLowerCase().includes(needle))) return [];
      const props = children(blob, 'Properties')[0];
      const src = this.locate(name, sas);
      if (!isAllowedImageUrl(src.src)) return [];
      const size = Number(childText(props, 'Content-Length'));
      const metadata: Record<string, string> = {};
      const tier = childText(props, 'AccessTier');
      const etag = childText(props, 'Etag')?.replaceAll('"', '');
      if (tier) metadata.accessTier = tier;
      if (etag) metadata.etag = etag;
      const modified = childText(props, 'Last-Modified');
      const type = childText(props, 'Content-Type');
      return [
        {
          id: name,
          title: titleFromKey(name),
          ...src,
          ...(Number.isFinite(size) ? { sizeBytes: size } : {}),
          ...(modified ? { modifiedAt: new Date(modified).toISOString() } : {}),
          ...(type ? { contentType: type } : {}),
          metadata,
        },
      ];
    });
    return {
      images,
      folders: children(children(root, 'Blobs')[0] ?? root, 'BlobPrefix').flatMap((entry) => {
        const name = childText(entry, 'Name');
        return name ? [folderFromPrefix(name)] : [];
      }),
      next: childText(root, 'NextMarker') || undefined,
    };
  }

  /** Image URL for a blob, with the SAS token appended and its expiry (`se`) read from the token. */
  private locate(name: string, sas: string): { src: string; expiresAt?: string } {
    const expiry = new URLSearchParams(sas).get('se');
    return {
      src: `${this.container}/${encodeKey(name)}${sas ? `?${sas}` : ''}`,
      ...(expiry && !Number.isNaN(Date.parse(expiry)) ? { expiresAt: new Date(expiry).toISOString() } : {}),
    };
  }
}
