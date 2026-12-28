import { expect, test } from '@playwright/test';
import { createProfile, NEW_PLAYER } from './helpers';

test('two tabs of one browser show and keep each other\'s progress', async ({ context, page }) => {
  const errors: string[] = [];
  context.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)));
  page.on('pageerror', (e) => errors.push(e.message));
  await createProfile(page, 'Ema');

  // A task link taken in a second tab shows on the first one's map and stays after its save.
  const teacher = await context.newPage();
  await teacher.goto('./#/teacher/tasks/new');
  const form = teacher.locator('.task-form');
  await form.locator('input[type=text]').first().fill('Zvieratá');
  await form.locator('textarea').first().fill('lopta, ruka');
  await form.getByRole('button', { name: 'Save as a new task' }).click();
  const link = await teacher.locator('.task-open textarea').inputValue();
  await teacher.close();
  const second = await context.newPage();
  await second.goto(link);
  await second.locator('.profile-card').click();
  await expect(second.locator('.task-card')).toContainText('Zvieratá');
  await expect(page.locator('.task-card')).toContainText('Zvieratá');
  await page.keyboard.press('F4');
  await second.reload();
  await expect(second.locator('.task-card')).toContainText('Zvieratá');

  // Stars won in the second tab light up on the first one's map.
  await expect(page.locator('.level-node.done')).toHaveCount(0);
  await second.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('tapkotyper:v1')!);
    data.profiles[0].progress.levels['w1-1'] = 3;
    localStorage.setItem('tapkotyper:v1', JSON.stringify(data));
  });
  await expect(page.locator('.level-node.done')).toHaveCount(1);

  // A player made in the second tab appears on the first one's start page and stays after a save there.
  await page.locator('.map-screen header .btn').click();
  await second.goto('./');
  await second.locator(NEW_PLAYER).first().click();
  await second.locator('#np-nick').fill('Adam');
  await second.locator('form button[type=submit]').click();
  await second.locator('.map-screen').waitFor();
  await expect(page.locator('.profile-card')).toHaveCount(2);
  await page.locator('.profile-card', { hasText: 'Ema' }).click();
  await page.locator('.map-screen').waitFor();
  await page.keyboard.press('F4');
  await second.goto('./');
  await expect(second.locator('.profile-card')).toHaveCount(2);
  expect(errors).toEqual([]);
});
