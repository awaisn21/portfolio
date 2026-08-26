import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'screenshots';

/** The only two colours the site is allowed to paint with. */
const INK = 'rgb(11, 11, 11)';
const PAPER = [232, 228, 220] as const;
const INK_RGB = [11, 11, 11] as const;

/** The sections the rail tracks, and the labels they carry. */
const SECTIONS = [
  { id: 'about', label: 'About' },
  { id: 'work', label: 'Selected work' },
  { id: 'contact', label: 'Contact' },
];

test.beforeAll(() => {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
});

/* -------------------------------------------------------------------------- */
/* Quality floor                                                              */
/* -------------------------------------------------------------------------- */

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

test('has the landmarks a keyboard and screen reader user needs', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main')).toHaveCount(1);
  // The rail reports position visually; the landmarks already carry it, so it
  // must stay out of the accessibility tree.
  await expect(page.locator('.rail')).toHaveAttribute('aria-hidden', 'true');
});

test('no unfilled content placeholders leaked into the page', async ({ page }) => {
  await page.goto('/');
  const body = await page.locator('body').innerText();
  expect(body).not.toContain('Lorem ipsum');
  expect(body).not.toContain('[[TODO');
});

test('no em dashes in user-facing copy', async ({ page }) => {
  await page.goto('/');
  expect(await page.title()).not.toContain('—');
  expect(await page.locator('body').innerText()).not.toContain('—');
});

test('no horizontal scroll', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('no horizontal scroll anywhere down the page', async ({ page }) => {
  await page.goto('/');
  const width = page.viewportSize()?.width ?? 0;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 400) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    const worst = await page.evaluate(() => {
      let right = 0;
      let left = 0;
      for (const el of document.querySelectorAll('body *')) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        right = Math.max(right, box.right);
        left = Math.min(left, box.left);
      }
      return { right, left };
    });
    expect(worst.right, `element overflows the right edge at scrollY ${y}`).toBeLessThanOrEqual(width + 1);
    expect(worst.left, `element overflows the left edge at scrollY ${y}`).toBeGreaterThanOrEqual(-1);
  }
});

test('every image has alt text', async ({ page }) => {
  await page.goto('/');
  const missing = await page.$$eval('img', (imgs) =>
    imgs.filter((i) => !i.getAttribute('alt')).map((i) => i.getAttribute('src') ?? '?'),
  );
  expect(missing, `images missing alt: ${missing.join(', ')}`).toHaveLength(0);
});

/* -------------------------------------------------------------------------- */
/* Focus                                                                      */
/* -------------------------------------------------------------------------- */

async function ringOn(page: Page, selector: string): Promise<boolean> {
  await page.locator(selector).focus();
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return false;
    const s = getComputedStyle(el);
    const outlined = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
    return outlined || s.boxShadow !== 'none';
  });
}

test('interactive elements have visible keyboard focus', async ({ page }) => {
  await page.goto('/');
  // Focus directly rather than pressing Tab: WebKit does not move focus to
  // links on Tab (no Full Keyboard Access), so Tab measured the browser
  // rather than the site.
  const focusable = await page.$$eval(
    'a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    (els) => els.length,
  );
  expect(focusable, 'the page has nothing to focus').toBeGreaterThan(0);

  const targets = await page.$$eval(
    'a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    (els) => els.map((_, i) => i),
  );
  for (const i of targets) {
    const ring = await page.evaluate((index) => {
      const els = document.querySelectorAll<HTMLElement>(
        'a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      els[index].focus();
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return false;
      const s = getComputedStyle(el);
      const outlined = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
      return outlined || s.boxShadow !== 'none';
    }, i);
    expect(ring, `focusable element ${i} has no visible focus indicator`).toBe(true);
  }
});

test('the skip link is the first stop, hidden at rest and visible on focus', async ({ page }) => {
  await page.goto('/');
  const skip = page.locator('.skip-link');
  await expect(skip).toHaveCount(1);
  await expect(skip).toHaveAttribute('href', '#main');

  // First focusable element in the document.
  const isFirst = await page.evaluate(() => {
    const els = document.querySelectorAll(
      'a[href], button, [role="button"], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    return els[0]?.classList.contains('skip-link') ?? false;
  });
  expect(isFirst).toBe(true);

  const offscreen = await skip.boundingBox();
  expect(offscreen, 'skip link has no box').not.toBeNull();
  expect(offscreen!.y + offscreen!.height, 'skip link is visible before focus').toBeLessThanOrEqual(0);

  expect(await ringOn(page, '.skip-link')).toBe(true);
  const onscreen = await skip.boundingBox();
  expect(onscreen!.y, 'skip link did not come on screen when focused').toBeGreaterThanOrEqual(0);
});

/* -------------------------------------------------------------------------- */
/* Structure                                                                  */
/* -------------------------------------------------------------------------- */

test('the hero carries the name, the eyebrow and the one line', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('#intro');
  await expect(hero).toHaveCount(1);

  await expect(page.locator('h1')).toContainText('Muhammad');
  await expect(page.locator('h1')).toContainText('Awais Nadeem');
  // Two lines, each in its own overflow-hidden wrapper.
  await expect(page.locator('h1 .hero-line-mask')).toHaveCount(2);
  const clipped = await page.$$eval('h1 .hero-line-mask', (els) =>
    els.every((el) => getComputedStyle(el).overflow === 'hidden'),
  );
  expect(clipped).toBe(true);

  await expect(hero.locator('.hero-eyebrow')).toHaveText('CS @ LUMS / LAHORE, PAKISTAN');
  await expect(hero.locator('.hero-lead')).toHaveText(
    'I ship complete products end to end, not class assignments.',
  );

  // The hero fills the viewport.
  const box = await hero.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.height).toBeGreaterThanOrEqual(viewport.height - 1);
});

