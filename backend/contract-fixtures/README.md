# Contract fixtures

Language-neutral request/response pairs for the HTTP contract in [`docs/contract.md`](../../docs/contract.md). Each file:

- `request`: the call (`method`, `path`, `query` as strings).
- `response`: the status and JSON body a server must return for the sample-images tree below. Servers must include these fields and may add more (`sizeBytes`, `modifiedAt`, `metadata`, ...).
- `expect`: what `HttpImageProvider` must produce from that response. Only the component's tests use this.

The tree the fixtures describe (`backend/sample-images`, arriving with the reference backends):

```
cover.jpg
logo.svg
notes.txt            not an image: never listed
city/bridge.jpg
nature/aurora.jpg
nature/canyon.png
nature/dunes.webp
nature/raw/IMG_0042.heic
```

`list-cursor` and `item-refresh` describe cloud-backed behaviour (cursor paging, signed URLs) and are not part of the local-disk replay.
