import { ImageLibraryError } from '../errors.js';
import type { FolderItem, ImageItem, ImageProvider } from '../types.js';
import { clampPage, pageCount } from './paging.js';
import { browserTimers, type Timers } from './timers.js';

/** Signed URLs are renewed this long before they stop working. */
export const REFRESH_LEAD_MS = 60_000;
const MAX_TIMER_MS = 2_000_000_000;

export interface GalleryDeps {
  timers?: Timers;
  now?: () => number;
}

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
  private refreshTimer: unknown;
  /** Items whose refresh did not extend their expiry: not retried, or the timer would spin. */
  private readonly stuck = new Set<string>();
  private readonly timers: Timers;
  private readonly now: () => number;

  constructor(
    private readonly provider: ImageProvider,
    options: GalleryOptions,
    private readonly onChange: (state: GalleryState) => void,
    deps: GalleryDeps = {},
  ) {
    this.timers = deps.timers ?? browserTimers;
    this.now = deps.now ?? Date.now;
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

  /**
   * Asks the provider for fresh URLs for one image (signed sources) and swaps them in.
   * Resolves to the updated item, or undefined when the provider cannot or fails.
   */
  async refreshItem(id: string): Promise<ImageItem | undefined> {
    const fresh = await this.fetchFresh([id]);
    return fresh.get(id);
  }

  dispose(): void {
    this.abort?.abort();
    this.abort = undefined;
    this.clearRefresh();
  }

  private clearRefresh(): void {
    if (this.refreshTimer !== undefined) this.timers.clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
  }

  private expiry(item: ImageItem): number | undefined {
    const time = item.expiresAt ? Date.parse(item.expiresAt) : NaN;
    return Number.isNaN(time) ? undefined : time;
  }

  /** One timer for the soonest expiry on the page; it renews every image that is about to lapse. */
  private scheduleRefresh(): void {
    this.clearRefresh();
    if (!this.provider.refresh) return;
    const times = this.current.items.filter((item) => !this.stuck.has(item.id)).map((item) => this.expiry(item));
    const soonest = Math.min(...times.filter((time): time is number => time !== undefined));
    if (!Number.isFinite(soonest)) return;
    const delay = Math.min(Math.max(0, soonest - this.now() - REFRESH_LEAD_MS), MAX_TIMER_MS);
    this.refreshTimer = this.timers.setTimeout(() => void this.refreshDue(), delay);
  }

  private async refreshDue(): Promise<void> {
    const due = this.current.items.filter((item) => {
      const time = this.expiry(item);
      return time !== undefined && time - this.now() <= REFRESH_LEAD_MS && !this.stuck.has(item.id);
    });
    await this.fetchFresh(due.map((item) => item.id));
    this.scheduleRefresh();
  }

  private async fetchFresh(ids: string[]): Promise<Map<string, ImageItem>> {
    const refresh = this.provider.refresh?.bind(this.provider);
    const fresh = new Map<string, ImageItem>();
    if (!refresh) return fresh;
    const page = this.current.items;
    await Promise.all(
      ids.map(async (id) => {
        const old = page.find((item) => item.id === id);
        if (!old) return;
        try {
          const next = { ...old, ...(await refresh(id)) };
          const before = this.expiry(old);
          const after = this.expiry(next);
          if (before !== undefined && (after === undefined || after <= before)) this.stuck.add(id);
          fresh.set(id, next);
        } catch {
          this.stuck.add(id); // keep the old URL; the image error path reports EXPIRED if it is dead
        }
      }),
    );
    // Only apply to the page still on screen.
    if (fresh.size > 0 && this.current.items === page) {
      this.emit({ items: page.map((item) => fresh.get(item.id) ?? item) });
    }
    return fresh;
  }

  private async fetchPage(page: number): Promise<void> {
    this.abort?.abort();
    this.clearRefresh();
    this.stuck.clear();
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
      this.scheduleRefresh();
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
