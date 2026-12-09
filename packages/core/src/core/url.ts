const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'blob:']);

/**
 * Only URLs that can safely go into an <img src> are accepted: http(s), blob, data:image/*, and
 * relative URLs. Everything else (javascript:, data:text/html, file:, ...) is rejected.
 */
export function isAllowedImageUrl(value: string): boolean {
  const url = value.trim();
  if (url === '') return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // No scheme: a relative URL. Reject anything that still smells like a scheme.
    return !/^[a-z][a-z0-9+.-]*:/i.test(url);
  }
  if (parsed.protocol === 'data:') return /^data:image\//i.test(url);
  return SAFE_PROTOCOLS.has(parsed.protocol);
}

/** File name without extension, decoded; used as the default title. */
export function titleFromUrl(value: string): string {
  if (value.startsWith('data:')) return 'image';
  let path = value.split(/[?#]/, 1)[0] ?? value;
  try {
    path = new URL(value).pathname; // a bare host has no file name
  } catch {
    // relative URL: use it as is
  }
  const last = path.split('/').filter(Boolean).pop() ?? '';
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // keep the raw name
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return stem === '' ? 'image' : stem;
}
