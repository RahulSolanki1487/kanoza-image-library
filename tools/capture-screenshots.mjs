// Regenerates the README screenshots in docs/screenshots from the React sample app.
// Run after `npm run build && npm run build:demos`:  npm run screenshots
// Set PW_CHANNEL=msedge to use an installed Edge instead of Playwright's Chromium.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs', 'screenshots');
const APP = 'http://localhost:5173/';
const MOCK_API = 'http://localhost:9100/api/images';

/** Starts a process and resolves once `url` answers; the returned function stops it. */
async function serve(command, args, cwd, url) {
  const child = spawn(command, args, { cwd, stdio: 'ignore', shell: process.platform === 'win32' });
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return () => child.kill();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  child.kill();
  throw new Error(`${url} did not start`);
}

const shots = [
  { name: 'grid-light', query: `api=${encodeURIComponent(MOCK_API)}`, size: { width: 1200, height: 820 } },
  { name: 'grid-dark', query: `api=${encodeURIComponent(MOCK_API)}&mode=dark`, size: { width: 1200, height: 820 } },
  { name: 'grid-brand', query: `api=${encodeURIComponent(MOCK_API)}&theme=brand`, size: { width: 1200, height: 820 } },
  { name: 'viewer', query: 'open=3', size: { width: 1200, height: 820 }, viewer: true },
  { name: 'viewer-details', query: 'open=3&metadata=1', size: { width: 1200, height: 820 }, viewer: true },
  { name: 'mobile', query: 'theme=brand', size: { width: 390, height: 780 } },
];

await mkdir(outDir, { recursive: true });
const stops = [
  await serve('node', ['tools/mock-cloud/server.mjs'], root, MOCK_API),
  await serve('npx', ['vite', 'preview', '--port', '5173', '--strictPort'], join(root, 'apps/demo-react'), APP),
];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: shot.size, deviceScaleFactor: 2 });
    await page.goto(`${APP}?${shot.query}`);
    await page.waitForSelector(shot.viewer ? '.kz-viewer img' : '.kz-cell img');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: join(outDir, `${shot.name}.png`) });
    console.log(`wrote docs/screenshots/${shot.name}.png`);
    await page.close();
  }
} finally {
  await browser.close();
  stops.forEach((stop) => stop());
}
