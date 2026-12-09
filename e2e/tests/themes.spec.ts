import { expect, test } from '@playwright/test';
import { appUrl, frameworkNames } from './apps';

for (const framework of frameworkNames) {
  test(`${framework}: ?mode=dark switches Bootstrap and the library to dark`, async ({ page }) => {
    await page.goto(appUrl(framework, 'mode=dark'));
    await expect(page.locator('.kz-cell').first()).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
    const bg = await page.locator('.kz-root').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgb(255, 255, 255)');
  });

  test(`${framework}: the Sass-compiled brand theme changes the accent token`, async ({ page }) => {
    await page.goto(appUrl(framework, 'theme=brand'));
    await expect(page.locator('.kz-cell').first()).toBeVisible();
    const accent = await page.locator('kanoza-image-library').first().evaluate((el) => getComputedStyle(el).getPropertyValue('--kz-accent').trim());
    expect(accent).toBe('#0f766e');
  });

  test(`${framework}: the theme switcher changes the theme live`, async ({ page }) => {
    await page.goto(appUrl(framework));
    await page.getByLabel('Theme').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
    await page.getByLabel('Theme').selectOption('brand');
    await expect(page.locator('body')).toHaveAttribute('data-kz-theme', 'harbour');
  });
}
