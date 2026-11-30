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

test('the homepage renders the wide WebGL2 snow world on desktop with clean chrome and zero errors', async ({ page }) => {
  const errors = await open(page);
  await expect(world(page)).toHaveAttribute('data-set', 'landscape');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Less busywork\.\s*More business\./);
  await expect(page.locator('#engine-world video')).toHaveCount(0);
  await expect(page.locator('.film-snow')).toHaveCount(0);
  await expect(page.locator('#concierge-video-toggle')).toHaveCount(0);
  await expect(page.locator('.engine-navigation a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('#motion-toggle')).toHaveCount(0);
  await expect(page.locator('#chapter-number')).toHaveCount(0);
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).join(' '));
  expect(loaded).toContain('/film/landscape/');
  expect(loaded).not.toContain('/film/portrait/');
  expect(errors).toEqual([]);
});

test('scrolling scrubs the snow world and updates active chapters cleanly', async ({ page }) => {
  await open(page);
  await scrollTo(page, .5);
  await expect.poll(() => progress(page)).toBeGreaterThan(.48);
  await expect(world(page)).toHaveAttribute('data-chapter', '2');
  const middle = await frame(page);
  await scrollTo(page, 1);
  await expect.poll(() => progress(page)).toBeGreaterThan(.98);
  expect(await frame(page)).toBeGreaterThan(middle);
  await expect(world(page)).toHaveAttribute('data-chapter', '4');
});

test('chapter navigation jumps along the journey', async ({ page }) => {
  await open(page);
  await page.locator('.chapter-navigation button[data-chapter="3"]').click();
  await expect.poll(() => progress(page)).toBeGreaterThan(.6);
  await expect(world(page)).toHaveAttribute('data-chapter', '3');
});

test('with reduced motion the snow world still follows the scroll cleanly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await open(page);
  await scrollTo(page, .75);
  await expect.poll(() => progress(page)).toBeGreaterThan(.7);
  await expect(page.locator('.film-snow')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('gets the matched vertical snow world, uncluttered mobile layout, and zero sideways scroll', async ({ page }) => {
    const errors = await open(page);
    await expect(world(page)).toHaveAttribute('data-set', 'portrait');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await scrollTo(page, 1);
    await expect.poll(() => progress(page)).toBeGreaterThan(.98);
    expect(errors).toEqual([]);
  });
});