test('the WebGL placeholder is present, empty and behind the type', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('#hero-canvas');
  await expect(canvas).toHaveCount(1);
  expect(await canvas.evaluate((el) => el.children.length)).toBe(0);
  const style = await canvas.evaluate((el) => {
    const s = getComputedStyle(el);
    return { position: s.position, zIndex: s.zIndex };
  });
  expect(style.position).toBe('absolute');
  expect(style.zIndex).toBe('0');
});

test('the three section stubs the rail tracks are present', async ({ page }) => {
  await page.goto('/');
  const viewport = page.viewportSize()!;
  for (const section of SECTIONS) {
    const el = page.locator(`section#${section.id}`);
    await expect(el).toHaveCount(1);
    await expect(el).toHaveAttribute('aria-label', section.label);
    const box = await el.boundingBox();
    expect(box!.height, `#${section.id} is shorter than the viewport`).toBeGreaterThanOrEqual(
      viewport.height - 1,
    );
  }
});

test('the rail matches the viewport it is in', async ({ page }) => {
  await page.goto('/');
  const viewport = page.viewportSize()!;
  const rail = await page.locator('.rail').evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { top: box.top, left: box.left, width: box.width, height: box.height };
  });
  const labelShown = await page
    .locator('.rail-label')
    .evaluate((el) => getComputedStyle(el).display !== 'none');

  if (viewport.width < 768) {
    // A 2px bar pinned to the top, no name.
    expect(rail.top).toBe(0);
    expect(rail.height).toBe(2);
    expect(rail.width).toBe(viewport.width);
    expect(labelShown).toBe(false);
  } else {
    // A 60px column on the left edge, full height, carrying the name.
    expect(rail.left).toBe(0);
    expect(rail.top).toBe(0);
    expect(rail.width).toBe(60);
    expect(rail.height).toBe(viewport.height);
    expect(labelShown).toBe(true);
  }
});

test('the rail fills as the page scrolls', async ({ page }) => {
  await page.goto('/');
  const progress = () =>
    page.locator('.rail-fill').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--rail-p')));

  expect(await progress()).toBeLessThan(0.05);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(
    () => Number(getComputedStyle(document.querySelector('.rail-fill')!).getPropertyValue('--rail-p')) > 0.9,
    undefined,
    { timeout: 5_000 },
  );
  expect(await progress()).toBeGreaterThan(0.9);
});

/* -------------------------------------------------------------------------- */
/* Design rules                                                               */
/* -------------------------------------------------------------------------- */

test('nothing is rounded and nothing has a shadow', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.$$eval('body, body *', (els) =>
    els
      .map((el) => {
        const s = getComputedStyle(el);
        const radii = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius, s.borderBottomRightRadius];
        const rounded = radii.some((r) => parseFloat(r) > 0);
        const shadowed = s.boxShadow !== 'none' || s.textShadow !== 'none';
        if (!rounded && !shadowed) return null;
        return `${el.tagName.toLowerCase()}.${el.className || '(no class)'}: radius ${radii.join('/')} shadow ${s.boxShadow}`;
      })
      .filter(Boolean),
  );
  expect(offenders, `rounded or shadowed elements:\n${offenders.join('\n')}`).toHaveLength(0);
});

