# Getting started

Pick the route that matches where your images live.

- **Route A: run a sample backend.** You have a folder of images (or a cloud container) and want a working server in a few minutes. Python, C# and Java versions are in [`backend/`](../backend/README.md); they all behave the same.
- **Route B: bring your own API.** You already have a server. Return the JSON in [contract.md](contract.md) and point the component at it.

If your images are already public (or you can hand out time-limited links), you can skip both and use `source="s3"` or `source="azure"` straight from the browser. See [Direct cloud sources](#direct-cloud-sources) below.

## 1. Install

```bash
npm i @kanoza/image-library bootstrap
# and one wrapper, if you use a framework:
npm i @kanoza/image-library-react      # React 18+
npm i @kanoza/image-library-vue        # Vue 3.3+
npm i @kanoza/image-library-angular    # Angular 19+
```

Load Bootstrap's CSS and the library's CSS once, in your app entry:

```ts
import 'bootstrap/dist/css/bootstrap.min.css';
import '@kanoza/image-library/image-library.css';
```

## 2. Use it

### Plain HTML or any framework

```ts
import '@kanoza/image-library/define'; // registers <kanoza-image-library>
```

```html
<kanoza-image-library source="http" endpoint="http://localhost:8081/api/images" page-size="24"></kanoza-image-library>
```

### React

```tsx
import { KanozaImageLibrary } from '@kanoza/image-library-react';

<KanozaImageLibrary
  source="http"
  endpoint="http://localhost:8081/api/images"
  pageSize={24}
  onKanozaSelect={(e) => console.log(e.detail.item)}
/>
```

### Vue

```vue
<script setup lang="ts">
import { KanozaImageLibrary } from '@kanoza/image-library-vue';
</script>

<template>
  <KanozaImageLibrary source="http" endpoint="http://localhost:8081/api/images" :page-size="24"
    @kanoza-select="(e) => console.log(e.detail.item)" />
</template>
```

### Angular

```ts
import { Component } from '@angular/core';
import { KanozaImageLibraryComponent } from '@kanoza/image-library-angular';

@Component({
  selector: 'app-gallery',
  standalone: true,
  imports: [KanozaImageLibraryComponent],
  template: `<kz-image-library source="http" endpoint="http://localhost:8081/api/images" [pageSize]="24"
    (kanozaSelect)="onSelect($event.detail.item)" />`,
})
export class GalleryComponent {
  onSelect(item: unknown) { console.log(item); }
}
```

Props, events and methods are the same in every wrapper; see [API.md](API.md). In React and Angular, object and function props (`items`, `provider`, `requestHeaders`, `urlResolver`, …) are set as element properties, so they work without serialising to attributes.

**Server-side rendering:** importing any package on the server is safe (a build check imports each one in plain Node). The element itself renders only in the browser, so in Next.js or Nuxt render it in a client-only component.

## Route A: run a sample backend

All three serve the images in `backend/sample-images/` by default and listen on a fixed port, so the sample apps can find them.

```bash
# Python (FastAPI), port 8081
cd backend/python
pip install -e ".[azure,s3]"
python -m uvicorn app.main:app_factory --factory --port 8081

# C# (ASP.NET Core, .NET 10), port 8082
cd backend/dotnet
dotnet run --project ImageLibrary.Api --urls http://localhost:8082

# Java (Spring Boot 3.4, Java 17), port 8083
cd backend/java
mvn spring-boot:run
```

Serve your own folder with `LOCAL_ROOT=/path/to/images`. Serve a cloud container with `STORAGE_PROVIDER=azure` or `s3` and the variables in [backend/README.md](../backend/README.md); the browser then never sees a credential.

**Allow your app's origin (CORS).** The backends only accept the origins listed in `CORS_ORIGINS` (default: `http://localhost:5173`, the React sample). Add your own, comma-separated, exact origins:

```bash
CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175 python -m uvicorn app.main:app_factory --factory --port 8081
```

Then try the sample apps against it:

```bash
npm install
npm run build
npm run dev            # React sample on http://localhost:5173
```

Each sample app (`apps/demo-react`, `apps/demo-vue`, `apps/demo-angular`) has the same controls: a source picker, a **backend picker** (Python 8081, C# 8082, Java 8083, or a custom URL), a theme switcher (default, the Sass-compiled Harbour brand, dark) and a details-panel toggle. With no backend running, the *URL array* source shows built-in sample data, and `npm run mock-cloud` stands in for S3, Azure and an HTTP backend on port 9100.

Address-bar options (same in all three apps):

| Query | Effect |
| --- | --- |
| `?api=https://host/api/images` | Use this HTTP backend (selects the custom URL) |
| `?source=array\|s3\|azure\|http` | Choose the source |
| `?backend=python\|csharp\|java` | Choose a reference backend (with `source=http`) |
| `?mode=dark` | Dark theme |
| `?theme=brand` | The Sass-compiled brand theme |
| `?layout=carousel` | The page itself is the carousel (`layout="carousel"`) |
| `?layout=viewer-carousel` | Grid with the carousel viewer popup (`viewer-layout="carousel"`) |
| `?metadata=1` | Open the viewer with the details panel showing |
| `?open=N` | Open image N as soon as the grid is ready |

## Route B: bring your own API

Implement one `GET` route that returns the shape in [contract.md](contract.md):

```json
{
  "folders": [{ "id": "city/", "name": "city" }],
  "items": [{ "id": "city/bridge.jpg", "src": "/api/images/file?path=city/bridge.jpg", "title": "bridge.jpg" }],
  "page": 1,
  "pageSize": 24,
  "totalCount": 137
}
```

The component sends `?path=&page=&pageSize=&token=&q=`, and you answer with the matching page. Relative `src` values resolve against the endpoint, so a `/file` route on the same server works. For authentication, pass `with-credentials` (cookies) or set `requestHeaders` (for example a bearer token). The shared fixtures in [backend/contract-fixtures](../backend/contract-fixtures/README.md) are exact request/response pairs you can test your server against.

## Direct cloud sources

No SDK and no secret in the browser. The component calls the storage listing API and accepts only public or time-limited URLs.

```html
<kanoza-image-library source="s3" endpoint="https://my-bucket.s3.eu-west-1.amazonaws.com"></kanoza-image-library>
<kanoza-image-library source="azure" endpoint="https://acct.blob.core.windows.net/images" sas-token="sv=...&sp=rl&se=...&sig=..."></kanoza-image-library>
```

For private data, use a backend (Route A or B) instead.

## Checklists

Most "it shows nothing" problems are one of these.

### CORS

- [ ] The server allows your page's **exact origin** (scheme, host, port). `localhost` and `127.0.0.1` are different origins.
- [ ] Methods: `GET` and `HEAD`. Headers you send (for example `Authorization`) are listed in `Access-Control-Allow-Headers`.
- [ ] With `with-credentials`, the server returns the specific origin (not `*`) and `Access-Control-Allow-Credentials: true`.
- [ ] **S3:** bucket CORS rules allow `GET, HEAD` from your origin and expose `ETag`.
- [ ] **Azure:** the storage account's Blob service CORS allows `GET, HEAD` from your origin; allowed headers `*`, max age 3600.
- [ ] The browser console says "blocked by CORS policy"? The component reports it as `kanoza-error` with code `CORS`.

### Azure SAS

- [ ] Permissions **read and list** (`sp=rl`), resource type container (`sr=c`).
- [ ] The expiry (`se=`) is in the future, and short. The component reads it and refreshes one minute early if you supply a function that mints a new token.
- [ ] Use HTTPS only (`spr=https`) and restrict by IP if you can.
- [ ] Never ship an account key or a long-lived SAS in a public page. For private data use a backend.

### S3 presigned and public access

- [ ] Public bucket: the policy allows `s3:GetObject` and `s3:ListBucket` for everyone, or you serve through CloudFront.
- [ ] Private bucket: pass `listUrlResolver` (signs the listing request) and `urlResolver` (returns `{ src, expiresAt }` per key). Sign on your server, never in the browser.
- [ ] Presigned URLs must stay valid until the visitor leaves; return `expiresAt` so the component renews them early.
- [ ] S3-compatible stores (MinIO, Cloudflare R2): set `endpoint` to the bucket URL and `public-base-url` if images are served from elsewhere.

### Your own API

- [ ] Folder ids end with `/`; search returns `folders: []`.
- [ ] Return `totalCount` for numbered pages, or `nextToken` for next/previous.
- [ ] Error responses carry a short plain-text `message`; it is shown to the visitor (200 characters at most).
- [ ] Do not put secrets in `src` URLs that outlive the session.
