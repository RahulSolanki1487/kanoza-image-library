import { expect, test } from '@playwright/test';
import { appUrl, frameworkNames, MOCK_API } from './apps';

test.use({ viewport: { width: 360, height: 760 }, hasTouch: true });

// The compact layout from docs/design (Mobile): one density button, folder chips, three columns, simple pager.
for (const framework of frameworkNames) {
  test(`${framework}: phone grid uses the compact layout`, async ({ page }) => {
    await page.goto(appUrl(framework, `api=${encodeURIComponent(MOCK_API)}`));
    await expect(page.locator('.kz-cell').first()).toBeVisible();

    await expect(page.locator('.kz-density')).toBeHidden();
    const cycle = page.getByRole('button', { name: 'Change density' });
    await expect(cycle).toBeVisible();
    expect((await cycle.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    const chip = page.locator('.kz-folder').first();
    expect((await chip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(await chip.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).not.toBe('0px');
  });

  test(`${framework}: phone grid has three columns, a Previous / Page x of y / Next pager, and the density button changes columns`, async ({ page }) => {
    await page.goto(appUrl(framework));
    await expect(page.locator('.kz-cell').first()).toBeVisible();
    const columns = () => page.locator('.kz-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(await columns()).toBe(3);

    const pager = page.getByRole('navigation', { name: 'Pagination' });
    await expect(pager.getByText('Page 1 of 2')).toBeVisible();
    await expect(pager.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await expect(pager.getByRole('button', { name: 'Next' })).toBeEnabled();
    await expect(pager.locator('.kz-pager__num').first()).toBeHidden();

    await page.getByRole('button', { name: 'Change density' }).click(); // medium -> large
    expect(await columns()).toBe(2);
  });
}
