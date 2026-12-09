// Importing any package in plain Node (no window, no document) must not throw, so it is safe to import on a server.
// Run after `npm run build`.
const targets = [
  '@kanoza/image-library',
  '@kanoza/image-library/define',
  '@kanoza/image-library-react',
  '@kanoza/image-library-vue',
  '@kanoza/image-library-angular',
];

if (typeof window !== 'undefined' || typeof document !== 'undefined') {
  throw new Error('This check must run without a DOM.');
}

// Partially compiled Angular libraries are linked by the Angular build; outside it (as here) the JIT compiler stands in.
await import('@angular/compiler');

let failed = false;
for (const target of targets) {
  try {
    await import(target);
    console.log(`ok    ${target}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL  ${target}: ${error instanceof Error ? error.message : error}`);
  }
}
process.exit(failed ? 1 : 0);
