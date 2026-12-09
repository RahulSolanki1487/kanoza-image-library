# Reference backends

Three equivalent, read-only servers that implement the [HTTP contract](../docs/contract.md) for `<kanoza-image-library source="http">`. Copy the one in your language; they are samples, not a supported service, and are not published anywhere.

| Folder | Stack | Run (from that folder) | Port | Test |
| --- | --- | --- | --- | --- |
| [`python`](python) | FastAPI | `pip install -e ".[azure,s3]"` then `python -m uvicorn app.main:app_factory --factory --port 8081` | 8081 | `pip install -e ".[test]"` then `python -m pytest` |
| [`dotnet`](dotnet) | ASP.NET Core minimal API, .NET 10 | `dotnet run --project ImageLibrary.Api --urls http://localhost:8082` | 8082 | `dotnet test` |
| [`java`](java) | Spring Boot 3.4, Java 17 | `mvn spring-boot:run` (port 8083) | 8083 | `mvn test` |

Then point the component at it: `<kanoza-image-library source="http" endpoint="http://localhost:8081/api/images">`, or in the React demo `?source=http&api=http://localhost:8081/api/images`.

The default sample data is [`sample-images`](sample-images) (nested folders, a large JPEG, PNG, WebP, an SVG, a HEIC the browser cannot show, and a text file that must not be listed). Regenerate it with `python backend/tools/make-sample-images.py` (needs Pillow).

## Configuration

Same variable names in all three (environment variables; for .NET and Java also `--NAME=value` arguments):

| Variable | Default | Meaning |
| --- | --- | --- |
| `STORAGE_PROVIDER` | `local` | `local`, `azure` or `s3` |
| `LOCAL_ROOT` | `../sample-images` (.NET: the repo's `backend/sample-images`) | Folder to serve (`local`) |
| `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_CONTAINER` | none, `images` | `azure` |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT_URL` | none | `s3`; set the endpoint for MinIO and other S3-compatible stores |
| `ACCESS_MODE` | `public` | `signed` makes `src` a time-limited SAS or presigned URL and fills `expiresAt` (links last one hour) |
| `PAGE_SIZE` | `24` | Default page size when the client sends none (hard cap 200) |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins allowed to call the API with credentials |
| `IMAGE_TYPES` | jpg, jpeg, png, gif, webp, avif, svg, heic, heif, tif, tiff | Extensions that count as images |

## What each storage provider does

| | Local disk | Azure Blob | AWS S3 |
| --- | --- | --- | --- |
| Paging | page numbers, `totalCount` known | cursor (`nextToken`), no total | cursor (`nextToken`), no total |
| Folders | real directories, with image counts | blob prefixes, no counts | key prefixes, no counts |
| `src` | `/api/images/file?path=…` (served by the backend with `Range` and `ETag`) | direct blob URL, or SAS when signed | direct URL, or presigned when signed |
| Metadata | size, modified, content type | access tier, ETag | storage class, ETag |

Cloud listings keep requesting until the page is full (up to 10 requests), asking only for what is still missing, so a cursor always resumes right after the last image used.

## Structure (the same in every language)

```
paths        normalise a client path; refuse .., \, drive letters, and symlinks that leave the root
images       what counts as an image; the models stores and service exchange
stores/
  ImageStore    list(request) and stat(path): read-only, no write methods
  FileSource    open(path): only local disk has it; cloud stores return URLs instead
  LocalImageStore, CloudImageStore (written once over an ObjectGateway port)
  AzureGateway, S3Gateway: thin SDK adapters, the only code that touches an SDK
service      validates and clamps input, turns a Listing into the contract JSON
routes       three GET handlers: parse input, call one service, return
config       settings from the environment; a registry picks the store (a new store is a new entry)
```

Clock, settings and the storage gateway are injected, so everything except the two SDK adapters is unit-tested with an in-memory fake. Every backend replays the shared [`contract-fixtures`](contract-fixtures) against the real `sample-images`; a fixture must match field-for-field, servers may add more.

## Safety

- Read-only by design: no write, rename or delete anywhere. Give the storage credential read-only rights (Azure: Storage Blob Data Reader or a list+read SAS; S3: `s3:ListBucket` and `s3:GetObject`).
- Paths are normalised on every route; `..`, backslashes, NUL bytes, drive letters and symlinks that leave the root are refused with `400`.
- Errors carry a short fixed message, never a stack trace or a server path.
- **No authentication by default.** These are samples. The marked place to add it: a FastAPI dependency, `.RequireAuthorization()` on the endpoints, or Spring Security. If you add cookies, keep `CORS_ORIGINS` to your exact site origin.
- `ACCESS_MODE=signed` needs credentials that can sign: an Azure connection string with the account key, or AWS credentials.

## Cloud setup and seeding

Run against Azurite or MinIO (or a real account you own): `python backend/tools/seed.py azure` or `s3` uploads `sample-images` (the only write code in the repo, kept out of the backends), then start a backend with `STORAGE_PROVIDER=azure` or `s3`.

CORS for the images themselves: the browser loads `src` straight from the storage account, so allow `GET, HEAD` from your site on the container or bucket as described in the [package README](../packages/core/README.md#cloud-sources).

## What is and is not verified

- Verified: unit tests in all three languages, the shared fixtures, byte-identical JSON from the three running servers for the same requests, `Range`/`ETag`/`304`/`416` on the file route, and the Azure SDK adapter (Python) against the in-repo mock cloud in `tools/mock-cloud`.
- Not verified against real services: the S3 adapters in all three languages, the Azure adapters in C# and Java, signed URLs, and `seed.py`. They are short, but run your own check before relying on them.
- Symlink-escape tests skip themselves where the account cannot create symlinks (an ordinary Windows user); they run in CI on Linux.
