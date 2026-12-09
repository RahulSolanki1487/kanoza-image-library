import { expect, test } from '@playwright/test';
import { appUrl, frameworkNames, MOCK_API } from './apps';

const sources = [
  { name: 'URL array', query: 'source=array' },
  { name: 'S3', query: 'source=s3' },
  { name: 'Azure Blob', query: 'source=azure' },
  { name: 'HTTP contract', query: `api=${encodeURIComponent(MOCK_API)}` },
];

for (const framework of frameworkNames) {
  for (const source of sources) {
    test(`${framework}: ${source.name} lists images and opens the viewer`, async ({ page }) => {
      await page.goto(appUrl(framework, source.query));
      const cells = page.locator('.kz-cell');
      await expect(cells.first()).toBeVisible();
      expect(await cells.count()).toBeGreaterThan(0);

      await cells.first().click();
      const viewer = page.locator('.kz-viewer');
      await expect(viewer).toBeVisible();
      await expect(page.getByTestId('selected')).not.toHaveText('Nothing selected yet');

      await page.keyboard.press('Escape');
      await expect(viewer).toBeHidden();
    });
  }

  test(`${framework}: a folder opens and search narrows the list (HTTP contract)`, async ({ page }) => {
    await page.goto(appUrl(framework, `api=${encodeURIComponent(MOCK_API)}`));
    const folder = page.locator('.kz-folder').first();
    await expect(folder).toBeVisible();
    await folder.click();
    await expect(page.locator('.kz-cell').first()).toBeVisible();

    await page.getByRole('searchbox').or(page.getByLabel('Search')).first().fill('zzz-no-match');
    await expect(page.locator('.kz-cell')).toHaveCount(0);
  });

  test(`${framework}: an unreachable backend shows an error, not a blank page`, async ({ page }) => {
    await page.goto(appUrl(framework, `api=${encodeURIComponent('http://localhost:9/api/images')}`));
    await expect(page.getByRole('alert').first()).toBeVisible();
  });
}
