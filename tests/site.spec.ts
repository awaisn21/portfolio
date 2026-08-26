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
  await expect(page.locator('h1')).toContainText('Awais');
  await expect(page.locator('h1')).toContainText('Nadeem');
  // Three lines, each in its own overflow-hidden wrapper.
  await expect(page.locator('h1 .hero-line-mask')).toHaveCount(3);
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

test('one scene canvas, fixed behind the page and inert to the pointer', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('.scene-canvas');
  await expect(stage).toHaveCount(1);
  await expect(stage).toHaveAttribute('aria-hidden', 'true');

  const style = await stage.evaluate((el) => {
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      position: s.position,
      zIndex: Number(s.zIndex),
      pointerEvents: s.pointerEvents,
      top: box.top,
      left: box.left,
    };
  });
  expect(style.position).toBe('fixed');
  expect(style.zIndex).toBe(0);
  expect(style.pointerEvents).toBe('none');
  expect(style.top).toBe(0);
  expect(style.left).toBe(0);

  // The page's own content paints above it, and is real DOM.
  const contentZ = await page
    .locator('.page-content')
    .evaluate((el) => Number(getComputedStyle(el).zIndex));
  expect(contentZ).toBeGreaterThan(style.zIndex);
});

test('the canvas survives the whole journey rather than remounting', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const supported = await page.evaluate(() => {
    try {
      const probe = document.createElement('canvas');
      return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    } catch {
      return false;
    }
  });
  test.skip(!supported, 'this browser has no WebGL');

  // Stamp the live canvas, scroll the length of the document, and check the
  // same element is still there. A remount would lose the stamp.
  await page.evaluate(() => {
    const canvas = document.querySelector('.scene-canvas canvas') as HTMLCanvasElement;
    canvas.dataset.stamp = 'one-canvas';
  });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1500);
  await expect(page.locator('.scene-canvas canvas')).toHaveCount(1);
  await expect(page.locator('.scene-canvas canvas')).toHaveAttribute('data-stamp', 'one-canvas');
});

test('the grain overlay is monochrome, on top and inert', async ({ page }) => {
  await page.goto('/');
  const grain = page.locator('canvas.grain');
  await expect(grain).toHaveCount(1);
  await expect(grain).toHaveAttribute('aria-hidden', 'true');
  const style = await grain.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      position: s.position,
      zIndex: Number(s.zIndex),
      pointerEvents: s.pointerEvents,
      opacity: Number(s.opacity),
      blend: s.mixBlendMode,
    };
  });
  expect(style.position).toBe('fixed');
  expect(style.zIndex).toBe(60);
  expect(style.pointerEvents).toBe('none');
  expect(style.blend).toBe('overlay');
  expect(style.opacity).toBeLessThanOrEqual(0.06);
});

test('the point cloud renders, and only in the two colours', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const supported = await page.evaluate(() => {
    try {
      const probe = document.createElement('canvas');
      return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    } catch {
      return false;
    }
  });
  test.skip(!supported, 'this browser has no WebGL');

  await expect(page.locator('.scene-canvas canvas')).toHaveCount(1);
  await page.waitForTimeout(1500);

  // Screenshot the hero and check every pixel lies on the line between --ink
  // and --paper. A third colour, or a gradient into one, shows up here.
  const clip = await page.locator('.hero').boundingBox();
  const shot = (await page.screenshot({ clip: clip! })).toString('base64');
  const offPalette = await page.evaluate(async (b64) => {
    const image = new Image();
    await new Promise((res, rej) => {
      image.onload = res;
      image.onerror = rej;
      image.src = `data:image/png;base64,${b64}`;
    });
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const g = c.getContext('2d')!;
    g.drawImage(image, 0, 0);
    const { data } = g.getImageData(0, 0, c.width, c.height);

    const ink = [11, 11, 11];
    const paper = [232, 228, 220];
    let worst = 0;
    for (let i = 0; i < data.length; i += 4) {
      const px = [data[i], data[i + 1], data[i + 2]];
      // Where on the ink -> paper line is this pixel, and how far off it?
      const t = (px[0] - ink[0]) / (paper[0] - ink[0]);
      for (let ch = 0; ch < 3; ch += 1) {
        const expected = ink[ch] + t * (paper[ch] - ink[ch]);
        worst = Math.max(worst, Math.abs(px[ch] - expected));
      }
    }
    return worst;
  }, shot);
  // Four units out of 255 of slack, for PNG rounding and glyph antialiasing.
  // A third colour, or any gradient into one, misses the line by far more.
  expect(offPalette, 'a pixel in the hero is off the ink/paper line').toBeLessThanOrEqual(4);
});

