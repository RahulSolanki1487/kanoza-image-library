# Theming and rebranding

Every part of the component reads `--kz-*` CSS custom properties. Each one falls back to a Bootstrap 5.3 variable (`--bs-*`), so **a rebranded Bootstrap rebrands the component too**. There are three ways to make it yours, from least to most work.

| Route | Needs a build step | Best for |
| --- | --- | --- |
| [A. CSS variables](#route-a-css-variables) | no | A quick brand colour, per-page or per-instance tweaks |
| [B. Sass `@use … with`](#route-b-sass-configuration) | yes | One compiled stylesheet with your brand baked in |
| [C. Bootstrap's own theme](#route-c-rebrand-bootstrap) | yes (or CSS variables) | You already rebrand Bootstrap; the component should follow |

Class names starting with `kz-` are public API and will not change within a major version.

## Route A: CSS variables

Set tokens on the element, on a wrapper, or on `:root`.

```css
kanoza-image-library {
  --kz-accent: #0f766e;          /* buttons, focus, active page, selected cell */
  --kz-accent-contrast: #fff;    /* text on the accent colour */
  --kz-radius: 1rem;
  --kz-grid-gap: 1rem;
  --kz-cell-border-color: #99f6e4; /* one part only */
}
```

Tokens inherit, so a rule on a parent themes every library inside it. To switch several tokens at once, define a named theme and turn it on with `data-kz-theme`:

```css
[data-kz-theme='harbour'] { --kz-accent: #0f766e; --kz-radius: 1rem; }
```

```html
<body data-kz-theme="harbour">…</body>
```

## Route B: Sass configuration

Every default is a `!default` Sass variable, so configure it when you load the module. The library CSS is then compiled with your values.

```scss
@use '@kanoza/image-library/scss' with (
  $kz-accent: #0f766e,
  $kz-radius: 1rem,
  $kz-cell-radius: 12px,
  $kz-grid-gap: 1rem
);
```

The library's Sass does not depend on Bootstrap's Sass (its defaults are CSS `var()` fallbacks), so the order is free. This is the classic Bootstrap import order, with the library last:

```scss
// Classic Bootstrap import order, then the library.
@import 'bootstrap/scss/functions';
@import 'bootstrap/scss/variables';
@import 'bootstrap/scss/variables-dark';
@import 'bootstrap/scss/maps';
@import 'bootstrap/scss/mixins';
@import 'bootstrap/scss/root';
// …the Bootstrap parts you use…

@use '@kanoza/image-library/scss' with ($kz-accent: #0f766e);
```

With the modern module system the same thing reads:

```scss
@use 'bootstrap/scss/bootstrap' with ($primary: #0f766e);
@use '@kanoza/image-library/scss' with ($kz-radius: 1rem);
```

> Sass requires every `@use … with` to come before other rules in a file, and a module can be configured only once. Put both in one entry stylesheet.

### Named themes without repeating the library CSS

If the library CSS is already loaded (for example `image-library.css`), you do not need to compile it again. Import only the mixins, which emit no CSS on their own, and generate token rules:

```scss
@use '@kanoza/image-library/scss/mixins' as kz;

@include kz.kz-theme('harbour', (
  'accent': #0f766e,
  'accent-contrast': #fff,
  'radius': 1rem,
  'grid-gap': 1rem,
));

// A lighter accent on dark pages keeps text contrast above 4.5:1.
[data-bs-theme='dark'] {
  @include kz.kz-theme('harbour', ('accent': #2dd4bf, 'accent-contrast': #042f2e));
}
```

This is how the sample apps' *Harbour brand (Sass)* theme is built: see [apps/demo-shared/styles/brand.scss](../apps/demo-shared/styles/brand.scss).

`kz-density` does the same for the cell-size presets:

```scss
@include kz.kz-density((sm: 100px, md: 160px, lg: 240px));
```

## Route C: Rebrand Bootstrap

The defaults read Bootstrap, so if your page already sets `--bs-primary`, `--bs-border-radius`, `--bs-body-bg` and friends, the component picks them up with no extra work.

| Component token | Falls back to |
| --- | --- |
| `--kz-accent` | `--bs-primary` |
| `--kz-accent-contrast` | `--bs-white` |
| `--kz-bg` | `--bs-body-bg` |
| `--kz-surface` | `--bs-tertiary-bg` |
| `--kz-text` | `--bs-body-color` |
| `--kz-muted` | `--bs-secondary-color` |
| `--kz-border` | `--bs-border-color` |
| `--kz-radius` | `--bs-border-radius` |
| `--kz-font-family` | `--bs-body-font-family` |
| `--kz-danger-*` | `--bs-danger-*-subtle` |
| `--kz-skeleton-bg` | `--bs-secondary-bg` |

## Dark mode

The grid follows Bootstrap's colour mode. Set `data-bs-theme="dark"` on `<html>` (or any ancestor), or give the component `theme="dark"` / `theme="auto"` (follows the operating system).

```html
<html data-bs-theme="dark"> … </html>
<kanoza-image-library theme="auto"></kanoza-image-library>
```

The **viewer is a dark lightbox in every mode**. Its colours are separate tokens (`--kz-overlay-bg`, `--kz-viewer-*`, `--kz-panel-*`), because a photo reads best on a dark surface. Override those if you want a light viewer.

When you pick a brand accent, check it twice: once on the light page and once on the dark page. Text on the accent must reach 4.5:1 (use `--kz-accent-contrast`), and the accent on the page background should reach 3:1.

## Token reference

Global tokens come first; per-part tokens default to `null`, which means "use the global one". Every Sass variable `$kz-name` has a matching CSS property `--kz-name`.

### Global

| Token | Default | Purpose |
| --- | --- | --- |
| `accent`, `accent-contrast` | Bootstrap primary, white | Interactive colour and the text on it |
| `bg`, `surface`, `text`, `muted`, `border` | Bootstrap body colours | Base palette |
| `radius` | Bootstrap radius | Corner radius of controls |
| `font-family` | Bootstrap body font | Typeface |
| `grid-gap` | `0.75rem` | Space between cells |
| `cell-min` | `180px` | Minimum cell width (also set by `density`) |
| `cell-aspect` | `1 / 1` | Cell shape |
| `hover-scale` | `1.02` | Cell zoom on hover (`1` turns it off) |
| `transition` | `0.15s ease` | Motion; disabled for `prefers-reduced-motion` |
| `danger-bg`, `danger-border`, `danger-text` | Bootstrap danger | Error messages |
| `skeleton-bg` | Bootstrap secondary bg | Loading placeholders |

### Per part

| Part | Tokens |
| --- | --- |
| Root | `root-bg`, `root-color`, `root-border-color`, `root-border-width`, `root-radius`, `root-padding` |
| Toolbar | `toolbar-bg`, `toolbar-border-color` |
| Breadcrumb | `breadcrumb-link-color`, `breadcrumb-color` |
| Search box | `search-bg`, `search-color`, `search-border-color`, `search-focus-border-color` |
| Count text | `count-color`, `count-strong-color` |
| Folder buttons | `folder-bg`, `folder-color`, `folder-border-color`, `folder-hover-bg`, `folder-icon-color` |
| Cells | `cell-bg`, `cell-border-color` (transparent), `cell-border-width` (2px), `cell-radius`, `cell-shadow`, `cell-hover-border-color`, `cell-selected-border-color`, `cell-focus-ring-color`, `cell-focus-ring-width` |
| Toolbar buttons | `tool-bg`, `tool-color`, `tool-border-color`, `tool-hover-bg`, `tool-pressed-bg`, `tool-pressed-color`, `tool-radius` |
| Pager | `pager-bg`, `pager-color`, `pager-border-color`, `pager-hover-bg`, `pager-active-bg`, `pager-active-color`, `pager-active-border-color`, `pager-disabled-color` |
| Empty and error states | `state-color`, `state-error-bg`, `state-error-border-color`, `state-error-color`, `skeleton-cell-bg` |
| Viewer overlay and bar | `overlay-bg`, `viewer-backdrop`, `viewer-bar-bg`, `viewer-bar-border-color`, `viewer-bar-color`, `viewer-muted-color`, `viewer-focus-ring-color` |
| Viewer buttons | `viewer-tool-bg`, `viewer-tool-color`, `viewer-tool-border-color`, `viewer-tool-hover-bg`, `viewer-tool-pressed-bg`, `viewer-tool-pressed-color`, `viewer-tool-radius` |
| Carousel strip | `strip-bg`, `strip-border-color`, `strip-active-color`, `strip-thumb-radius`, `strip-thumb-width`, `strip-button-bg`, `strip-button-color`, `strip-button-border-color` |
| Viewer stage | `stage-bg`, `stage-image-radius`, `stage-image-shadow` |
| Previous/next buttons | `nav-bg`, `nav-color`, `nav-border-color`, `nav-hover-bg` |
| Slideshow progress | `progress-bg`, `progress-fill` |
| Details panel | `panel-bg`, `panel-color`, `panel-border-color`, `panel-width`, `panel-padding`, `panel-label-color`, `panel-value-color`, `panel-row-border-color`, `panel-heading-color` |
| Badges and key caps | `badge-bg`, `badge-color`, `badge-border-color`, `kbd-bg`, `kbd-color`, `kbd-border-color` |

`$kz-densities` (Sass only) maps `sm`, `md` and `lg` to cell widths: `120px`, `180px`, `260px`.

## Example brands

Each is one `@include`; drop it after the library CSS and set `data-kz-theme` on `<body>` or the element.

```scss
@use '@kanoza/image-library/scss/mixins' as kz;

// Harbour: teal, rounded, roomy.
@include kz.kz-theme('harbour', ('accent': #0f766e, 'radius': 1rem, 'grid-gap': 1rem, 'cell-hover-border-color': #0f766e));

// Newsroom: black and white, square, dense, no hover zoom.
@include kz.kz-theme('newsroom', ('accent': #111, 'accent-contrast': #fff, 'radius': 0, 'cell-radius': 0, 'grid-gap': 0.25rem, 'hover-scale': 1));

// Sunrise: warm orange with a visible cell frame.
@include kz.kz-theme('sunrise', ('accent': #c2410c, 'accent-contrast': #fff, 'radius': 0.5rem, 'cell-border-color': #fed7aa, 'cell-border-width': 3px));
```

Try them in the sample apps with the theme switcher, or `?theme=brand` / `?mode=dark` in the address bar.
