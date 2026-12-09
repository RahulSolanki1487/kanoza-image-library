import { KanozaImageLibrary } from './element/kanoza-image-library.js';

/** Registers `<kanoza-image-library>`. Safe to call more than once. */
export function defineKanozaImageLibrary(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('kanoza-image-library')) {
    customElements.define('kanoza-image-library', KanozaImageLibrary);
  }
}

defineKanozaImageLibrary();
