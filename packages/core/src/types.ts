/** One image shown in the grid and viewer. Only `id` and `src` are required. */
export interface ImageItem {
  id: string;
  /** Full-size URL, used by the viewer. */
  src: string;
  /** Display name; sources fill it from the file name when absent. */
  title?: string;
  /** Grid URL. Falls back to `src` (v1 generates no thumbnails). */
  thumb?: string;
  srcset?: string;
  width?: number;
  height?: number;
  /** Tiny data URI or CSS colour shown until the image loads. */
  placeholder?: string;
  alt?: string;
  sizeBytes?: number;
  takenAt?: string;
  modifiedAt?: string;
  contentType?: string;
  /** Extra labelled fields supplied by the source (storage class, EXIF, ...). */
  metadata?: Record<string, string>;
  /** ISO time when a signed URL stops working. */
  expiresAt?: string | null;
}

/** What an app may pass in `items`: a URL, or an object with at least `src`. */
export type ImageInput = string | (Partial<ImageItem> & { src: string });

export interface FolderItem {
  id: string;
  name: string;
  /** Number of images inside, when the source knows it. */
  count?: number;
}

export interface ImagePage {
  folders: FolderItem[];
  items: ImageItem[];
  page: number;
  pageSize: number;
  /** Opaque token for the next page (cursor-paged sources). */
  nextCursor?: string | undefined;
  /** Total images in the folder; absent when the source cannot say. */
  totalCount?: number | undefined;
}

export interface ImageQuery {
  folder: string;
  page: number;
  pageSize: number;
  cursor?: string | undefined;
  q?: string | undefined;
  signal?: AbortSignal | undefined;
}

/**
 * A source of images. Contract: `list` rejects with an `ImageLibraryError` (never resolves a
 * partial page), honours `query.signal`, and returns `folders` only for the requested folder.
 */
export interface ImageProvider {
  list(query: ImageQuery): Promise<ImagePage>;
  /** Fresh URLs for one image (signed sources). */
  refresh?: ((id: string) => Promise<ImageItem>) | undefined;
}

export type ImageLibraryErrorCode =
  | 'LIST_FAILED'
  | 'LOAD_FAILED'
  | 'EXPIRED'
  | 'CORS'
  | 'UNSUPPORTED_FORMAT'
  | 'ABORTED';

/** What an app's `urlResolver` may return for a key: a plain URL, or a URL that stops working at `expiresAt`. */
export interface ResolvedUrl {
  src: string;
  expiresAt?: string | null;
}
