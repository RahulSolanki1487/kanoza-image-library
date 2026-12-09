// Fails when the gzipped entry point exceeds its budget (architecture.md: core <= 15 KB gzip, excluding lit).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 15 * 1024;
const entry = new URL('../dist/index.js', import.meta.url);
const gzipped = gzipSync(readFileSync(entry)).length;
console.log(`dist/index.js: ${gzipped} B gzip (budget ${BUDGET_BYTES} B)`);
if (gzipped > BUDGET_BYTES) {
  console.error('Size budget exceeded');
  process.exit(1);
}
