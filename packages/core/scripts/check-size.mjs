// Fails when a gzipped, minified bundle exceeds its budget (architecture.md). Minified because that
// is what a consumer's bundler ships; `lit` stays an external import and is not counted.
// Two budgets: the grid (always loaded) and the viewer (lazy-loaded on first open, plus the optional EXIF reader).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { transformSync } from 'esbuild';

// Cloud sources load on demand: a provider plus the listing helpers it shares with the other one.
const SHARED = ['providers/cloud-http.js', 'providers/cloud-listing.js', 'providers/cloud-xml.js'];
const CLOUD = new Set([...SHARED, 'providers/s3-provider.js', 'providers/azure-provider.js', 'providers/http-provider.js']);
const BUDGETS = [
  { name: 'grid', limit: 15 * 1024, includes: (file) => !file.startsWith('viewer/') && !CLOUD.has(file) },
  { name: 'viewer (lazy)', limit: 12 * 1024, includes: (file) => file.startsWith('viewer/') },
  { name: 'S3 source (lazy)', limit: 2.5 * 1024, includes: (file) => [...SHARED, 'providers/s3-provider.js'].includes(file) },
  { name: 'HTTP source (lazy)', limit: 2.5 * 1024, includes: (file) => ['providers/cloud-http.js', 'providers/http-provider.js'].includes(file) },
  { name: 'Azure source (lazy)', limit: 2.5 * 1024, includes: (file) => [...SHARED, 'providers/azure-provider.js'].includes(file) },
];

const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, { recursive: true, withFileTypes: false })
  .map((name) => String(name).replaceAll('\\', '/'))
  .filter((name) => name.endsWith('.js'));

let failed = false;
for (const { name, limit, includes } of BUDGETS) {
  const code = files
    .filter(includes)
    .map((file) => transformSync(readFileSync(new URL(file, dist), 'utf8'), { minify: true, format: 'esm', target: 'es2022' }).code)
    .join('\n');
  const size = gzipSync(Buffer.from(code)).length;
  console.log(`${name}: ${size} B gzip (budget ${limit} B)`);
  if (size > limit) failed = true;
}
if (failed) {
  console.error('Size budget exceeded');
  process.exit(1);
}
