import { isAllowedImageUrl } from '../core/url.js';
import type { ImageItem, ImagePage, ImageProvider, ImageQuery } from '../types.js';
import { encodeKey } from './cloud-http.js';

/**
 * Gives every item a `thumb` URL from a template, for apps that keep pre-made thumbnails.
 * Tokens: `{base}` (the public base URL), `{key}` (the item id as a path), `{name}` (file name).
 */
export class ThumbTemplateProvider implements ImageProvider {
  readonly refresh: ((id: string) => Promise<ImageItem>) | undefined;

  constructor(
    private readonly inner: ImageProvider,
    private readonly template: string,
    private readonly base = '',
  ) {
    // Only offer refresh when the wrapped provider does, so callers can tell.
    const refresh = inner.refresh?.bind(inner);
    if (refresh) this.refresh = async (id) => this.decorate(await refresh(id));
  }

  async list(query: ImageQuery): Promise<ImagePage> {
    const page = await this.inner.list(query);
    return { ...page, items: page.items.map((item) => this.decorate(item)) };
  }

  private decorate(item: ImageItem): ImageItem {
    const key = item.id;
    const thumb = this.template
      .replaceAll('{base}', this.base.replace(/\/+$/, ''))
      .replaceAll('{key}', encodeKey(key))
      .replaceAll('{name}', encodeURIComponent(key.slice(key.lastIndexOf('/') + 1)));
    return isAllowedImageUrl(thumb) ? { ...item, thumb } : item;
  }
}
