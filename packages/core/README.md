# @kanoza/image-library

A lightweight image gallery web component (Lit, light DOM, Bootstrap 5.3). Phase 1: grid, paging, search and theming over an array of image URLs. The viewer, cloud sources and framework wrappers follow (see `docs/plan.md`).

```bash
npm i @kanoza/image-library bootstrap
```

```ts
import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
import '@kanoza/image-library/define'; // registers <kanoza-image-library>
```

```html
<kanoza-image-library page-size="24" theme="auto"></kanoza-image-library>
<script>
  document.querySelector('kanoza-image-library').items = [
    'https://cdn.example.com/a.jpg',
    { src: 'https://cdn.example.com/b.png', title: 'Beach', alt: 'Beach at sunset' },
  ];
</script>
```

## Attributes and properties

| Name | Type | Default | Purpose |
| --- | --- | --- | --- |
| `items` | `(string \| ImageItem)[]` | — | Images to show. Unsafe URLs (`javascript:`, `data:text/html`, …) are dropped. |
| `provider` | `ImageProvider` | — | Custom source instead of `items` |
| `page-size` | number | 24 | Images per page |
| `columns` | `'auto'` or number | `auto` | Fixed column count |
| `fit` | `'cover' \| 'contain'` | `cover` | Cell cropping |
| `density` | `'sm' \| 'md' \| 'lg'` | `md` | Minimum cell width preset |
| `theme` | `'light' \| 'dark' \| 'auto'` | inherit | Sets `data-bs-theme` |
| `hide-search`, `hide-folders` | boolean | false | Hide parts |
| `show-count` | boolean | true | Show "Showing 1–24 of 137 images" |
| `labels` | `Partial<Labels>` | English | Translate all text |

Events: `kanoza-ready`, `kanoza-select` (`{ item, index }`), `kanoza-page-change`, `kanoza-folder-change`, `kanoza-error` (`{ code, message }`). Methods: `goToPage(n)`, `openFolder(path)`, `refresh()`.

## Theming

Every part reads `--kz-*` custom properties that fall back to Bootstrap's `--bs-*` variables, so a rebranded Bootstrap rebrands the component. Override globally, per part, or per instance:

```css
kanoza-image-library {
  --kz-accent: #0f766e;
  --kz-radius: 1rem;
  --kz-grid-gap: 1rem;
  --kz-cell-border-color: #99f6e4; /* one part only */
}
```

Or at build time with Sass:

```scss
@use '@kanoza/image-library/scss' with ($kz-accent: #0f766e, $kz-cell-radius: 12px);
```

Class names starting with `kz-` are public API. See `docs/architecture.md` (Theming and rebranding) for the token list.
