import { defineConfig } from 'vitest/config';

// @lit/react ships a separate server build chosen by the "node" export condition; the tests run a DOM, so use the browser one.
export default defineConfig({
  resolve: { conditions: ['browser', 'import', 'module', 'default'] },
  test: { environment: 'happy-dom', include: ['test/**/*.test.{ts,tsx}'], server: { deps: { inline: [/@lit\/react/] } } },
});
