# @kanoza/image-library

A lightweight image gallery and viewer web component (Lit, light DOM, Bootstrap 5.3) with URL-array, S3, Azure Blob and HTTP sources. React, Vue and Angular wrappers: `@kanoza/image-library-react`, `-vue`, `-angular`. Guides: [getting started](../../docs/GETTING-STARTED.md), [theming](../../docs/THEMING.md), [API](../../docs/API.md).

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
| `source` | `'s3'`, `'azure'` or `'http'` | none | Built-in cloud source (loaded on demand); see [Cloud sources](#cloud-sources) |
| `endpoint` | string | none | S3 bucket URL, Azure container URL (a container SAS URL works), or your API's list URL |
| `sas-token` | string | none | Azure SAS token (`sp=rl`); the token's `se=` expiry is read automatically |
| `public-base-url` | string | endpoint | Where S3 images are served from, if not the endpoint |
| `image-types` | string | `jpg,jpeg,png,gif,webp,avif,svg` | Which extensions count as images |
| `thumb-template` | string | none | Pre-made thumbnails, e.g. `{base}/_thumbs/320/{key}.webp` (`{base}`, `{key}`, `{name}`) |
| `with-credentials` | boolean | false | `source="http"`: send cookies with requests |
| `requestHeaders` | `(url) => headers` | none | `source="http"`: headers per request, e.g. a bearer token |
| `urlResolver` | `(key) => string or { src, expiresAt }` | none | S3: your own (presigned) URL for each key |
| `listUrlResolver` | `(url) => string` | none | S3: sign the listing request, for buckets that are not publicly listable |
| `folder` | string | `""` | Folder (key prefix) to start in |
| `layout` | `'grid' | 'carousel'` | `grid` | `carousel` turns the page itself into the carousel (big image, thumbnail strip, details panel inline, no popup); search, folders and paging still work |
| `viewer-layout` | `'default' \| 'carousel'` | `default` | Viewer layout. `carousel`: one big image, a scrolling thumbnail strip under it, details on the right (strip under the image on phones) |
| `show-metadata` | boolean | false | Open the viewer with the details panel showing |
| `hide-metadata` | boolean | false | Remove the details panel and its button |
| `metadata-fields` | `string[]` | name, format, size, dimensions, modified, path | Fields to list; any key of `item.metadata` also works |
| `metadataTemplate` | `(item) => TemplateResult or string` | none | Replace the panel body |
| `slideshow-interval` | ms | 4000 | Time per image (minimum 1000) |
| `slideshow-loop` | boolean | true | Wrap to the first image at the end |
| `slideshow-autostart` | boolean | false | Start playing when the viewer opens |
| `zoom-min`, `zoom-max`, `zoom-step` | number | 1, 8, 0.25 | Zoom as a multiple of "fit to screen" |
| `hide-viewer-tools` | string | none | Comma-separated groups to hide: `zoom,fit,rotate,play,info,download` |
| `keep-transform` | boolean | false | Keep zoom and rotation when changing image |
| `keymap` | `Record<string, ViewerAction or null>` | see `defaultKeymap` | Remap or remove keys |

Events: `kanoza-ready`, `kanoza-select` (`{ item, index }`), `kanoza-page-change`, `kanoza-folder-change`, `kanoza-error` (`{ code, message }`). Viewer events: `kanoza-open`, `kanoza-close`, `kanoza-zoom` (`{ zoom, percent }`), `kanoza-rotate` (`{ rotation }`), `kanoza-slideshow-start`, `-stop`, `-tick`. `kanoza-select` is cancelable: call `preventDefault()` to handle clicks yourself instead of opening the viewer.
Methods: `goToPage(n)`, `openFolder(path)`, `refresh()`, `open(idOrIndex)`, `close()`, `next()`, `previous()`, `zoomIn()`, `zoomOut()`, `setZoom(n)`, `resetZoom()`, `rotateLeft()`, `rotateRight()`, `play()`, `pause()`, `togglePlay()`.

Keyboard in the viewer: `←` `→` navigate (pan when zoomed), `+` `-` zoom, `0` fit, `1` actual size, `[` `]` rotate, `Space`/`P` slideshow, `I` details, `?` all shortcuts, `Esc` close.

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

Class names starting with `kz-` are public API. The full token list and the three rebrand routes are in [docs/THEMING.md](../../docs/THEMING.md).

## Cloud sources

No SDKs and no secrets in the browser: the component calls the storage list API directly and only accepts public or time-limited URLs. For private data use an HTTP backend instead.

```html
<!-- Public (or publicly listable) S3 bucket, S3-compatible stores such as MinIO too -->
<kanoza-image-library source="s3" endpoint="https://my-bucket.s3.eu-west-1.amazonaws.com"></kanoza-image-library>

<!-- Azure container with a read+list SAS -->
<kanoza-image-library source="azure" endpoint="https://acct.blob.core.windows.net/images" sas-token="sv=...&sp=rl&se=...&sig=..."></kanoza-image-library>
```

- **Folders** are key prefixes; the breadcrumb and folder buttons navigate them. Totals are unknown, so the grid shows "Showing 1–24" with next/previous until the end is reached.
- **Filtering and search** happen client side on the names listed, and each page keeps listing until it is full (up to 10 requests), because storage cannot filter by type.
- **Expiring links**: images with an `expiresAt` (Azure reads it from `se=`; for S3 return it from `urlResolver`) are renewed one minute early through the provider's `refresh`. For Azure pass `sasToken` as a function from code (`import { AzureBlobProvider }`) to mint fresh tokens. An image that fails gets one refresh before it shows as broken, and `kanoza-error` fires with code `EXPIRED` if its link has lapsed.
- **Errors** arrive as `kanoza-error` with `code`: `CORS` (blocked or unreachable), `EXPIRED`, `LIST_FAILED`.
- **Your own source**: `registerSource('name', async (config) => provider)` adds a `source` name; or set the `provider` property.

Bucket setup: allow `GET, HEAD` from your site in the CORS rules (S3: also expose `ETag`), and allow listing publicly or hand out a presigned/SAS URL.

Try it without a cloud account: `npm run mock-cloud` serves a fake bucket and container on port 9100, and the React demo's source picker points at it.

## Your own backend (`source="http"`)

Point the component at any server that returns the JSON in [docs/contract.md](../../docs/contract.md): a folder on disk, a database, or a proxy that signs cloud URLs for private data. Local-disk images always arrive this way; the browser never reads your disk.

```html
<kanoza-image-library source="http" endpoint="https://api.example.com/api/images" with-credentials></kanoza-image-library>
```

```js
el.requestHeaders = () => ({ Authorization: `Bearer ${getToken()}` });
```

- Folders, search and paging follow the contract: numbered pages when the server returns `totalCount`, next/previous when it returns `nextToken`.
- Relative `src` values resolve against the endpoint, so `/api/images/file?path=...` works across origins.
- The response is treated as untrusted: only known fields are copied, URLs are checked (`javascript:` and friends are dropped) and a placeholder is accepted only as a plain colour.
- Server error messages are shown as plain text (200 characters at most).
- HEIC, TIFF and RAW files are listed; the viewer says they cannot be previewed and offers a download.
- Working servers in Python, C# and Java are in [`backend/`](../../backend) (ports 8081, 8082, 8083); `npm run mock-cloud` serves a pretend disk at `http://localhost:9100/api/images` without installing anything.
