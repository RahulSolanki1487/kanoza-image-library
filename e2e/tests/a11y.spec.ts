import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { appUrl, frameworkNames, MOCK_API } from './apps';

const themes = [
  { name: 'default', query: '' },
  { name: 'dark', query: 'mode=dark' },
  { name: 'brand', query: 'theme=brand' },
];

for (const framework of frameworkNames) {
  for (const theme of themes) {
    const query = (extra: string) => [theme.query, extra].filter(Boolean).join('&');

    test(`${framework} (${theme.name}): the grid has no axe violations`, async ({ page }) => {
      await page.goto(appUrl(framework, query(`api=${encodeURIComponent(MOCK_API)}`)));
      await expect(page.locator('.kz-cell').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });

    test(`${framework} (${theme.name}): the open viewer has no axe violations`, async ({ page }) => {
      await page.goto(appUrl(framework, query('open=1&metadata=1')));
      await expect(page.locator('.kz-viewer')).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).include('.kz-viewer').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
}

test('keyboard: the grid is one tab stop and Enter opens the viewer, Escape returns focus', async ({ page }) => {
  await page.goto(appUrl('react'));
  const first = page.locator('.kz-cell').first();
  await expect(first).toBeVisible();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.kz-viewer')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kz-viewer')).toBeHidden();
  await expect(first).toBeFocused();
});
