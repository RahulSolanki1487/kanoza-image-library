import type { FolderItem, ImageItem } from '../types.js';
import { ImageLibraryError } from '../errors.js';

/** Decides what counts as an image; storage cannot filter by type itself. */
export type ImageFilter = (key: string) => boolean;

export const DEFAULT_IMAGE_TYPES = 'jpg,jpeg,png,gif,webp,avif,svg';

export function extensionFilter(types: string = DEFAULT_IMAGE_TYPES): ImageFilter {
  const wanted = new Set(
    types
      .split(',')
      .map((type) => type.trim().replace(/^\./, '').toLowerCase())
      .filter(Boolean),
  );
  return (key) => {
    const dot = key.lastIndexOf('.');
    return dot > key.lastIndexOf('/') + 1 && wanted.has(key.slice(dot + 1).toLowerCase());
  };
}

export interface Batch {
  images: ImageItem[];
  folders: FolderItem[];
  next?: string | undefined;
}

/** Fetches at most `limit` listing entries from `cursor`. Never returns more images than `limit`. */
export type FetchBatch = (cursor: string | undefined, limit: number) => Promise<Batch>;

const MAX_REQUESTS = 10;

/**
 * Keeps listing until the page holds `pageSize` images or the listing ends. Each request asks for
 * only what is still missing, so the cursor always resumes exactly after the last image used.
 * After MAX_REQUESTS a short page is returned with a cursor, so a bucket of non-images cannot hang the UI.
 */
export async function fillPage(
  fetchBatch: FetchBatch,
  pageSize: number,
  cursor: string | undefined,
  signal?: AbortSignal,
): Promise<{ items: ImageItem[]; folders: FolderItem[]; nextCursor: string | undefined }> {
  const items: ImageItem[] = [];
  const folders = new Map<string, FolderItem>();
  let next = cursor;
  for (let requests = 0; requests < MAX_REQUESTS && items.length < pageSize; requests++) {
    if (signal?.aborted) throw new ImageLibraryError('ABORTED', 'Request aborted');
    const batch = await fetchBatch(next, pageSize - items.length);
    items.push(...batch.images);
    for (const folder of batch.folders) folders.set(folder.id, folder);
    next = batch.next;
    if (next === undefined) break;
  }
  return { items, folders: [...folders.values()], nextCursor: next };
}

/** Display name for an object key: last path segment without its extension. */
export function titleFromKey(key: string): string {
  const name = key.slice(key.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name || 'image';
}

/** A listed prefix such as `photos/2024/` becomes a folder named `2024`. */
export function folderFromPrefix(prefix: string): FolderItem {
  const name = prefix.replace(/\/$/, '');
  return { id: prefix, name: name.slice(name.lastIndexOf('/') + 1) || prefix };
}

/** Folder ids are key prefixes: empty for the root, otherwise ending in a slash. */
export const normalizePrefix = (folder: string): string => {
  const trimmed = folder.replace(/^\/+/, '');
  return trimmed === '' || trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
};