test('the title never wraps, from 320px to 2560px', async ({ page }) => {
  await page.goto('/');
  const widths = [320, 375, 414, 500, 600, 700, 767, 768, 900, 1024, 1200, 1440, 1600, 1920, 2200, 2560];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    const rows = await page.$$eval('.hero-line', (els) =>
      els.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { text: el.textContent ?? '', rows: range.getClientRects().length };
      }),
    );
    for (const line of rows) {
      expect(line.rows, `"${line.text}" wrapped at ${width}px`).toBe(1);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal scroll at ${width}px`).toBeLessThanOrEqual(1);
  }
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

test('the four About beats carry their copy exactly', async ({ page }) => {
  await page.goto('/');
  const about = page.locator('section#about');
  await expect(about).toHaveCount(1);
  await expect(about).toHaveAttribute('aria-label', 'About');
  await expect(about.locator('.beat')).toHaveCount(4);

  const beats = [
    ['00:00:00:00', 'THE ITCH', 'Enrollment ran on Facebook posts.'],
    ['00:14:22:03', 'LUMSIGHT', 'So I built the thing myself.'],
    ['00:31:08:19', 'INNOWI', 'Then a company paid me to.'],
    ['00:47:55:00', 'NOW', "I'm in the middle of the next one."],
  ];

  for (const [index, [code, name, display]] of beats.entries()) {
    const beat = about.locator('.beat').nth(index);
    // textContent, not innerText: the copy has to be in the DOM for a crawler
    // and a screen reader whether or not it has been scrolled into view yet.
    expect(await beat.locator('.beat-code').textContent()).toBe(code);
    expect(await beat.locator('.beat-name').textContent()).toBe(name);
    expect(await beat.locator('.beat-display').textContent()).toBe(display);
    expect((await beat.locator('.beat-body').textContent())!.length).toBeGreaterThan(80);
  }

  // Nothing is hidden from assistive tech while it waits to be scrolled to.
  const hidden = await page.$$eval('#about .beat *', (els) =>
    els.filter((el) => getComputedStyle(el).visibility === 'hidden').length,
  );
  expect(hidden, 'a beat is visibility: hidden before it is scrolled to').toBe(0);

  // Timecodes are mono, and the whole section is real DOM a crawler can read.
  const mono = await about
    .locator('.beat-code')
    .first()
    .evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase());
  expect(mono).toContain('mono');
});

test('each beat holds a viewport, so the camera passes one stratum per beat', async ({ page }) => {
  await page.goto('/');
  const viewport = page.viewportSize()!;
  for (const beat of await page.locator('.beat').all()) {
    const box = await beat.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(viewport.height - 1);
  }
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
        // React's streaming <template> nodes resolve to empty strings rather
        // than real values. They paint nothing, so they are not evidence
        // either way; anything that does paint has a resolved display.
        if (!s.display || s.display === 'none') return null;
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
        // See the note in the radius test: unrendered nodes resolve to empty
        // strings and paint nothing.
        if (!s.display || s.display === 'none') continue;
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

/**
 * Every visible piece of text, measured against what is actually painted
 * behind it — the cloud and the grain included, not the flat token colour.
 *
 * The background is read from a second screenshot with the glyphs made
 * transparent, so the layout is identical and only the text is gone. The text
 * colour is then composited over the 90th percentile background luminance in
 * its own box: bright enough to be the hard case a reader actually meets, and
 * not so extreme that one stray point behind one stroke decides the verdict.
 */
async function worstContrast(page: Page): Promise<{ label: string; ratio: number }[]> {
  const boxes = await page.$$eval('.page-content *', (els) =>
    els
      .filter((el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (Number(style.opacity) < 0.99) return false;
        if (el.closest('[aria-hidden="true"]')) return false;
        // Only elements holding their own text, not wrappers.
        const own = Array.from(el.childNodes).some(
          (n) => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0,
        );
        if (!own) return false;
        const box = el.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.height > 0 &&
          box.bottom > 0 &&
          box.top < window.innerHeight
        );
      })
      .map((el) => {
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const size = parseFloat(style.fontSize);
        const weight = Number(style.fontWeight) || 400;
        return {
          label: `${el.tagName.toLowerCase()}.${el.className || '(no class)'}`,
          color: style.color,
          size,
          // WCAG "large text": 24px, or 18.66px at 700+.
          large: size >= 24 || (size >= 18.66 && weight >= 700),
          rect: {
            x: Math.max(0, Math.round(box.left)),
            y: Math.max(0, Math.round(box.top)),
            width: Math.round(Math.min(box.width, window.innerWidth - box.left)),
            height: Math.round(Math.min(box.height, window.innerHeight - box.top)),
          },
        };
      })
      .filter((entry) => entry.rect.width > 2 && entry.rect.height > 2),
  );

  // Hide the glyphs, keep everything else exactly where it is.
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'hide-glyphs';
    style.textContent =
      '.page-content, .page-content * { color: transparent !important; }';
    document.head.append(style);
  });
  await page.waitForTimeout(300);
  const background = (await page.screenshot()).toString('base64');
  await page.evaluate(() => document.getElementById('hide-glyphs')?.remove());

  return page.evaluate(
    async ([b64, entries]) => {
      const image = new Image();
      await new Promise((res, rej) => {
        image.onload = res;
        image.onerror = rej;
        image.src = `data:image/png;base64,${b64 as string}`;
      });
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const g = c.getContext('2d')!;
      g.drawImage(image, 0, 0);
      const scale = image.width / window.innerWidth;

      const channel = (v: number) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      const lum = (r: number, gg: number, b: number) =>
        0.2126 * channel(r) + 0.7152 * channel(gg) + 0.0722 * channel(b);
      const parse = (value: string) => {
        const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(value);
        if (m) {
          return {
            rgb: [Number(m[1]), Number(m[2]), Number(m[3])],
            a: m[4] === undefined ? 1 : Number(m[4]),
          };
        }
        const c2 = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?:\s*\/\s*([\d.]+))?\)/.exec(value);
        if (c2) {
          return {
            rgb: [Number(c2[1]) * 255, Number(c2[2]) * 255, Number(c2[3]) * 255],
            a: c2[4] === undefined ? 1 : Number(c2[4]),
          };
        }
        return null;
      };

      const out: { label: string; ratio: number }[] = [];
      for (const entry of entries as typeof entries) {
        const colour = parse(entry.color);
        if (!colour) continue;
        const { data } = g.getImageData(
          Math.round(entry.rect.x * scale),
          Math.round(entry.rect.y * scale),
          Math.max(1, Math.round(entry.rect.width * scale)),
          Math.max(1, Math.round(entry.rect.height * scale)),
        );
        // The 90th percentile background pixel under the text.
        const pixels: { l: number; rgb: number[] }[] = [];
        for (let i = 0; i < data.length; i += 4) {
          pixels.push({
            l: lum(data[i], data[i + 1], data[i + 2]),
            rgb: [data[i], data[i + 1], data[i + 2]],
          });
        }
        pixels.sort((a, b) => a.l - b.l);
        const pick = pixels[Math.floor(pixels.length * 0.9)];
        const worst = pick.rgb;
        const worstL = pick.l;
        // Composite the text colour over that background.
        const text = colour.rgb.map((v, i) => v * colour.a + worst[i] * (1 - colour.a));
        const textL = lum(text[0], text[1], text[2]);
        const ratio =
          (Math.max(textL, worstL) + 0.05) / (Math.min(textL, worstL) + 0.05);
        const floor = entry.large ? 3 : 4.5;
        out.push({ label: `${entry.label} (needs ${floor})`, ratio: Number(ratio.toFixed(2)) });
      }
      return out;
    },
    [background, boxes] as const,
  );
}

test('every text element clears AA with the cloud and the grain active', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  const stops: { name: string; y: number }[] = [
    { name: 'hero', y: 0 },
    { name: 'about beat 1', y: 0 },
    { name: 'about beat 3', y: 0 },
  ];
  const geometry = await page.evaluate(() => {
    const about = document.getElementById('about')!;
    const top = about.getBoundingClientRect().top + window.scrollY;
    const beat = about.querySelector('.beat')!.getBoundingClientRect().height;
    return { top, beat };
  });
  stops[1].y = geometry.top + geometry.beat * 0.5;
  stops[2].y = geometry.top + geometry.beat * 2.5;

  const failures: string[] = [];
  for (const stop of stops) {
    await page.evaluate((y) => window.scrollTo(0, y), stop.y);
    await page.waitForTimeout(2200);
    for (const result of await worstContrast(page)) {
      const floor = Number(/needs ([\d.]+)/.exec(result.label)![1]);
      if (result.ratio < floor) {
        failures.push(`${stop.name}: ${result.label} measured ${result.ratio}`);
      }
    }
  }
  expect(failures, `below AA:\n${failures.join('\n')}`).toHaveLength(0);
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

    // The cloud, if it rendered at all, is there and resolved rather than blank.
    await expect(page.locator('.scene-canvas')).toHaveCount(1);

    // All four About beats are readable without any scroll animation.
    await expect(page.locator('.beat')).toHaveCount(4);
    for (const beat of await page.locator('.beat-display').all()) {
      await expect(beat).toBeVisible();
      expect(await beat.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
    }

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
