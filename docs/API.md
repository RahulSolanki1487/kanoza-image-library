# API reference

One element, three wrappers. Names are the same everywhere; only the casing follows each framework.

| Concept | Element / plain HTML | React | Vue | Angular |
| --- | --- | --- | --- | --- |
| Component | `<kanoza-image-library>` | `<KanozaImageLibrary>` | `<KanozaImageLibrary>` | `<kz-image-library>` |
| Package | `@kanoza/image-library` | `@kanoza/image-library-react` | `@kanoza/image-library-vue` | `@kanoza/image-library-angular` |
| Prop | `page-size="24"` (attribute) or `el.pageSize = 24` | `pageSize={24}` | `:page-size="24"` | `[pageSize]="24"` |
| Event | `kanoza-select` | `onKanozaSelect` | `@kanoza-select` | `(kanozaSelect)` |

In every wrapper the value is written to the element as a **property**, so arrays, objects and functions work. Unset props leave the element's defaults alone.

## Props

The full table of attributes, defaults and behaviour is in the [package README](../packages/core/README.md#attributes-and-properties). Groups at a glance:

- **Source:** `items`, `provider`, `source`, `endpoint`, `sasToken`, `publicBaseUrl`, `imageTypes`, `thumbTemplate`, `withCredentials`, `requestHeaders`, `urlResolver`, `listUrlResolver`, `folder`
- **Grid:** `pageSize`, `columns`, `fit`, `density`, `theme`, `hideFolders`, `hideSearch`, `showCount`, `labels`
- **Layout:** `layout` (`grid` by default, or `carousel`: the page itself becomes the carousel, with the big image, thumbnail strip and details panel inline and no popup; search, folders and paging still work)
- **Viewer:** `viewerLayout` (`default` or `carousel`), `showMetadata`, `hideMetadata`, `metadataFields`, `metadataTemplate`, `slideshowInterval`, `slideshowLoop`, `slideshowAutostart`, `zoomMin`, `zoomMax`, `zoomStep`, `hideViewerTools`, `keepTransform`, `keymap`

## Events

| Event | `detail` | Fires when |
| --- | --- | --- |
| `kanoza-ready` | none | The first page has loaded |
| `kanoza-select` | `{ item, index }` | An image is clicked. Cancelable: `preventDefault()` stops the viewer opening |
| `kanoza-open` | `{ item, index }` | The viewer opens |
| `kanoza-page-change` | `{ page }` | The page changes |
| `kanoza-folder-change` | `{ folder }` | A folder is opened |
| `kanoza-error` | `{ code, message }` | Listing or loading failed; see [error codes](#error-codes) |

Other viewer events (`kanoza-close`, `kanoza-zoom`, `kanoza-rotate`, `kanoza-slideshow-*`) are fired by the element and can be listened to with `addEventListener`. The wrappers expose the six above as typed props. In TypeScript, `KanozaEvent<'kanoza-open'>` gives the event type and `KanozaEventDetails` maps names to payloads.

## Methods

`goToPage(n)`, `openFolder(path)`, `refresh()`, `open(idOrIndex)`, `close()`, `next()`, `previous()`, `zoomIn()`, `zoomOut()`, `setZoom(n)`, `resetZoom()`, `rotateLeft()`, `rotateRight()`, `play()`, `pause()`, `togglePlay()`.

Get the element to call them: a `ref` in React, `ref` + `.element` in Vue (the wrapper exposes `element`), `viewChild` in Angular, or `querySelector` in plain HTML.

## Error codes

| Code | Meaning | Typical fix |
| --- | --- | --- |
| `CORS` | The browser blocked or could not reach the server | [CORS checklist](GETTING-STARTED.md#cors) |
| `LIST_FAILED` | The listing request failed or returned something unusable | Check the endpoint and the server log; the message is shown as plain text |
| `LOAD_FAILED` | An image failed to load | Check the URL and permissions |
| `EXPIRED` | A signed link lapsed and could not be renewed | Provide a `refresh`-capable source or longer-lived links |
| `UNSUPPORTED_FORMAT` | HEIC, TIFF or RAW cannot be previewed in the browser | The viewer offers a download |
| `ABORTED` | The request was cancelled (for example by typing in search) | Ignore |

## Custom sources

```ts
import { registerSource, type ImageProvider } from '@kanoza/image-library';

const provider: ImageProvider = {
  async list({ folder, page, pageSize, q, signal }) {
    // Return { folders, items, page, pageSize, totalCount? | nextCursor? }
  },
  // Optional: fresh URLs for one image when links expire
  async refresh(id) { /* return an ImageItem */ },
};

el.provider = provider;                                   // use directly
registerSource('mine', async (config) => provider);       // or give it a source name: source="mine"
```

A provider rejects with `ImageLibraryError` (never resolves a partial page), honours `query.signal`, and returns `folders` only for the requested folder. Built-in providers (`S3Provider`, `AzureBlobProvider`, `HttpImageProvider`, `StaticImageProvider`) are exported from `@kanoza/image-library` and can be constructed directly.

## HTTP contract

Request and response shapes for `source="http"` are in [contract.md](contract.md).

## Styling

Tokens, Sass variables and mixins: [THEMING.md](THEMING.md).
