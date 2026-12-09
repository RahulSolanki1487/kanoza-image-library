import { ImageLibraryError } from '../errors.js';

/** Parses a listing. Values are only ever read as text, never inserted as HTML. */
export function parseXml(text: string): Element {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const root = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ImageLibraryError('LIST_FAILED', 'The storage endpoint returned a listing that is not valid XML.');
  }
  return root;
}

/** Direct children by local name (both stores put their elements in a default namespace). */
export function children(parent: Element, name: string): Element[] {
  return [...parent.children].filter((child) => child.localName === name);
}

export function childText(parent: Element | undefined, name: string): string | undefined {
  const found = parent ? children(parent, name)[0] : undefined;
  return found?.textContent ?? undefined;
}
