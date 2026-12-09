// Fails when the gzipped JavaScript exceeds its budget (architecture.md: core <= 15 KB gzip,
// excluding lit, which stays an external import). Counts every emitted .js file.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 15 * 1024;
const dist = new URL('../dist/', import.meta.url);
const files = readdirSync(dist, { recursive: true, withFileTypes: false })
  .map(String)
  .filter((name) => name.endsWith('.js'));
const gzipped = gzipSync(Buffer.concat(files.map((name) => readFileSync(new URL(name, dist))))).length;
console.log(`${files.length} files: ${gzipped} B gzip (budget ${BUDGET_BYTES} B)`);
if (gzipped > BUDGET_BYTES) {
  console.error('Size budget exceeded');
  process.exit(1);
}
