import { expect, test, type Page } from '@playwright/test';

const world = (page: Page) => page.locator('#engine-world');
const progress = (page: Page) => world(page).getAttribute('data-progress').then(Number);
const frame = (page: Page) => world(page).getAttribute('data-frame').then(Number);
const scrollTo = (page: Page, p: number) => page.evaluate(p => window.scrollTo(0, p * (document.querySelector('#journey')!.clientHeight - innerHeight)), p);

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.locator('[data-skip-arrival]').click({ timeout: 5000 }).catch(() => {});
  await expect(world(page)).toHaveAttribute('data-renderer', 'film', { timeout: 30000 });
  return errors;
}

test('the homepage plays the wide Arctic film on desktop, with no 3D engine and no errors', async ({ page }) => {
  const errors = await open(page);
  await expect(world(page)).toHaveAttribute('data-set', 'landscape');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Less busywork\.\s*More possibility\./);
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).join(' '));
  expect(loaded).toContain('/film/landscape/');
  expect(loaded).not.toContain('/film/portrait/');
  expect(loaded).not.toMatch(/engine-portal|three\.module/);
  expect(errors).toEqual([]);
});

test('scrolling scrubs the film and the chapters, ending on the polar bear', async ({ page }) => {
  await open(page);
  await scrollTo(page, .5);
  await expect.poll(() => progress(page)).toBeGreaterThan(.48);
  await expect(page.locator('#chapter-label')).toContainText(/optimize/i);
  const middle = await frame(page);
  await scrollTo(page, 1);
  await expect.poll(() => progress(page)).toBeGreaterThan(.98);
  expect(await frame(page)).toBeGreaterThan(middle);
  await expect(world(page)).toHaveAttribute('data-bear', 'visible');
  await expect(page.locator('#chapter-number')).toHaveText('04 / 04');
});

test('chapter buttons jump along the film', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Go to Kit' }).click();
  await expect.poll(() => progress(page)).toBeGreaterThan(.6);
  await expect(page.locator('#chapter-label')).toContainText(/kit/i);
});

test('with motion off the film still follows the scroll, cutting straight to each frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await open(page);
  await expect(page.locator('#motion-toggle')).toHaveAttribute('aria-pressed', 'true');
  await scrollTo(page, .75);
  await expect.poll(() => progress(page)).toBeGreaterThan(.7);
  await expect(page.locator('.film-snow')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('gets the vertical film, with no sideways scroll', async ({ page }) => {
    const errors = await open(page);
    await expect(world(page)).toHaveAttribute('data-set', 'portrait');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await scrollTo(page, 1);
    await expect.poll(() => progress(page)).toBeGreaterThan(.98);
    expect(errors).toEqual([]);
  });
});
