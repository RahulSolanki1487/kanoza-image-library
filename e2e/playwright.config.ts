import { defineConfig } from '@playwright/test';

/** The three sample apps, served from their production builds (run `npm run build && npm run build:demos` first). */
export const APPS = {
  react: { port: 5173, dir: 'apps/demo-react', outDir: 'dist' },
  vue: { port: 5174, dir: 'apps/demo-vue', outDir: 'dist' },
  angular: { port: 5175, dir: 'apps/demo-angular', outDir: 'dist/browser' },
} as const;

// Locally, drive an installed Edge (PW_CHANNEL=msedge) instead of downloading a browser; CI installs Chromium.
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { ...(channel ? { channel } : {}), trace: 'retain-on-failure' },
  webServer: [
    { command: 'node tools/mock-cloud/server.mjs', cwd: '..', url: 'http://localhost:9100/api/images', reuseExistingServer: !process.env.CI },
    ...Object.values(APPS).map((app) => ({
      command: `npx vite preview --port ${app.port} --strictPort --outDir ${app.outDir}`,
      cwd: `../${app.dir}`,
      url: `http://localhost:${app.port}/`,
      reuseExistingServer: !process.env.CI,
    })),
  ],
});
