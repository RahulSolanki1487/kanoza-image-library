import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { appUrl, frameworkNames } from './apps';

// The sample data has 16 photos and a page size of 12, so the strip overflows on every screen.
for (const framework of frameworkNames) {
  test(`${framework}: layout=carousel turns the page itself into the carousel`, async ({ page }) => {
    await page.goto(appUrl(framework, 'layout=carousel&metadata=1'));
    const viewer = page.locator('.kz-viewer[data-inline]');
    await expect(viewer).toBeVisible();
    await expect(page.locator('.kz-grid')).toHaveCount(0);
    await expect(viewer.locator('.kz-strip__thumb')).toHaveCount(12);
    await expect(viewer.locator('.kz-panel')).toBeVisible();
    await expect(viewer.getByRole('button', { name: 'Close' })).toHaveCount(0);
    // A fitted image keeps a small margin from every edge of the stage.
    const gaps = await viewer.evaluate((el) => {
      const s = el.querySelector('.kz-viewer__stage')!.getBoundingClientRect();
      const i = el.querySelector('.kz-viewer__img')!.getBoundingClientRect();
      return [i.left - s.left, i.top - s.top, s.right - i.right, s.bottom - i.bottom];
    });
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(1.5);
    const title = viewer.locator('.kz-viewer__title');
    const first = await title.textContent();
    await viewer.locator('.kz-strip__thumb').nth(3).click();
    await expect(title).not.toHaveText(first ?? '');
    await page.keyboard.press('Escape');
    await expect(viewer).toBeVisible();
    // Choosing grid in the dropdown brings the grid back.
    await page.getByLabel('Layout').selectOption('default');
    await expect(page.locator('.kz-grid')).toBeVisible();
    await expect(page.locator('.kz-viewer')).toHaveCount(0);
    await page.getByLabel('Layout').selectOption('carousel');
    await expect(page.locator('.kz-viewer[data-inline]')).toBeVisible();
  });

  test(`${framework}: carousel layout shows the big image, a thumbnail strip and the details panel`, async ({ page }) => {
    await page.goto(appUrl(framework, 'layout=viewer-carousel&open=3&metadata=1'));
    const viewer = page.locator('.kz-viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer).toHaveAttribute('data-layout', 'carousel');
    await expect(viewer.locator('.kz-viewer__img')).toBeVisible();
    await expect(viewer.locator('.kz-strip__thumb')).toHaveCount(12);
    await expect(viewer.locator('.kz-panel')).toBeVisible();
    await expect(viewer.locator('.kz-strip__thumb[aria-current="true"]')).toHaveAttribute('aria-label', /.+/);
  });

  test(`${framework}: clicking a thumbnail changes the image, and the strip buttons scroll it`, async ({ page }) => {
    await page.goto(appUrl(framework, 'layout=viewer-carousel&open=1'));
    const viewer = page.locator('.kz-viewer');
    await expect(viewer).toBeVisible();
    const title = viewer.locator('.kz-viewer__title');
    const first = await title.textContent();

    await viewer.locator('.kz-strip__thumb').nth(4).click();
    await expect(title).not.toHaveText(first ?? '');
    await expect(viewer.locator('.kz-strip__thumb').nth(4)).toHaveAttribute('aria-current', 'true');

    const track = viewer.locator('.kz-strip__track');
    const before = await track.evaluate((el) => el.scrollLeft);
    await viewer.getByRole('button', { name: 'Next images' }).click();
    await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
    await expect(viewer.getByRole('button', { name: 'Previous images' })).toBeEnabled();
  });

  test(`${framework}: arrow keys move through images and keep the current thumbnail in view`, async ({ page }) => {
    await page.goto(appUrl(framework, 'layout=viewer-carousel&open=1'));
    await expect(page.locator('.kz-viewer')).toBeVisible();
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
    const active = page.locator('.kz-strip__thumb[aria-current="true"]');
    await expect(active).toHaveAttribute('aria-label', /.+/);
    await expect(active).toBeInViewport({ ratio: 0.9 });
  });

  for (const layout of ['default', 'viewer-carousel']) {
    test(`${framework}: the ${layout} viewer stays open when navigation crosses onto the next page`, async ({ page }) => {
      await page.goto(appUrl(framework, `layout=${layout}&open=12`)); // the last image of page 1 (12 per page)
      const viewer = page.locator('.kz-viewer');
      await expect(viewer).toBeVisible();
      await page.keyboard.press('ArrowRight');
      await expect(viewer.locator('.kz-viewer__position')).toHaveText(/Image 13 of 16/);
      await expect(viewer).toBeVisible();
      await expect(viewer.locator('.kz-viewer__img')).toBeVisible();
      if (layout === 'viewer-carousel') await expect(viewer.locator('.kz-strip__thumb[aria-current="true"]')).toBeInViewport({ ratio: 0.9 });
      await page.keyboard.press('ArrowLeft');
      await expect(viewer.locator('.kz-viewer__position')).toHaveText(/Image 12 of 16/);
      await expect(viewer).toBeVisible();
    });
  }
}

for (const theme of ['', 'mode=dark', 'theme=brand']) {
  test(`carousel viewer has no axe violations (${theme || 'default'})`, async ({ page }) => {
    await page.goto(appUrl('react', ['layout=viewer-carousel&open=3&metadata=1', theme].filter(Boolean).join('&')));
    await expect(page.locator('.kz-strip__thumb').first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include('.kz-viewer').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('carousel viewer stacks image, strip, tool row and details sheet', async ({ page }) => {
    await page.goto(appUrl('react', 'layout=viewer-carousel&open=3&metadata=1'));
    const viewer = page.locator('.kz-viewer');
    await expect(viewer).toBeVisible();
    const box = async (selector: string) => (await viewer.locator(selector).first().boundingBox())!;
    const stage = await box('.kz-viewer__stage');
    const strip = await box('.kz-strip');
    const tools = await box('.kz-viewer__tools');
    const panel = await box('.kz-panel');
    expect(stage.y + stage.height).toBeLessThanOrEqual(strip.y + 1);
    expect(strip.y + strip.height).toBeLessThanOrEqual(tools.y + 1);
    expect(tools.y + tools.height).toBeLessThanOrEqual(panel.y + 9);
    expect(stage.height).toBeGreaterThan(150);
  });
});
