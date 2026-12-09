import type { ThemeId } from './options.js';

/**
 * `dark` flips Bootstrap's colour mode (the library follows it); `brand` turns on the Sass-compiled theme in
 * styles/brand.scss through `data-kz-theme`. The brand attribute goes on <body> so it inherits into the element.
 */
export function applyTheme(theme: ThemeId): void {
  document.documentElement.setAttribute('data-bs-theme', theme === 'dark' ? 'dark' : 'light');
  if (theme === 'brand') document.body.setAttribute('data-kz-theme', 'harbour');
  else document.body.removeAttribute('data-kz-theme');
}
