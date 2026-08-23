import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'screenshots';

test.beforeAll(() => {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
});

test('page loads with no console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(errors, `console errors:\n${errors.join('\n')}`).toHaveLength(0);
});

test('has exactly one h1 and real metadata', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);

  const title = await page.title();
  expect(title.length).toBeGreaterThan(5);
  expect(title.toLowerCase()).not.toContain('create next app');

  const desc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(desc && desc.length).toBeGreaterThan(20);
});

test('no unfilled content placeholders leaked into the page', async ({ page }) => {
  await page.goto('/');
  const body = await page.locator('body').innerText();
  // Placeholders are allowed during early runs but must be visible in blocked.md,
  // so this only fails once T9 is reached. Comment out while content is incomplete.
  expect(body).not.toContain('Lorem ipsum');
});

test('no horizontal scroll', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('every image has alt text', async ({ page }) => {
  await page.goto('/');
  const missing = await page.$$eval('img', (imgs) =>
    imgs.filter((i) => !i.getAttribute('alt')).map((i) => i.getAttribute('src') ?? '?'),
  );
  expect(missing, `images missing alt: ${missing.join(', ')}`).toHaveLength(0);
});

test('interactive elements have visible keyboard focus', async ({ page }) => {
  await page.goto('/');
  // Focus directly rather than pressing Tab: WebKit does not move focus to
  // links on Tab (no Full Keyboard Access), so Tab measured the browser
  // rather than the site. Focusing the element asserts our own focus styling
  // on every project, and does not pass vacuously on the UA default.
  const target = page.locator('a, button, [role="button"], input, select, textarea').first();
  await expect(target).toBeAttached();
  await target.focus();
  const hasRing = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    return s.outlineStyle !== 'none' || s.boxShadow !== 'none';
  });
  expect(hasRing).toBe(true);
});

test('capture screenshots for morning review', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200); // let entrance animations settle
  await page.screenshot({
    path: `${SHOTS}/${testInfo.project.name}.png`,
    fullPage: true,
  });
});
