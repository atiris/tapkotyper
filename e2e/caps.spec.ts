import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { createProfile, typeChar } from './helpers';

const line: string = JSON.parse(readFileSync('public/i18n/en.json', 'utf8')).level.capsLock;

const due = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>('.kb-guide')?.dataset.next ?? '');

/** The due letter as the browser sends it with Caps Lock on. */
const typeCapsed = async (page: Page) => page.evaluate((key) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, modifierCapsLock: true, bubbles: true }));
}, (await due(page)).toUpperCase());

test('Caps Lock is named on a key card and in a level, and costs nothing', async ({ page }) => {
  await createProfile(page, 'Ema');
  await page.locator('.level-node.current').first().click({ force: true });
  // The cards before the first key card: a control key takes its own key, others the space bar.
  const card = page.locator('.newkey-card[data-sample]:not([data-sample=" "])');
  for (let i = 0; i < 20 && !(await card.count()); i++) {
    const control = await page.locator('.controlkey-card').getAttribute('data-key', { timeout: 100 }).catch(() => null);
    await page.keyboard.press(control ?? 'Space');
    await page.waitForTimeout(400);
  }
  await typeCapsed(page);
  await expect(card.locator('.newkey-type')).toContainText(line);
  await expect(card.locator('.newkey-mark')).toHaveCount(0);
  await expect(page.locator('.kb-key.warn')).toHaveCount(1);
  for (let i = 0; i < 40 && (await page.locator('.overlay').count()); i++) {
    const sample = await card.getAttribute('data-sample', { timeout: 100 }).catch(() => null);
    await (sample ? typeChar(page, sample) : page.keyboard.press('Space'));
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.kb-key.warn')).toHaveCount(0);
  await expect.poll(() => due(page)).toMatch(/\p{L}/u);
  const letter = await due(page);
  await typeCapsed(page);
  await expect(page.locator('.level-screen')).toContainText(line);
  await expect(page.locator('.kb-key.warn')).toHaveCount(1);
  // The target has not moved on.
  expect(await due(page)).toBe(letter);
  await typeChar(page, letter);
  await expect(page.locator('.kb-key.warn')).toHaveCount(0);
  await expect(page.locator('.level-screen .bubble:not(.hidden)', { hasText: line })).toHaveCount(0);
});
