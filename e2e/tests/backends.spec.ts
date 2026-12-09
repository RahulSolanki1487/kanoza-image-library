import { expect, test } from '@playwright/test';
import { appUrl, BACKENDS, frameworkNames } from './apps';

// Search covers the current folder only (see docs/contract.md), so it looks for a file at the root.
// Each reference backend must serve the same sample images, so one suite runs against all three.
// A backend that is not running is skipped locally; CI starts all three and sets E2E_REQUIRE_BACKENDS=1.
for (const [name, url] of Object.entries(BACKENDS)) {
  test.describe(`${name} backend`, () => {
    test.beforeAll(async ({ request }) => {
      const reachable = await request.get(url).then((r) => r.ok(), () => false);
      if (process.env.E2E_REQUIRE_BACKENDS) expect(reachable, `${name} backend must be running at ${url}`).toBe(true);
      test.skip(!reachable, `${name} backend is not running at ${url}`);
    });

    for (const framework of frameworkNames) {
      test(`${framework}: lists the sample images, opens one, and searches`, async ({ page }) => {
        await page.goto(appUrl(framework, `source=http&backend=${name}`));
        await expect(page.locator('.kz-folder').first()).toBeVisible();
        const cells = page.locator('.kz-cell');
        await expect(cells.first()).toBeVisible();

        await cells.first().click();
        await expect(page.locator('.kz-viewer')).toBeVisible();
        await page.keyboard.press('Escape');

        await page.getByLabel('Search').first().fill('cover');
        await expect(page.locator('.kz-cell')).toHaveCount(1);
      });
    }
  });
}
