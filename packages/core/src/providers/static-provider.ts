import { isAllowedImageUrl, titleFromUrl } from '../core/url.js';
import { ImageLibraryError } from '../errors.js';
import type { ImageInput, ImageItem, ImagePage, ImageProvider, ImageQuery } from '../types.js';

/** Serves an in-memory array of URLs or objects: paging and search happen locally. */
export class StaticImageProvider implements ImageProvider {
  private readonly items: ImageItem[];

  constructor(inputs: readonly ImageInput[]) {
    this.items = StaticImageProvider.normalize(inputs);
  }

  static normalize(inputs: readonly ImageInput[]): ImageItem[] {
    const seen = new Set<string>();
    const items: ImageItem[] = [];
    for (const input of inputs) {
      const raw = typeof input === 'string' ? { src: input } : input;
      const src = raw.src?.trim();
      if (!src || !isAllowedImageUrl(src)) continue;
      const thumb = raw.thumb?.trim();
      if (thumb !== undefined && !isAllowedImageUrl(thumb)) continue;
      const id = raw.id ?? src;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({ ...raw, id, src, title: raw.title ?? titleFromUrl(src) });
    }
    return items;
  }

  async list(query: ImageQuery): Promise<ImagePage> {
    if (query.signal?.aborted) throw new ImageLibraryError('ABORTED', 'Request aborted');
    const needle = query.q?.trim().toLowerCase();
    const matches = needle
      ? this.items.filter((item) => (item.title ?? '').toLowerCase().includes(needle))
      : this.items;
    const start = (query.page - 1) * query.pageSize;
    return {
      folders: [],
      items: matches.slice(start, start + query.pageSize),
      page: query.page,
      pageSize: query.pageSize,
      totalCount: matches.length,
    };
  }
}
