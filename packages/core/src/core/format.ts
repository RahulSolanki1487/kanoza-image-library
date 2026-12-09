// Formats a camera or phone may produce that browsers cannot draw in <img>.
const UNSUPPORTED_EXTENSIONS = new Set(['heic', 'heif', 'tif', 'tiff', 'raw', 'cr2', 'cr3', 'nef', 'arw', 'dng']);
const UNSUPPORTED_TYPES = /^image\/(heic|heif|tiff|x-adobe-dng|x-canon-cr2|x-nikon-nef|x-sony-arw)/i;

/** True when the browser is not expected to display this file, judging by its content type or name. */
export function isBrowserUnsupported(item: { contentType?: string | undefined; src: string; title?: string | undefined }): boolean {
  if (item.contentType && UNSUPPORTED_TYPES.test(item.contentType)) return true;
  const path = item.src.split(/[?#]/, 1)[0] ?? '';
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') && UNSUPPORTED_EXTENSIONS.has(path.slice(dot + 1).toLowerCase());
}
