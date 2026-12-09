import { ImageLibraryError } from '../errors.js';
import type { FolderItem, ImageItem, ImageProvider } from '../types.js';
import { clampPage, pageCount } from './paging.js';

export interface GalleryState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  folder: string;
  page: number;
  pageSize: number;
  query: string;
  folders: FolderItem[];
  items: ImageItem[];
  totalCount?: number | undefined;
  hasMore: boolean;
  error?: ImageLibraryError | undefined;
}

export interface GalleryOptions {
  pageSize: number;
  folder?: string;
}

/** Owns paging, search and folder state for one provider; the element only renders it. */
export class GalleryController {
  private current: GalleryState;
  private cursors = new Map<number, string | undefined>([[1, undefined]]);
  private abort: AbortController | undefined;

  constructor(
    private readonly provider: ImageProvider,
    options: GalleryOptions,
    private readonly onChange: (state: GalleryState) => void,
  ) {
    this.current = {
      status: 'idle',
      folder: options.folder ?? '',
      page: 1,
      pageSize: options.pageSize,
      query: '',
      folders: [],
      items: [],
      hasMore: false,
    };
  }

  get state(): GalleryState {
    return this.current;
  }

  get pages(): number | undefined {
    return this.current.totalCount === undefined ? undefined : pageCount(this.current.totalCount, this.current.pageSize);
  }

  load(): Promise<void> {
    return this.fetchPage(this.current.page);
  }

  async goToPage(page: number): Promise<void> {
    const pages = this.pages;
    const target = pages === undefined ? Math.max(1, Math.floor(page)) : clampPage(page, pages);
    if (target === this.current.page && this.current.status === 'ready') return;
    if (pages === undefined && target > 1 && !this.cursors.has(target)) return; // cursor not known yet
    await this.fetchPage(target);
  }

  setQuery(query: string): Promise<void> {
    if (query === this.current.query) return Promise.resolve();
    this.cursors = new Map([[1, undefined]]);
    this.current = { ...this.current, query };
    return this.fetchPage(1);
  }

  openFolder(folder: string): Promise<void> {
    this.cursors = new Map([[1, undefined]]);
    this.current = { ...this.current, folder, query: '' };
    return this.fetchPage(1);
  }

  dispose(): void {
    this.abort?.abort();
    this.abort = undefined;
  }

  private async fetchPage(page: number): Promise<void> {
    this.abort?.abort();
    const abort = new AbortController();
    this.abort = abort;
    this.emit({ status: 'loading', page, error: undefined });
    try {
      const result = await this.provider.list({
        folder: this.current.folder,
        page,
        pageSize: this.current.pageSize,
        cursor: this.cursors.get(page),
        q: this.current.query || undefined,
        signal: abort.signal,
      });
      if (abort.signal.aborted) return;
      if (result.nextCursor !== undefined) this.cursors.set(page + 1, result.nextCursor);
      const hasMore =
        result.totalCount !== undefined ? page * this.current.pageSize < result.totalCount : result.nextCursor !== undefined;
      this.emit({
        status: 'ready',
        page,
        folders: result.folders,
        items: result.items,
        totalCount: result.totalCount,
        hasMore,
      });
    } catch (error) {
      if (abort.signal.aborted) return;
      const wrapped =
        error instanceof ImageLibraryError
          ? error
          : new ImageLibraryError('LIST_FAILED', error instanceof Error ? error.message : 'Could not load images', {
              cause: error,
            });
      this.emit({ status: 'error', error: wrapped });
    }
  }

  private emit(patch: Partial<GalleryState>): void {
    this.current = { ...this.current, ...patch };
    this.onChange(this.current);
  }
}
