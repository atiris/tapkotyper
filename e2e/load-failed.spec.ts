import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { createProfile } from './helpers';

/** The routes must see every request: the offline worker would answer some on its own. */
test.use({ serviceWorkers: 'block', locale: 'en-US' });

const en = JSON.parse(readFileSync('public/i18n/en.json', 'utf8'));
const panel = (page: Page) => page.locator('.load-failed');
const retry = (page: Page) => panel(page).locator('.btn.primary');

test('a language file that does not come says so in Slovak and English, and trying again starts', async ({ page }) => {
  await page.route(/\/i18n\/[a-z.]+\.json$/, (route) => route.abort());
  await page.goto('./');
  await expect(panel(page)).toContainText(en.load.failed);
  await expect(panel(page)).toContainText('Nepodarilo sa načítať hru.');
  await expect(panel(page).locator('.modal-x')).toHaveCount(0);
  await page.unroute(/\/i18n\/[a-z.]+\.json$/);
  await retry(page).click();
  await expect(page.locator('.start-card .new-player').first()).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test('a level whose mode does not come shows the panel, Esc goes to the map, trying again brings the level', async ({ page }) => {
  await createProfile(page, 'Ema');
  const chunk = /\/assets\/meadow-[^/]*\.js$/;
  await page.route(chunk, (route) => route.abort());
  await page.locator('.level-node.current').first().click({ force: true });
  await expect(panel(page)).toContainText(en.load.failed);
  await page.keyboard.press('Escape');
  await expect(page.locator('.map-screen')).toBeVisible();
  await page.locator('.level-node.current').first().click({ force: true });
  await expect(panel(page)).toBeVisible();
  await page.unroute(chunk);
  await retry(page).click();
  await expect(page.locator('.level-screen .hud')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test('a level whose word list does not come shows the panel instead of starting', async ({ page }) => {
  const list = /\/words\/[a-z]+\.json$/;
  await page.route(list, (route) => route.abort());
  await createProfile(page, 'Ema');
  await page.locator('.level-node.current').first().click({ force: true });
  await expect(panel(page)).toContainText(en.load.failed);
  await expect(page.locator('.level-screen')).toHaveCount(0);
  await expect(panel(page).getByRole('button', { name: en.end.toMap })).toBeVisible();
  await page.unroute(list);
  await retry(page).click();
  await expect(page.locator('.level-screen .hud')).toBeVisible();
});
