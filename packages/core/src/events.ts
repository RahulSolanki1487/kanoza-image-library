import type { ImageItem, ImageLibraryErrorCode } from './types.js';

/** Payloads of the events `<kanoza-image-library>` fires, keyed by event name. Used by the framework wrappers. */
export interface KanozaEventDetails {
  'kanoza-ready': undefined;
  'kanoza-page-change': { page: number };
  'kanoza-folder-change': { folder: string };
  'kanoza-open': { item: ImageItem; index: number };
  'kanoza-select': { item: ImageItem; index: number };
  'kanoza-error': { code: ImageLibraryErrorCode; message: string };
}

export type KanozaEventName = keyof KanozaEventDetails;
export type KanozaEvent<N extends KanozaEventName = KanozaEventName> = CustomEvent<KanozaEventDetails[N]>;

/** Every event name, so wrappers can register listeners without repeating the list. */
export const KANOZA_EVENTS: readonly KanozaEventName[] = [
  'kanoza-ready',
  'kanoza-page-change',
  'kanoza-folder-change',
  'kanoza-open',
  'kanoza-select',
  'kanoza-error',
];
