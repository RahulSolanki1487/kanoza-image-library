// Regenerates the README screenshots in docs/screenshots from the React sample app with the CC0 / public-domain photos in apps/demo-shared/public/images.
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

// `element: true` captures just the component (no sample-app header); the others are the whole viewport.
const shots = [
  { name: 'grid-light', query: '', size: { width: 1200, height: 900 }, element: true },
  { name: 'grid-dark', query: 'mode=dark', size: { width: 1200, height: 900 }, element: true },
  { name: 'grid-brand', query: 'theme=brand', size: { width: 1200, height: 900 }, element: true },
  { name: 'viewer', query: 'open=3', size: { width: 1200, height: 820 }, viewer: true },
  { name: 'viewer-details', query: 'open=3&metadata=1', size: { width: 1200, height: 820 }, viewer: true },
  { name: 'viewer-carousel', query: 'layout=viewer-carousel&open=3&metadata=1', size: { width: 1440, height: 900 }, viewer: true },
  { name: 'carousel-page', query: 'layout=carousel&metadata=1', size: { width: 1280, height: 900 }, element: true, viewer: true },
  { name: 'mobile', query: 'theme=brand', size: { width: 390, height: 780 }, element: true },
  { name: 'mobile-viewer', query: 'open=3&metadata=1', size: { width: 390, height: 780 }, viewer: true },
  { name: 'mobile-carousel-page', query: 'layout=carousel', size: { width: 390, height: 844 }, element: true, viewer: true },
  { name: 'mobile-carousel', query: 'layout=viewer-carousel&open=3&metadata=1', size: { width: 390, height: 844 }, viewer: true },
];

await mkdir(outDir, { recursive: true });
const stops = [
  await serve('npx', ['vite', 'preview', '--port', '5173', '--strictPort'], join(root, 'apps/demo-react'), APP),
];
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
try {
  for (const shot of shots) {
    const page = await browser.newPage({ viewport: shot.size, deviceScaleFactor: 2 });
    await page.goto(`${APP}?${shot.query}`);
    await page.waitForSelector(shot.viewer ? '.kz-viewer img' : '.kz-cell img');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600); // let the viewer's strip and image settle
    const path = join(outDir, `${shot.name}.png`);
    if (shot.element) await page.locator('kanoza-image-library').screenshot({ path });
    else await page.screenshot({ path });
    console.log(`wrote docs/screenshots/${shot.name}.png`);
    await page.close();
  }
} finally {
  await browser.close();
  stops.forEach((stop) => stop());
}
