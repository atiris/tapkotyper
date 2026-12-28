import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createProfile, editProfile } from './helpers';

const line: string = JSON.parse(readFileSync('public/i18n/en.json', 'utf8')).level.computerLayoutWindows;

test.use({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36' });

test('a key card names a computer switched to another keyboard instead of a cross', async ({ page }) => {
  await createProfile(page, 'Ema', 'sk-qwertz');
  await editProfile(page, "p.progress.introducedKeys = ['f', 'j']; p.progress.unlockedKeys = ['f', 'j', 'š']; p.progress.scenesSeen.push('key-escape');");
  await page.locator('.level-node.current').first().click({ force: true });
  const card = page.locator('.newkey-card[data-sample="š"]');
  await card.waitFor();
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', bubbles: true, cancelable: true })));
  await expect(card.locator('.newkey-layout')).toHaveText(line.replace('{layout}', 'English US (QWERTY)'));
  await expect(card.locator('.newkey-mark')).toHaveCount(0);
  await expect(page.locator('.kb-layout.flagged')).toHaveCount(1);
});
