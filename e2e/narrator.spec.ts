import { expect, test } from '@playwright/test';
import { createProfile, playLevel, untilPlay } from './helpers';
import { sayTime } from '../src/game/pace';

const bubble = '.level-screen .bubble:not(.hidden)';

test('three wrong keys on one letter bring the hint with its finger', async ({ page }) => {
  await createProfile(page, 'Ema');
  await page.locator('.map-side .btn.primary').click();
  await untilPlay(page);
  await expect(page.locator('.kb-guide')).toHaveAttribute('data-next', /./);
  for (let i = 0; i < 3; i++) await page.keyboard.type('q');
  await expect(page.locator(bubble)).toContainText(/finger/);
});

test('the results wait until the closing line is read', async ({ page }) => {
  test.setTimeout(180_000);
  const closing = 'A little robot! He beeped but does not move.';
  await page.goto('./?minActive=8');
  await page.locator('.start-screen').waitFor();
  await page.keyboard.type('supertapkotyper', { delay: 40 });
  await page.locator('.island-junkyard .level-row .level-node').nth(3).click();
  await expect(page.locator('.level-screen.world-junkyard')).toBeVisible();
  // When the line came up, and what the bubble said when the results covered the scene.
  await page.evaluate(({ closing, bubble }) => {
    const seen: { said?: number; covered?: number; line?: string } = {};
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const line = document.querySelector(bubble)?.textContent ?? '';
      if (line === closing) seen.said ??= performance.now();
      if (seen.covered === undefined && document.querySelector('.end-card:not(.journey-panel)')) Object.assign(seen, { covered: performance.now(), line });
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  }, { closing, bubble });
  await playLevel(page, false);
  const seen = await page.evaluate(() => (window as unknown as { seen: { said: number; covered: number; line: string } }).seen);
  // Half a second of room: the line's time runs on the game's frames, the results' on a timer.
  expect(seen.covered - seen.said).toBeGreaterThan(sayTime(closing) * 1000 - 500);
});
