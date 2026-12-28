import { expect, test } from '@playwright/test';
import { playLevel } from './helpers';

const NOTE = /does not keep your progress|neukladá postup/;

test('with site data blocked a guest plays a level and is told once that nothing is kept', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, { get() { throw new DOMException('denied', 'SecurityError'); } });
    }
  });
  await page.goto('./');
  await expect(page.locator('.toast.show')).toHaveText(NOTE);

  await page.locator('.start-screen .top-right').getByRole('button', { name: /Settings for parents|Nastavenia pre/ }).click();
  await page.locator('.confirm .btn:not(.primary)').last().click();
  await expect(page.locator('.data-tab')).toContainText(NOTE);

  await page.goto('./');
  await page.locator('.start-screen .btn.ghost').first().click();
  await page.locator('.level-node').first().click();
  await page.locator('.level-screen').waitFor();
  await expect(page.locator('.toast.show')).toHaveCount(0);
  expect(await playLevel(page, false)).toMatch(/%/);
  expect(errors).toEqual([]);
});
