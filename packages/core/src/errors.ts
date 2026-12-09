import type { ImageLibraryErrorCode } from './types.js';

export class ImageLibraryError extends Error {
  readonly code: ImageLibraryErrorCode;

  constructor(code: ImageLibraryErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ImageLibraryError';
    this.code = code;
  }
}