test('the page paints with exactly two colours', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.$$eval(
    'html, body, body *',
    (els, [paper, ink]) => {
      /**
       * Chromium reports `color-mix(in srgb, ...)` as `color(srgb r g b / a)`
       * with 0-1 channels, and everything else as `rgb()`/`rgba()`. Both are
       * parsed to 0-255 so an opacity of --paper is recognised as --paper.
       */
      const parse = (value: string): { rgb: number[]; alpha: number } | null => {
        const v = value.trim();
        const legacy = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(v);
        if (legacy) {
          return {
            rgb: [Number(legacy[1]), Number(legacy[2]), Number(legacy[3])],
            alpha: legacy[4] === undefined ? 1 : Number(legacy[4]),
          };
        }
        const modern = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/.exec(v);
        if (modern) {
          return {
            rgb: [Number(modern[1]), Number(modern[2]), Number(modern[3])].map((c) => c * 255),
            alpha: modern[4] === undefined ? 1 : Number(modern[4]),
          };
        }
        return null;
      };

      const allowed = (value: string) => {
        const parsed = parse(value);
        if (!parsed) return value.trim() === 'transparent' || value.trim() === 'none';
        if (parsed.alpha === 0) return true;
        const near = (a: readonly number[]) =>
          parsed.rgb.every((c, i) => Math.abs(c - a[i]) <= 1);
        return near(paper) || near(ink);
      };

      const bad: string[] = [];
      for (const el of els) {
        const s = getComputedStyle(el);
        const props: [string, string][] = [
          ['color', s.color],
          ['background-color', s.backgroundColor],
        ];
        if (parseFloat(s.borderTopWidth) > 0) props.push(['border-color', s.borderTopColor]);
        if (s.outlineStyle !== 'none') props.push(['outline-color', s.outlineColor]);
        if (s.backgroundImage !== 'none') props.push(['background-image', s.backgroundImage]);

        for (const [name, value] of props) {
          if (name === 'background-image') {
            bad.push(`${el.tagName.toLowerCase()}: ${name} ${value}`);
          } else if (!allowed(value)) {
            bad.push(`${el.tagName.toLowerCase()}.${el.className || '(no class)'}: ${name} ${value}`);
          }
        }
      }
      return bad;
    },
    [PAPER, INK_RGB] as const,
  );
  expect(offenders, `off-palette values:\n${offenders.join('\n')}`).toHaveLength(0);
});

test('the page background is the ink token', async ({ page }) => {
  await page.goto('/');
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(bg).toBe(INK);
});

test('no font size is a fixed pixel value in the stylesheet', async ({ page }) => {
  await page.goto('/');
  const declarations = await page.evaluate(() => {
    const out: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue; // cross-origin, not ours
      }
      const walk = (list: CSSRuleList) => {
        for (const rule of Array.from(list)) {
          if (rule instanceof CSSStyleRule) {
            const size = rule.style.getPropertyValue('font-size');
            if (size) out.push(`${rule.selectorText} { font-size: ${size} }`);
          } else if ('cssRules' in rule) {
            walk((rule as CSSGroupingRule).cssRules);
          }
        }
      };
      walk(rules);
    }
    return out;
  });
  const fixed = declarations.filter((d) => /font-size:\s*[\d.]+px/.test(d));
  expect(fixed, `fixed px font sizes:\n${fixed.join('\n')}`).toHaveLength(0);
});

/* -------------------------------------------------------------------------- */
/* Reduced motion                                                             */
/* -------------------------------------------------------------------------- */

test('under reduced motion nothing animates and everything is in its final state', async ({
  page,
}) => {
  {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Set before navigating: the components read the media query on mount.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Lenis is not instantiated: it stamps the root element when it is.
    const smoothed = await page.evaluate(
      () => document.documentElement.classList.contains('lenis') ||
        document.documentElement.hasAttribute('data-lenis'),
    );
    expect(smoothed, 'Lenis was instantiated under reduced motion').toBe(false);

    // The title lines sit where they finish, not where they start.
    const shifted = await page.$$eval('.hero-line', (els) =>
      els.filter((el) => {
        const t = getComputedStyle(el).transform;
        return t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)';
      }).length,
    );
    expect(shifted, 'a hero line is still transformed under reduced motion').toBe(0);
    await expect(page.locator('h1')).toBeVisible();

    expect(errors, `page errors:\n${errors.join('\n')}`).toHaveLength(0);
  }
});

/* -------------------------------------------------------------------------- */
/* Screenshots                                                                */
/* -------------------------------------------------------------------------- */

test('capture screenshots for morning review', async ({ page }, testInfo) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600); // let the entrance settle
  await page.screenshot({
    path: `${SHOTS}/${testInfo.project.name}.png`,
    fullPage: true,
  });
});
