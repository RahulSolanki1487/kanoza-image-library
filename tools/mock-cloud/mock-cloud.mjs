// A tiny in-memory imitation of an S3 bucket and an Azure Blob container, just enough of the list
// and get calls for the component's providers. Pure: no sockets, so tests call `handle` directly and
// `server.mjs` wraps it in an HTTP server for the demo.
//
//   S3 (path style):  GET {origin}/s3/?list-type=2&prefix=&delimiter=/&max-keys=&continuation-token=
//                     GET {origin}/s3/{key}
//   Azure container:  GET {origin}/azure/images?restype=container&comp=list&prefix=&delimiter=/&maxresults=&marker=&{sas}
//                     GET {origin}/azure/images/{key}?{sas}
//
// A SAS token is accepted when it has a `sig` and its `se` (expiry) is in the future.

const FOLDERS = {
  '': ['cover.svg'],
  'nature/': ['aurora', 'canyon', 'dunes', 'fjord', 'glacier', 'harbor', 'island', 'jungle', 'lagoon', 'meadow', 'oasis', 'peak'],
  'nature/raw/': ['raw-one', 'raw-two', 'raw-three'],
  'city/': ['bridge', 'cafe', 'dusk', 'elevator', 'forum', 'garden', 'harbor-lights', 'market'],
  'people/': ['crowd', 'duo', 'group', 'portrait', 'smile'],
};

/** Every object in the pretend store, sorted by key like a real listing. */
function buildObjects() {
  const objects = [];
  for (const [prefix, names] of Object.entries(FOLDERS)) {
    for (const name of names) {
      const key = name.includes('.') ? `${prefix}${name}` : `${prefix}${name}.svg`;
      objects.push({ key, type: 'image/svg+xml' });
    }
  }
  // Things that are not images: the provider's filter must skip them.
  objects.push({ key: 'notes.txt', type: 'text/plain' }, { key: 'nature/data.json', type: 'application/json' });
  objects.push({ key: 'people/', type: 'application/x-directory' }); // a console-created "folder" placeholder
  return objects.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

const hash = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

function svgFor(key) {
  const hue = hash(key) % 360;
  const label = key.slice(key.lastIndexOf('/') + 1).replace(/\.svg$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 55%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 70% 35%)"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="880" cy="230" r="90" fill="rgb(255 255 255 / .55)"/><text x="60" y="740" font-family="sans-serif" font-size="56" fill="white">${label}</text></svg>`;
}

const xmlEscape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'ETag' };
const MODIFIED = '2026-03-14T09:30:00.000Z';

/** One slice of a listing: keys and rolled-up prefixes under `prefix`, starting after the opaque `marker`. */
function slice(objects, { prefix, delimiter, limit, marker }) {
  const entries = [];
  const seen = new Set();
  for (const object of objects) {
    if (!object.key.startsWith(prefix)) continue;
    const rest = object.key.slice(prefix.length);
    const cut = delimiter ? rest.indexOf(delimiter) : -1;
    if (cut >= 0) {
      const common = prefix + rest.slice(0, cut + 1);
      if (!seen.has(common)) {
        seen.add(common);
        entries.push({ prefix: common });
      }
    } else {
      entries.push({ object });
    }
  }
  const start = marker ? Number(Buffer.from(marker, 'base64').toString().replace('i:', '')) : 0;
  const page = entries.slice(start, start + limit);
  const end = start + page.length;
  return { page, next: end < entries.length ? Buffer.from(`i:${end}`).toString('base64') : undefined };
}

function xml(status, body) {
  return { status, headers: { ...CORS, 'content-type': 'application/xml' }, body: `<?xml version="1.0" encoding="utf-8"?>${body}` };
}

export function createMockCloud({ now = () => Date.now() } = {}) {
  const objects = buildObjects();

  function listS3(params) {
    const limit = Math.min(Number(params.get('max-keys') ?? 1000), 1000);
    const { page, next } = slice(objects, {
      prefix: params.get('prefix') ?? '',
      delimiter: params.get('delimiter') ?? '',
      limit,
      marker: params.get('continuation-token') ?? '',
    });
    const contents = page
      .filter((entry) => entry.object)
      .map(({ object }) => `<Contents><Key>${xmlEscape(object.key)}</Key><LastModified>${MODIFIED}</LastModified><ETag>&quot;${hash(object.key).toString(16)}&quot;</ETag><Size>${svgFor(object.key).length}</Size><StorageClass>STANDARD</StorageClass></Contents>`)
      .join('');
    const prefixes = page.filter((entry) => entry.prefix).map((entry) => `<CommonPrefixes><Prefix>${xmlEscape(entry.prefix)}</Prefix></CommonPrefixes>`).join('');
    return xml(200, `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>demo</Name><Prefix>${xmlEscape(params.get('prefix') ?? '')}</Prefix><KeyCount>${page.length}</KeyCount><MaxKeys>${limit}</MaxKeys><Delimiter>/</Delimiter><IsTruncated>${next ? 'true' : 'false'}</IsTruncated>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ''}${contents}${prefixes}</ListBucketResult>`);
  }

  function listAzure(params) {
    const limit = Math.min(Number(params.get('maxresults') ?? 5000), 5000);
    const { page, next } = slice(objects, {
      prefix: params.get('prefix') ?? '',
      delimiter: params.get('delimiter') ?? '',
      limit,
      marker: params.get('marker') ?? '',
    });
    const blobs = page
      .map((entry) =>
        entry.object
          ? `<Blob><Name>${xmlEscape(entry.object.key)}</Name><Properties><Last-Modified>Sat, 14 Mar 2026 09:30:00 GMT</Last-Modified><Etag>0x${hash(entry.object.key).toString(16)}</Etag><Content-Length>${svgFor(entry.object.key).length}</Content-Length><Content-Type>${entry.object.type}</Content-Type><AccessTier>Hot</AccessTier></Properties></Blob>`
          : `<BlobPrefix><Name>${xmlEscape(entry.prefix)}</Name></BlobPrefix>`,
      )
      .join('');
    return xml(200, `<EnumerationResults ServiceEndpoint="http://mock/azure/" ContainerName="images"><Prefix>${xmlEscape(params.get('prefix') ?? '')}</Prefix><MaxResults>${limit}</MaxResults><Delimiter>/</Delimiter><Blobs>${blobs}</Blobs><NextMarker>${next ?? ''}</NextMarker></EnumerationResults>`);
  }

  function sasProblem(params) {
    if (!params.get('sig')) return xml(403, '<Error><Code>AuthenticationFailed</Code><Message>Server failed to authenticate the request.</Message></Error>');
    const expiry = Date.parse(params.get('se') ?? '');
    if (Number.isNaN(expiry) || expiry <= now()) {
      return xml(403, '<Error><Code>AuthenticationFailed</Code><AuthenticationErrorDetail>Signature not valid in the specified time frame</AuthenticationErrorDetail></Error>');
    }
    return undefined;
  }

  /** `request` is `{ method, url }` with an absolute URL. */
  function handle({ method = 'GET', url }) {
    const target = new URL(url);
    if (method === 'OPTIONS') return { status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET, HEAD' }, body: '' };
    const params = target.searchParams;
    const path = decodeURIComponent(target.pathname);
    if (path === '/s3' || path === '/s3/') {
      return params.get('list-type') === '2' ? listS3(params) : xml(400, '<Error><Code>InvalidRequest</Code></Error>');
    }
    if (path.startsWith('/s3/')) return objectResponse(path.slice(4));
    if (path === '/azure/images' || path === '/azure/images/') {
      return sasProblem(params) ?? (params.get('comp') === 'list' ? listAzure(params) : xml(400, '<Error><Code>InvalidQueryParameterValue</Code></Error>'));
    }
    if (path.startsWith('/azure/images/')) return sasProblem(params) ?? objectResponse(path.slice('/azure/images/'.length));
    return xml(404, '<Error><Code>NoSuchKey</Code></Error>');
  }

  function objectResponse(key) {
    const found = objects.find((object) => object.key === key && object.type === 'image/svg+xml');
    if (!found) return xml(404, '<Error><Code>NoSuchKey</Code></Error>');
    return { status: 200, headers: { ...CORS, 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=300' }, body: svgFor(key) };
  }

  return { handle, objects };
}
