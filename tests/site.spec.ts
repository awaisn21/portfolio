import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const SHOTS = 'screenshots';

/**
 * The palette: the ink -> paper ramp, plus one accent.
 *
 * The site was two-tone until the amber accent landed. It is now two tones and
 * one accent, used deliberately and sparingly (the hero eyebrow, the work
 * figures, the mobile carousel's active dot and flipped control). Every check
 * below admits a value that sits on EITHER the ink -> paper ramp or the
 * ink -> accent ramp; anything with a hue of its own still fails, which is
 * what these tests exist for.
 */
const INK = 'rgb(11, 11, 11)';
const PAPER = [232, 228, 220] as const;
const INK_RGB = [11, 11, 11] as const;
/** --accent, #C4924A. */
const ACCENT = [196, 146, 74] as const;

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
      // An element clipped by an ancestor still reports its full, unclipped
      // box, but it cannot make the page scroll. The stacked work cards fan
      // well past the frame inside an overflow:hidden stage, so measuring
      // their boxes would fail a page that does not actually scroll sideways.
      const clipped = (el: Element) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const o = getComputedStyle(p);
          if (o.overflowX !== 'visible' || o.overflow === 'clip') return true;
        }
        return false;
      };
      let right = 0;
      let left = 0;
      for (const el of document.querySelectorAll('body *')) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        if (clipped(el)) continue;
        right = Math.max(right, box.right);
        left = Math.min(left, box.left);
      }
      return { right, left, scrollWidth: document.documentElement.scrollWidth };
    });
    // The condition the boxes above are only a proxy for.
    expect(worst.scrollWidth, `the page scrolls sideways at scrollY ${y}`)
      .toBeLessThanOrEqual(width + 1);
    expect(worst.right, `element overflows the right edge at scrollY ${y}`).toBeLessThanOrEqual(width + 1);
    expect(worst.left, `element overflows the left edge at scrollY ${y}`).toBeGreaterThanOrEqual(-1);
  }
});

test('every image has alt text', async ({ page }) => {
  await page.goto('/');
  const missing = await page.$$eval('img', (imgs) =>
    imgs
      .filter((i) => {
        const alt = i.getAttribute('alt');
        // No attribute at all is always a miss.
        if (alt === null) return true;
        if (alt.trim() !== '') return false;
        // An explicit empty alt is the correct marking for a decorative
        // image. Accept it only where it is decorative by construction:
        // inside an aria-hidden subtree, where the accessible copy lives
        // elsewhere. An empty alt anywhere else is still a miss.
        return !i.closest('[aria-hidden="true"]');
      })
      .map((i) => i.getAttribute('src') ?? '?'),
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

  await expect(page.locator('h1')).toContainText('Awais');
  await expect(page.locator('h1')).toContainText('Nadeem');
  // Two lines, each in its own overflow-hidden wrapper.
  await expect(page.locator('h1 .hero-line-mask')).toHaveCount(2);
  const clipped = await page.$$eval('h1 .hero-line-mask', (els) =>
    els.every((el) => getComputedStyle(el).overflow === 'hidden'),
  );
  expect(clipped).toBe(true);

  await expect(hero.locator('.hero-eyebrow')).toHaveText("HELLO, I'M");
  await expect(hero.locator('.hero-lead')).toHaveText(
    'I build and ship complete products, from idea to production.',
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

  // Monochrome by measurement, not by convention: every pixel it paints has to
  // be equal across r, g and b, so it can only move luminance, never hue.
  const coloured = await grain.evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return -1;
    const width = Math.min(256, canvas.width);
    const height = Math.min(256, canvas.height);
    const { data } = context.getImageData(0, 0, width, height);
    let bad = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== data[i + 1] || data[i + 1] !== data[i + 2]) bad += 1;
    }
    return bad;
  });
  expect(coloured, 'the grain is not monochrome').toBe(0);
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

  // The grain is hidden for this measurement, and checked separately for being
  // monochrome. `mix-blend-mode: overlay` moves a pixel a few units off the
  // ink/paper line by design, which is luminance noise rather than a colour;
  // mixing that in here would only blunt the thing this test is for.
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'hide-grain';
    style.textContent = '.grain { display: none !important; }';
    document.head.append(style);
  });
  await page.waitForTimeout(200);

  // Where the hero's practical light lands, published by the lamp itself from
  // its own geometry. It is the one place colour is allowed outside the
  // project planes, so it is the one region exempted here.
  const lamp = await page.evaluate(() => {
    const value = document.querySelector('.scene-canvas')?.getAttribute('data-lamp');
    if (!value) return null;
    const [x, y, width, height] = value.split(',').map(Number);
    return { x, y, width, height };
  });
  // The lamp is currently switched off in components/scene-canvas.tsx, so it
  // publishes no region. That is the stricter case rather than a gap: with no
  // exemption, every pixel of the hero has to sit on the palette. If it is
  // switched back on it is exempted again, bounded in size, and checked for
  // actually carrying warmth.
  const viewport = page.viewportSize()!;
  if (lamp) {
    const share = (lamp.width * lamp.height) / (viewport.width * viewport.height);
    expect(share, 'the lit region covers too much of the hero').toBeLessThan(0.62);
  }

  // Screenshot the hero and check every pixel lies on the line between --ink
  // and --paper. A third colour, or a gradient into one, shows up here.
  const clip = await page.locator('.hero').boundingBox();
  const shot = (await page.screenshot({ clip: clip! })).toString('base64');
  const offPalette = await page.evaluate(
    async ([b64, box]) => {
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
      const { data } = g.getImageData(0, 0, c.width, c.height);
      const scale = image.width / window.innerWidth;

      const lit = box as { x: number; y: number; width: number; height: number };
      const left = Math.floor(lit.x * scale) - 2;
      const right = Math.ceil((lit.x + lit.width) * scale) + 2;
      const top = Math.floor(lit.y * scale) - 2;
      const bottom = Math.ceil((lit.y + lit.height) * scale) + 2;

      const ink = [11, 11, 11];
      const paper = [232, 228, 220];
      // Three palette colours, so the legal region is the triangle they span in
      // RGB, not a pair of lines through ink. Two ramps covered the body of the
      // amber type - p999 passed on them - but not its edges: a glyph edge
      // sitting over a lit point of the cloud is a blend of accent AND paper,
      // which is on neither ramp while being an entirely honest composite of
      // the palette. Those were the handful of pixels blowing the max.
      //
      // So: solve the pixel as a combination of the three, clamp into the
      // triangle, and measure the residual. The clamp is approximate and errs
      // strict - it reports at least the true distance, never less - so a
      // genuine fourth colour still cannot pass through it.
      const accent = [196, 146, 74];
      const e1 = [paper[0] - ink[0], paper[1] - ink[1], paper[2] - ink[2]];
      const e2 = [accent[0] - ink[0], accent[1] - ink[1], accent[2] - ink[2]];
      const dot3 = (p: number[], q: number[]) =>
        p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      const aa = dot3(e1, e1);
      const ab = dot3(e1, e2);
      const bbb = dot3(e2, e2);
      const det = aa * bbb - ab * ab;
      const deviation = (i: number) => {
        const d = [data[i] - ink[0], data[i + 1] - ink[1], data[i + 2] - ink[2]];
        const d1 = dot3(d, e1);
        const d2 = dot3(d, e2);
        let u = (bbb * d1 - ab * d2) / det;
        let v = (aa * d2 - ab * d1) / det;
        u = Math.max(0, Math.min(1, u));
        v = Math.max(0, Math.min(1, v));
        if (u + v > 1) {
          const sum = u + v;
          u /= sum;
          v /= sum;
        }
        let off = 0;
        for (let ch = 0; ch < 3; ch += 1) {
          off = Math.max(
            off,
            Math.abs(data[i + ch] - (ink[ch] + u * e1[ch] + v * e2[ch])),
          );
        }
        return off;
      };

      const outside: number[] = [];
      let warmInside = 0;
      for (let y = 0; y < c.height; y += 1) {
        for (let x = 0; x < c.width; x += 1) {
          const i = (y * c.width + x) * 4;
          if (x >= left && x < right && y >= top && y < bottom) {
            if (deviation(i) > 10) warmInside += 1;
          } else {
            outside.push(deviation(i));
          }
        }
      }
      outside.sort((a, b) => a - b);
      return {
        p999: outside[Math.floor(outside.length * 0.999)],
        max: outside[outside.length - 1],
        warmInside,
      };
    },
    // With the lamp off, a degenerate box: nothing falls inside it, so nothing
    // is exempted and the whole hero is measured.
    [shot, lamp ?? { x: -1, y: -1, width: 0, height: 0 }] as const,
  );

  // Four units out of 255 of slack, for PNG rounding and glyph antialiasing.
  // A third colour, or any gradient into one, misses the line by far more.
  expect(
    offPalette.p999,
    'a region of the hero outside the lit region is off the ink/paper line',
  ).toBeLessThanOrEqual(2);
  expect(
    offPalette.max,
    'a pixel in the hero outside the lit region is off the ink/paper line',
  ).toBeLessThanOrEqual(4);

  // And an exemption, where there is one, is not vacuous: the lamp really does
  // put warmth in the region it claims. Nothing to check while it is off.
  if (lamp) {
    expect(
      offPalette.warmInside,
      'the lit region carries no warmth, so the exemption is measuring nothing',
    ).toBeGreaterThan(500);
  }
});

test('the warm light is the hero only: everything below it stays two-tone', async ({ page }) => {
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
  test.skip(
    test.info().project.use.isMobile === true,
    'mobile WebKit cannot drive a wheel',
  );

  // Into the About beats, well past the hero.
  const target = await page.evaluate(() => {
    const about = document.getElementById('about')!;
    const box = about.getBoundingClientRect();
    return box.top + window.scrollY + box.height * 0.45;
  });
  await page.mouse.move(200, 400);
  for (let i = 0; i < 1600; i += 1) {
    const y = await page.evaluate(() => window.scrollY);
    if (Math.abs(target - y) <= 12) break;
    await page.mouse.wheel(0, Math.sign(target - y) * Math.min(400, Math.abs(target - y)));
    await page.waitForTimeout(6);
  }
  await page.waitForTimeout(2200);

  // The lamp is not merely dim below the hero, it is not there at all.
  expect(
    await page.evaluate(() =>
      document.querySelector('.scene-canvas')?.getAttribute('data-lamp'),
    ),
    'the hero lamp is still lit inside the About beats',
  ).toBeFalsy();

  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'hide-grain';
    style.textContent = '.grain { display: none !important; }';
    document.head.append(style);
  });
  await page.waitForTimeout(200);
  const shot = (await page.screenshot()).toString('base64');
  await page.evaluate(() => document.getElementById('hide-grain')?.remove());

  const worst = await page.evaluate(async (b64) => {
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
    const deviations: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const px = [data[i], data[i + 1], data[i + 2]];
      const t = (px[0] - ink[0]) / (paper[0] - ink[0]);
      let off = 0;
      for (let ch = 0; ch < 3; ch += 1) {
        off = Math.max(off, Math.abs(px[ch] - (ink[ch] + t * (paper[ch] - ink[ch]))));
      }
      deviations.push(off);
    }
    deviations.sort((a, b) => a - b);
    return {
      p999: deviations[Math.floor(deviations.length * 0.999)],
      max: deviations[deviations.length - 1],
    };
  }, shot);

  expect(worst.p999, 'a region of the About beats carries colour').toBeLessThanOrEqual(2);
  expect(worst.max, 'a pixel in the About beats carries colour').toBeLessThanOrEqual(6);
});

/**
 * Scrolls into the work section and waits for the ring to stop moving.
 *
 * Returns the ring's projected footprint and the reserved text band, both as
 * they are actually painted: the footprint is published by the ring itself
 * from its meshes' projected corners, and the band is a real element's box.
 */
async function ringAndBand(page: Page) {
  // Scroll until the ring is actually there, rather than until a scroll
  // position is reached. Lenis lags the wheel, so a fixed budget of wheel
  // events is a race that a loaded machine loses.
  for (let i = 0; i < 900; i += 1) {
    const ready = await page.evaluate(() => {
      const published = Boolean(
        document.querySelector('.scene-canvas')?.getAttribute('data-ring'),
      );
      const top = document.getElementById('work')!.getBoundingClientRect().top;
      return published && top <= -window.innerHeight * 0.4;
    });
    if (ready) break;
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(6);
  }

  const read = () =>
    page.evaluate(() => {
      const ring = document
        .querySelector('.scene-canvas')
        ?.getAttribute('data-ring');
      const card = document.querySelector('.work-card')?.getBoundingClientRect();
      return {
        ring: ring ?? null,
        band: card ? { x: card.x, y: card.y, width: card.width, height: card.height } : null,
      };
    });

  // Settled means the footprint has stopped changing, not a fixed timeout.
  let last: string | null = null;
  let stable = 0;
  // Generous, because the whole suite runs in parallel and a loaded machine
  // takes longer to settle the ring than an idle one.
  for (let i = 0; i < 500 && stable < 12; i += 1) {
    await page.waitForTimeout(100);
    const now = (await read()).ring;
    if (now && now === last) stable += 1;
    else {
      stable = 0;
      last = now;
    }
  }
  return read();
}

function overlaps(
  ring: { x: number; y: number; width: number; height: number },
  band: { x: number; y: number; width: number; height: number },
) {
  return !(
    ring.x + ring.width <= band.x ||
    band.x + band.width <= ring.x ||
    ring.y + ring.height <= band.y ||
    band.y + band.height <= ring.y
  );
}

test('the ring and the card text never share any of the frame', async ({ page }) => {
  // Three viewports, each scrolled the length of the page and settled: real
  // work that does not fit the default budget when the suite runs in
  // parallel. Every assertion below is unchanged; this only gives them time.
  test.slow();
  // Playwright cannot send wheel events in mobile WebKit, and the whole test
  // is a scroll into the section. The three widths below are still asserted
  // twice over, by the tablet and desktop projects.
  test.skip(
    test.info().project.use.isMobile === true,
    'mobile WebKit cannot drive a wheel',
  );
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

  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);
    await page.mouse.move(width / 2, height / 2);

    const at = await ringAndBand(page);
    expect(at.ring, `no ring footprint at ${width}x${height}`).not.toBeNull();
    expect(at.band, `no text band at ${width}x${height}`).not.toBeNull();

    const [x, y, w, h] = at.ring!.split(',').map(Number);
    const ring = { x, y, width: w, height: h };

    // At rest.
    expect(
      overlaps(ring, at.band!),
      `at ${width}x${height} the ring (${y}..${y + h}) reaches the text band (from ${Math.round(at.band!.y)})`,
    ).toBe(false);

    // The ring stays inside its own band, and the band starts where it says.
    expect(y + h, `the ring runs past its band at ${width}x${height}`).toBeLessThanOrEqual(
      height * 0.58 + 1,
    );
    expect(
      Math.round(at.band!.y),
      `the text band does not start at 58vh at ${width}x${height}`,
    ).toBeGreaterThanOrEqual(Math.floor(height * 0.58) - 1);

    // Both neighbours inside the frame, not clipped at the edges.
    expect(x, `a plane is clipped at the left edge at ${width}x${height}`).toBeGreaterThan(0);
    expect(
      x + w,
      `a plane is clipped at the right edge at ${width}x${height}`,
    ).toBeLessThan(width);

    // And mid-rotation, where the bank swings and the cards change depth.
    await page.locator('section#work a[href]').first().focus();
    await page.keyboard.press('ArrowRight');
    for (const wait of [90, 180, 320, 500]) {
      await page.waitForTimeout(wait);
      const during = await page.evaluate(() => {
        const ringNow = document
          .querySelector('.scene-canvas')
          ?.getAttribute('data-ring');
        const card = document.querySelector('.work-card')?.getBoundingClientRect();
        return { ringNow, band: card ? { x: card.x, y: card.y, width: card.width, height: card.height } : null };
      });
      if (!during.ringNow || !during.band) continue;
      const [mx, my, mw, mh] = during.ringNow.split(',').map(Number);
      expect(
        overlaps({ x: mx, y: my, width: mw, height: mh }, during.band),
        `mid-rotation at ${width}x${height} the ring reaches the text band`,
      ).toBe(false);
    }
  }
});

test('the sound invitation never overlaps the name', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const invitation = page.locator('.sound-invitation');
  await expect(invitation).toHaveCount(1);
  // Wait for it to be up rather than merely present.
  await expect
    .poll(
      () => invitation.evaluate((el) => Number(getComputedStyle(el).opacity)),
      { timeout: 12_000, message: 'the invitation never appeared' },
    )
    .toBeGreaterThan(0.5);

  const boxes = await page.evaluate(() => {
    const rect = (el: Element | null) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    };
    return {
      invitation: rect(document.querySelector('.sound-invitation')),
      title: rect(document.querySelector('h1')),
      eyebrow: rect(document.querySelector('.hero-eyebrow')),
    };
  });

  const hits = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
  ) =>
    !(
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y
    );

  expect(
    hits(boxes.invitation!, boxes.title!),
    `the invitation reaches ${Math.round(
      boxes.invitation!.y + boxes.invitation!.height,
    )} and the name starts at ${Math.round(boxes.title!.y)}`,
  ).toBe(false);
  expect(
    hits(boxes.invitation!, boxes.eyebrow!),
    'the invitation overlaps the eyebrow',
  ).toBe(false);

  // And it paints above them, so nothing can cover it.
  const above = await page.evaluate(() => {
    const invitation = Number(
      getComputedStyle(document.querySelector('.sound-invitation')!).zIndex,
    );
    const content = Number(
      getComputedStyle(document.querySelector('.page-content')!).zIndex,
    );
    return invitation > content;
  });
  expect(above, 'the invitation paints below the name').toBe(true);
});

test('every card position holds, and none of them overlaps the copy', async ({ page }) => {
  test.setTimeout(240_000);
  test.skip(
    test.info().project.use.isMobile === true,
    'mobile WebKit cannot drive a wheel',
  );
  test.slow();
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1_500);
  await page.mouse.move(400, 450);

  const geometry = await page.evaluate(() => {
    const box = document.getElementById('work')!.getBoundingClientRect();
    return {
      top: box.top + window.scrollY,
      height: box.height,
      viewport: window.innerHeight,
    };
  });
  // Six steps: one per project, a hold on the last, then the release.
  const steps = Math.round(geometry.height / geometry.viewport);
  expect(steps, 'the work section is not sized for four cards, a hold and a release').toBe(6);

  const goTo = async (fraction: number) => {
    const target = geometry.top + geometry.height * fraction;
    const landed = await settleTo(page, target);
    expect(
      Math.abs(landed - target),
      `the page would not settle at ${Math.round(fraction * 100)}% of the section`,
    ).toBeLessThanOrEqual(160);
  };

  const read = () =>
    page.evaluate(() => {
      const ring = document.querySelector('.scene-canvas')?.getAttribute('data-ring');
      const card = document.querySelector('.work-card')?.getBoundingClientRect();
      const centred = document.querySelector('[aria-live]')?.textContent?.trim() ?? '';
      let overlap = false;
      if (ring && card) {
        const [x, y, w, h] = ring.split(',').map(Number);
        overlap = !(
          x + w <= card.x ||
          card.x + card.width <= x ||
          y + h <= card.y ||
          card.y + card.height <= y
        );
      }
      const bars = [...document.querySelectorAll('.letterbox-bar')].map((el) =>
        Math.round(el.getBoundingClientRect().height),
      );
      return {
        ring,
        centred,
        overlap,
        bars,
        bandTop: card ? Math.round(card.top) : null,
      };
    });

  const names = ['LUMSIGHT', 'LAVEOR', 'INNOWI', 'ORINTO'];
  // The centre of each of the four card steps, then the hold, then the exit.
  const stops: { at: number; expect: string | null }[] = [
    { at: 1 / 12, expect: names[0] },
    { at: 3 / 12, expect: names[1] },
    { at: 5 / 12, expect: names[2] },
    { at: 7 / 12, expect: names[3] },
    { at: 9 / 12, expect: names[3] },
    { at: 10.4 / 12, expect: null },
    { at: 11 / 12, expect: null },
    { at: 11.7 / 12, expect: null },
  ];

  for (const stop of stops) {
    await goTo(stop.at);
    const state = await read();
    const where = `${Math.round(stop.at * 100)}% through the section`;

    if (stop.expect) {
      expect(state.centred, `the wrong project is centred at ${where}`).toContain(
        stop.expect,
      );
      expect(state.ring, `the ring is not there at ${where}`).toBeTruthy();
      // Each card gets the same dwell: the band sits at its own edge, not
      // wherever the section happens to have scrolled to.
      expect(
        state.bandTop,
        `the band is not at its edge at ${where}`,
      ).toBeGreaterThan(0);

      // The aperture is fully open for the whole time a card is presented. A
      // closed bar here is a black band straight across the plane bank.
      for (const bar of state.bars) {
        expect(bar, `a letterbox bar is closed over the ring at ${where}`).toBe(0);
      }
    }

    expect(
      state.overlap,
      `the ring reaches the copy at ${where} (ring ${state.ring}, band top ${state.bandTop})`,
    ).toBe(false);
  }
});

test('colour lives only in the project planes, and nowhere else', async ({ page }) => {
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
  const viewport = page.viewportSize()!;
  test.skip(viewport.width < 768, 'under 768px there is no ring');

  // Into the work section, where the plates are the subject.
  const target = await page.evaluate(() => {
    const section = document.getElementById('work')!;
    return section.getBoundingClientRect().top + window.scrollY + window.innerHeight * 0.6;
  });
  for (let i = 0; i < 400; i += 1) {
    const y = await page.evaluate(() => window.scrollY);
    if (Math.abs(target - y) <= 12) break;
    await page.mouse.wheel(0, Math.sign(target - y) * Math.min(240, Math.abs(target - y)));
    await page.waitForTimeout(10);
  }
  await page.waitForTimeout(2600);

  // Where the planes actually land, published by components/work-ring.tsx from
  // the projected corners of the meshes. The exemption is bounded to this and
  // nothing else.
  const ring = await page.evaluate(() => {
    const value = document.querySelector('.scene-canvas')?.getAttribute('data-ring');
    if (!value) return null;
    const [x, y, width, height] = value.split(',').map(Number);
    return { x, y, width, height };
  });
  expect(ring, 'the ring published no screen footprint').not.toBeNull();

  // The exemption may not quietly grow to cover the page.
  const share = (ring!.width * ring!.height) / (viewport.width * viewport.height);
  expect(share, 'the ring exemption covers too much of the viewport').toBeLessThan(0.75);

  // The grain is hidden here for the same reason as in the hero test: it is
  // luminance noise, and it is measured on its own elsewhere.
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.id = 'hide-grain';
    style.textContent = '.grain { display: none !important; }';
    document.head.append(style);
  });
  await page.waitForTimeout(200);
  const shot = (await page.screenshot()).toString('base64');
  await page.evaluate(() => document.getElementById('hide-grain')?.remove());

  const result = await page.evaluate(
    async ([b64, box]) => {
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
      const { data } = g.getImageData(0, 0, c.width, c.height);
      const scale = image.width / window.innerWidth;

      const rect = box as { x: number; y: number; width: number; height: number };
      // A pixel of margin, so plane edge antialiasing is not counted twice.
      const left = Math.floor(rect.x * scale) - 2;
      const top = Math.floor(rect.y * scale) - 2;
      const right = Math.ceil((rect.x + rect.width) * scale) + 2;
      const bottom = Math.ceil((rect.y + rect.height) * scale) + 2;

      const ink = [11, 11, 11];
      const paper = [232, 228, 220];
      // Three palette colours, so the legal region is the triangle they span in
      // RGB, not a pair of lines through ink. Two ramps covered the body of the
      // amber type - p999 passed on them - but not its edges: a glyph edge
      // sitting over a lit point of the cloud is a blend of accent AND paper,
      // which is on neither ramp while being an entirely honest composite of
      // the palette. Those were the handful of pixels blowing the max.
      //
      // So: solve the pixel as a combination of the three, clamp into the
      // triangle, and measure the residual. The clamp is approximate and errs
      // strict - it reports at least the true distance, never less - so a
      // genuine fourth colour still cannot pass through it.
      const accent = [196, 146, 74];
      const e1 = [paper[0] - ink[0], paper[1] - ink[1], paper[2] - ink[2]];
      const e2 = [accent[0] - ink[0], accent[1] - ink[1], accent[2] - ink[2]];
      const dot3 = (p: number[], q: number[]) =>
        p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
      const aa = dot3(e1, e1);
      const ab = dot3(e1, e2);
      const bbb = dot3(e2, e2);
      const det = aa * bbb - ab * ab;
      const deviation = (i: number) => {
        const d = [data[i] - ink[0], data[i + 1] - ink[1], data[i + 2] - ink[2]];
        const d1 = dot3(d, e1);
        const d2 = dot3(d, e2);
        let u = (bbb * d1 - ab * d2) / det;
        let v = (aa * d2 - ab * d1) / det;
        u = Math.max(0, Math.min(1, u));
        v = Math.max(0, Math.min(1, v));
        if (u + v > 1) {
          const sum = u + v;
          u /= sum;
          v /= sum;
        }
        let off = 0;
        for (let ch = 0; ch < 3; ch += 1) {
          off = Math.max(
            off,
            Math.abs(data[i + ch] - (ink[ch] + u * e1[ch] + v * e2[ch])),
          );
        }
        return off;
      };

      const outside: number[] = [];
      let insideColoured = 0;
      for (let y = 0; y < c.height; y += 1) {
        for (let x = 0; x < c.width; x += 1) {
          const i = (y * c.width + x) * 4;
          const within = x >= left && x < right && y >= top && y < bottom;
          if (within) {
            if (deviation(i) > 12) insideColoured += 1;
          } else {
            outside.push(deviation(i));
          }
        }
      }
      outside.sort((a, b) => a - b);
      return {
        outsideP999: outside[Math.floor(outside.length * 0.999)],
        outsideMax: outside[outside.length - 1],
        insideColoured,
      };
    },
    [shot, ring!] as const,
  );

  // Everything outside the planes still sits on the ink-paper line.
  expect(
    result.outsideP999,
    'a region outside the planes is off the ink/paper line',
  ).toBeLessThanOrEqual(2);
  expect(
    result.outsideMax,
    'a pixel outside the planes is off the ink/paper line',
  ).toBeLessThanOrEqual(6);

  // And the exemption is not vacuous: the plates really do carry colour, so a
  // future change that silently drained them would fail here too.
  expect(
    result.insideColoured,
    'the plates carry no colour, so the exemption is measuring nothing',
  ).toBeGreaterThan(500);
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
    ['00:47:55:00', 'NOW', "Now I'm building the next one."],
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

test('the work section carries its four projects as real, readable DOM', async ({ page }) => {
  await page.goto('/');
  const work = page.locator('section#work');
  await expect(work).toHaveCount(1);
  await expect(work).toHaveAttribute('role', 'region');
  await expect(work).toHaveAttribute('aria-label', 'Selected work');
  await expect(work.locator('ul > li')).toHaveCount(4);
  await expect(work.locator('[aria-live="polite"]')).toHaveCount(1);

  const projects = [
    {
      name: 'LUMSIGHT',
      meta: '2026 / SOLE BUILDER / VITE, REACT, TS, SUPABASE',
      figures: '800+ REVIEWS / 500+ Instructors / 700+ Courses',
      link: 'lumsight.me',
      href: 'https://lumsight.me',
    },
    {
      name: 'LAVEOR',
      meta: '2026 / CO-FOUNDER / REACT, VITE, SHOPIFY HEADLESS',
      figures: '2 PRODUCTS / 8 VARIANTS LIVE',
      link: 'laveor.com',
      href: 'https://laveor.com',
    },
    {
      name: 'INNOWI Partner Portal',
      meta: '2026 / INTERN, FULL BUILD / NEXT 15, POSTGRES, PANDADOC',
      figures: null,
      link: 'isoweb.innowi.com',
      href: 'https://isoweb.innowi.com',
    },
    {
      name: 'ORINTO',
      meta: '2026 / FOUNDER / NEXT 16, POSTGRES, GROQ LLAMA 3.3',
      figures: '2 ECOSYSTEMS INTEGRATED',
      link: 'IN BUILD',
      href: null,
    },
  ];

  for (const [index, project] of projects.entries()) {
    const item = work.locator('ul > li').nth(index);
    expect(await item.locator('h3').textContent()).toBe(project.name);
    expect(await item.locator('.work-meta').textContent()).toBe(project.meta);
    expect((await item.locator('.work-description').textContent())!.length).toBeGreaterThan(80);
    if (project.figures) {
      expect(await item.locator('.work-figures').textContent()).toBe(project.figures);
    }
    if (project.href) {
      // A real link to the live URL, not a span.
      await expect(item.locator('a')).toHaveAttribute('href', project.href);
      expect(await item.locator('a').textContent()).toBe(project.link);
    } else {
      // Orinto is not shipped, so it carries a status rather than a link.
      await expect(item.locator('a')).toHaveCount(0);
      expect(await item.locator('.work-status').textContent()).toBe(project.link);
    }
  }
});

test('the work list is never hidden from assistive tech', async ({ page }) => {
  await page.goto('/');
  const hidden = await page.$$eval('section#work ul, section#work ul *', (els) =>
    els
      .filter((el) => {
        const s = getComputedStyle(el);
        return s.display === 'none' || s.visibility === 'hidden';
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className || '(no class)'}`),
  );
  expect(hidden, `hidden from assistive tech: ${hidden.join(', ')}`).toHaveLength(0);

  // And it is not aria-hidden either, directly or by an ancestor.
  const buried = await page.$$eval('section#work ul', (els) =>
    els.filter((el) => el.closest('[aria-hidden="true"]') !== null).length,
  );
  expect(buried).toBe(0);
});

test('all three project links are reachable by keyboard and show focus', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('section#work a[href]');
  // Mobile repeats the centred project's link in the carousel controls, so the
  // element count varies by viewport. Three distinct destinations is the claim.
  const hrefs = new Set(
    await links.evaluateAll((els) => els.map((el) => el.getAttribute('href'))),
  );
  expect(hrefs.size, `distinct project links: ${[...hrefs].join(', ')}`).toBe(3);

  for (const href of ['https://lumsight.me', 'https://isoweb.innowi.com', 'https://laveor.com']) {
    // Scoped to the semantic list: mobile also surfaces the centred project's
    // link in the carousel controls, so a bare href selector matches twice
    // there. The list is the canonical keyboard path on every viewport.
    const link = page.locator(`section#work ul a[href="${href}"]`);
    await link.focus();
    const focused = await page.evaluate(
      (target) => document.activeElement?.getAttribute('href') === target,
      href,
    );
    expect(focused, `${href} could not take focus`).toBe(true);

    // And the reader can see where they are: a ring, and on screen.
    const seen = await link.evaluate((el) => {
      const s = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
        onScreen:
          box.width > 2 &&
          box.height > 2 &&
          box.bottom > 0 &&
          box.top < window.innerHeight,
      };
    });
    expect(seen.ring, `${href} has no focus ring`).toBe(true);
    expect(seen.onScreen, `${href} takes focus off screen`).toBe(true);
  }
});

/**
 * Counts every AudioContext the page constructs, from before the page loads.
 *
 * This is the only honest way to prove the site does not autoplay: not "was
 * anything audible", but "was an audio graph built at all".
 */
async function countAudioContexts(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
      __audioBuilt?: number;
    };
    target.__audioBuilt = 0;
    for (const key of ['AudioContext', 'webkitAudioContext'] as const) {
      const Real = target[key];
      if (!Real) continue;
      target[key] = class extends Real {
        constructor(...args: ConstructorParameters<typeof AudioContext>) {
          super(...args);
          target.__audioBuilt = (target.__audioBuilt ?? 0) + 1;
        }
      } as typeof AudioContext;
    }
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { __audioBuilt: number }).__audioBuilt,
    );
}

test('nothing audible is built before a deliberate gesture', async ({ page }) => {
  const built = await countAudioContexts(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);

  const toggle = page.locator('.sound-toggle');
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await built(), 'an AudioContext was built on load').toBe(0);

  // A hard reload leaves it silent.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  expect(await built(), 'a reload started the audio').toBe(0);

  // A drag is not a tap. Anything past the slop was a drag or a text
  // selection, and starting audio on either is indistinguishable from
  // autoplay to the person doing it.
  const frame = page.viewportSize()!;
  await page.mouse.move(frame.width / 2, frame.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(frame.width / 2 + 60, frame.height * 0.7, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(await built(), 'a drag across the hero started the audio').toBe(0);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // A click on a real control reaches that control, not the catcher beneath.
  await page.locator('.skip-link').focus();
  await page.locator('.skip-link').click();
  await page.waitForTimeout(500);
  expect(await built(), 'clicking the skip link started the audio').toBe(0);

  // Only a deliberate gesture builds the graph, and the button is one.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true', { timeout: 5_000 });
  expect(await built(), 'clicking the toggle did not build the audio').toBe(1);
  expect(await page.evaluate(() => window.localStorage.getItem('ambience'))).toBe('on');

  // Off again, and the choice is remembered.
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.localStorage.getItem('ambience'))).toBe('off');
});

test('a clean tap on the hero is the other deliberate gesture', async ({ page }) => {
  const built = await countAudioContexts(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const invitation = page.locator('.sound-invitation');
  await expect(invitation).toBeAttached({ timeout: 10_000 });

  // It waits, so it never competes with the name arriving. Read against the
  // page's own clock rather than the test's, because getting here takes an
  // amount of time that is not worth pretending to know.
  const early = await invitation.evaluate((el) => ({
    at: performance.now(),
    opacity: Number(getComputedStyle(el).opacity),
  }));
  // Mobile WebKit can take longer to hydrate than the invitation waits, in
  // which case there is no window left to observe and the claim is untestable
  // here. The tablet and desktop projects still assert it every run.
  if (early.at < 2_200) {
    expect(early.opacity, 'the invitation appeared immediately').toBeLessThan(0.05);
  }

  await expect(invitation).toHaveText(/tap.*sound/i);
  // A real control rather than decoration: it is the one thing on the hero
  // asking to be clicked, so it takes focus and announces itself.
  expect(await invitation.evaluate((el) => el.tagName.toLowerCase())).toBe('button');
  await expect(invitation).toHaveAttribute('aria-label', /sound/i);
  await expect(page.locator('.sound-catcher')).toHaveAttribute('data-live', '');
  await expect
    .poll(
      () => invitation.evaluate((el) => Number(getComputedStyle(el).opacity)),
      { timeout: 8_000, message: 'the invitation never appeared' },
    )
    .toBeGreaterThan(0.25);

  // Still nothing built: appearing is not accepting.
  expect(await built(), 'the invitation alone started the audio').toBe(0);

  const frame = page.viewportSize()!;
  await page.mouse.move(frame.width / 2, frame.height * 0.7);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-pressed', 'true', {
    timeout: 5_000,
  });
  expect(await built(), 'a clean tap did not build the audio').toBe(1);

  // It exists once per page view: the catcher is gone, not merely inert, and
  // it does not come back while this page is up.
  await expect(page.locator('.sound-catcher')).toHaveCount(0);
  await expect(invitation).toHaveCount(0);
  expect(await page.evaluate(() => window.localStorage.getItem('ambience'))).toBe('on');
  await page.waitForTimeout(3_500);
  await expect(page.locator('.sound-catcher')).toHaveCount(0);
  await expect(invitation).toHaveCount(0);

  // The next load offers it again. The offer is cheap and costs nothing to
  // decline, and someone arriving with the sound off has no other way of
  // knowing there is any. The counter installed at the top of this test
  // survives the reload, so it keeps counting across it.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1_000);
  await expect(page.locator('.sound-catcher')).toHaveCount(1);
  await expect(page.locator('.sound-invitation')).toHaveCount(1);

  // And it is still silent until they act, preference or no preference.
  expect(await built(), 'the second load started the audio on its own').toBe(0);
});

test('the catcher goes inert below the hero and leaves the ring alone', async ({ page }) => {
  test.skip(
    test.info().project.use.isMobile === true,
    'mobile WebKit cannot drive a wheel',
  );
  const built = await countAudioContexts(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.mouse.move(600, 450);

  const target = await page.evaluate(() => {
    const section = document.getElementById('work')!;
    return section.getBoundingClientRect().top + window.scrollY + window.innerHeight * 0.6;
  });
  for (let i = 0; i < 1600; i += 1) {
    const y = await page.evaluate(() => window.scrollY);
    if (Math.abs(target - y) <= 12) break;
    await page.mouse.wheel(0, Math.sign(target - y) * Math.min(400, Math.abs(target - y)));
    await page.waitForTimeout(6);
  }
  await page.waitForTimeout(2_500);

  // Inert: it can never intercept anything in the sections below.
  const catcher = page.locator('.sound-catcher');
  if (await catcher.count()) {
    expect(
      await catcher.evaluate((el) => getComputedStyle(el).pointerEvents),
      'the catcher is still live below the hero',
    ).toBe('none');
  }

  // The ring still drags, and dragging it starts no audio.
  const centred = () =>
    page.evaluate(() => document.querySelector('[aria-live]')?.textContent ?? '');
  const before = await centred();
  const frame = page.viewportSize()!;
  const from = frame.width * 0.85;
  const to = Math.max(10, from - 520);
  await page.mouse.move(from, frame.height * 0.55);
  await page.mouse.down();
  for (let x = from; x > to; x -= 13) {
    await page.mouse.move(x, frame.height * 0.55);
    await page.waitForTimeout(9);
  }
  await page.mouse.up();
  await page.waitForTimeout(2_200);

  expect(await centred(), 'the ring did not move under the drag').not.toBe(before);
  expect(await built(), 'dragging the ring started the audio').toBe(0);
});

test('a remembered choice waits for a gesture rather than autoplaying', async ({ page }) => {
  const built = await countAudioContexts(page);
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('ambience', 'on');
    } catch {
      // Storage unavailable; the test below still holds.
    }
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Remembered, but still silent: nothing has been touched yet.
  expect(await built(), 'a remembered choice autoplayed on load').toBe(0);
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-pressed', 'false');

  await page.mouse.click(40, 400);
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-pressed', 'true', {
    timeout: 5_000,
  });
  expect(await built()).toBe(1);
});

test('the toggle shows the action, not the state', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('.sound-toggle');
  const marks = () =>
    page.evaluate(() => ({
      play: Number(getComputedStyle(document.querySelector('.sound-play')!).opacity),
      mute: Number(getComputedStyle(document.querySelector('.sound-mute')!).opacity),
      label: document.querySelector('.sound-toggle')?.getAttribute('aria-label'),
    }));

  // Muted: a play mark, because a click will start it.
  const muted = await marks();
  expect(muted.play, 'the play mark is not shown when muted').toBeGreaterThan(0.5);
  expect(muted.mute, 'the mute mark is shown when muted').toBeLessThan(0.1);
  expect(muted.label).toBe('Turn on sound');

  // No text beside the icon repeating what the icon and the label already say.
  await expect(page.locator('.sound-label')).toHaveCount(0);

  // Both marks exist at all times, so the change is a cross-fade rather than a
  // swap, and the control never resizes under the cursor.
  const crossfades = await page.evaluate(() =>
    ['.sound-play', '.sound-mute'].every((sel) => {
      const s = getComputedStyle(document.querySelector(sel)!);
      return s.display !== 'none' && s.transitionDuration !== '0s';
    }),
  );
  expect(crossfades, 'the two marks do not cross-fade').toBe(true);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true', { timeout: 5_000 });
  await page.waitForTimeout(400);

  // Playing: a mute mark, because a click will stop it.
  const playing = await marks();
  expect(playing.play, 'the play mark is still shown while playing').toBeLessThan(0.1);
  expect(playing.mute, 'the mute mark is not shown while playing').toBeGreaterThan(0.5);
  expect(playing.label).toBe('Turn off sound');
});

test('the hero index stays inside the frame at every height', async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [1280, 700],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.waitForTimeout(600);

    const index = await page.evaluate(() => {
      const el = document.querySelector('.hero-index')!;
      const box = el.getBoundingClientRect();
      const lead = document.querySelector('.hero-lead')!.getBoundingClientRect();
      return {
        display: getComputedStyle(el).display,
        bottom: box.bottom,
        top: box.top,
        viewport: window.innerHeight,
        clearsLead: box.top >= lead.bottom - 1 || box.left >= lead.right - 1,
      };
    });

    expect(index.display, `the hero index is missing at ${width}x${height}`).not.toBe('none');
    expect(
      index.bottom,
      `the hero index is clipped at the bottom at ${width}x${height}`,
    ).toBeLessThanOrEqual(index.viewport - 1);
    expect(
      index.top,
      `the hero index is off the top at ${width}x${height}`,
    ).toBeGreaterThan(0);
    expect(
      index.clearsLead,
      `the hero index collides with the lead line at ${width}x${height}`,
    ).toBe(true);
  }

  // And it is still hidden where there is no room for it.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await page.waitForTimeout(400);
  expect(
    await page.evaluate(() => getComputedStyle(document.querySelector('.hero-index')!).display),
  ).toBe('none');
});

test('the first visit hint shows once, and never again', async ({ page }) => {
  const opacity = () =>
    page.evaluate(() =>
      Number(getComputedStyle(document.querySelector('.sound-hint')!).opacity),
    );

  await page.goto('/', { waitUntil: 'networkidle' });
  const hint = page.locator('.sound-hint');
  await expect(hint).toHaveText(/play for sound/i);
  // Decoration: the button already announces itself.
  await expect(hint).toHaveAttribute('aria-hidden', 'true');

  // It waits before it says anything. Read against the page's own clock: on a
  // loaded machine getting this far can already outrun the delay, and there is
  // then no window left in which the claim is observable.
  const early = await page
    .locator('.sound-hint')
    .evaluate((el) => ({
      at: performance.now(),
      opacity: Number(getComputedStyle(el).opacity),
    }));
  if (early.at < 1_800) {
    expect(early.opacity, 'the hint appeared immediately').toBeLessThan(0.1);
  }

  // Then it appears, then it goes.
  await expect
    .poll(opacity, { timeout: 14_000, message: 'the hint never appeared' })
    .toBeGreaterThan(0.9);
  await expect
    .poll(opacity, { timeout: 16_000, message: 'the hint never left' })
    .toBeLessThan(0.1);

  // And it is remembered, so a second visit is left alone.
  expect(await page.evaluate(() => window.localStorage.getItem('ambience-hint'))).toBe(
    'seen',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(3_500);
  expect(await opacity(), 'the hint came back on a second visit').toBeLessThan(0.1);
});

test('using the toggle retires the hint for good', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('.sound-toggle').click();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.localStorage.getItem('ambience-hint'))).toBe(
    'seen',
  );

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(3_500);
  const shown = await page.evaluate(() =>
    Number(getComputedStyle(document.querySelector('.sound-hint')!).opacity),
  );
  expect(shown, 'the hint returned after the toggle had been used').toBeLessThan(0.1);
});

test('the sound toggle is a real button a keyboard can work', async ({ page }) => {
  await page.goto('/');
  const toggle = page.locator('.sound-toggle');

  expect(await toggle.evaluate((el) => el.tagName.toLowerCase())).toBe('button');
  await expect(toggle).toHaveAttribute('aria-label', /sound/i);

  await toggle.focus();
  const seen = await toggle.evaluate((el) => {
    const s = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
      onScreen: box.top >= 0 && box.right <= window.innerWidth,
      width: box.width,
      height: box.height,
    };
  });
  expect(seen.ring, 'the sound toggle has no focus ring').toBe(true);
  expect(seen.onScreen).toBe(true);
  // A real target, not a decoration.
  expect(Math.min(seen.width, seen.height)).toBeGreaterThanOrEqual(44);

  // The label changes with the state, so it announces what it will do next.
  const before = await toggle.getAttribute('aria-label');
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true', { timeout: 5_000 });
  expect(await toggle.getAttribute('aria-label')).not.toBe(before);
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
        // Three deliberate exceptions, and this stays an allowlist rather than
        // a relaxation — the rule holds everywhere else, which is the point of
        // the test. The work carousel cards are handled objects in a fan and
        // the nav dots are dots; the custom cursor is a ring by definition and
        // only exists on pointer-fine devices, where it is the pointer rather
        // than a surface on the page.
        const roundedByDesign =
          el.classList.contains('wmc-card-face') ||
          el.classList.contains('wmc-dot') ||
          el.classList.contains('cursor-ring');
        const rounded =
          !roundedByDesign && radii.some((r) => parseFloat(r) > 0);
        // The hero's name is the site's one surface rather than a flat fill:
        // it carries a faint edge and a little weight underneath, as drop
        // shadows on the glyphs. Nothing else on the page has a shadow, and
        // the rest of this checks exactly what it checked before.
        const steel = el.classList.contains('hero-line');
        const shadowed =
          !steel && (s.boxShadow !== 'none' || s.textShadow !== 'none');
        if (!rounded && !shadowed) return null;
        return `${el.tagName.toLowerCase()}.${el.className || '(no class)'}: radius ${radii.join('/')} shadow ${s.boxShadow}`;
      })
      .filter(Boolean),
  );
  expect(offenders, `rounded or shadowed elements:\n${offenders.join('\n')}`).toHaveLength(0);
});

test('the page paints with the palette and nothing else', async ({ page }) => {
  await page.goto('/');
  const offenders = await page.$$eval(
    'html, body, body *',
    (els, [paper, ink, accent]) => {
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

      /*
       * On the ink-paper line, not merely at one of its ends.
       *
       * A tone between the two can be written either way: --paper at an
       * opacity over the ink ground, or an opaque color-mix of the two. They
       * paint the same pixels. This solves the mix from the green channel,
       * the heaviest in luminance, and then checks all three channels land
       * where that mix puts them. Anything with a hue of its own fails, which
       * is the thing this test exists to catch.
       */
      const onRamp = (rgb: number[], end: readonly number[]) => {
        const span = end[1] - ink[1];
        const t = (rgb[1] - ink[1]) / span;
        if (t < -0.02 || t > 1.02) return false;
        return rgb.every(
          (c, i) => Math.abs(c - (ink[i] + t * (end[i] - ink[i]))) <= 1.5,
        );
      };
      const allowed = (value: string) => {
        const parsed = parse(value);
        if (!parsed) return value.trim() === 'transparent' || value.trim() === 'none';
        if (parsed.alpha === 0) return true;
        // Either ramp. A hue that is on neither is still a third colour.
        return onRamp(parsed.rgb, paper) || onRamp(parsed.rgb, accent);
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
            // A gradient is allowed only if it is a gradient, and only if
            // every stop in it sits on the ink-paper line. The hero's name is
            // a tonal run of --paper opacities; anything else, an image or a
            // stop off the line, still fails here.
            const stops = value.match(
              /(?:rgba?\([^)]*\)|color\(srgb[^)]*\))/g,
            );
            if (!/^(linear|radial|conic)-gradient\(/.test(value) || !stops?.length) {
              bad.push(`${el.tagName.toLowerCase()}: ${name} ${value}`);
            } else {
              for (const stop of stops) {
                if (!allowed(stop)) {
                  bad.push(`${el.tagName.toLowerCase()}: gradient stop ${stop}`);
                }
              }
            }
          } else if (!allowed(value)) {
            bad.push(`${el.tagName.toLowerCase()}.${el.className || '(no class)'}: ${name} ${value}`);
          }
        }
      }
      return bad;
    },
    [PAPER, INK_RGB, ACCENT] as const,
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
/**
 * Scroll to a document position and stay there.
 *
 * Lenis carries a target of its own, ahead of the position the page reports,
 * so a loop that stops the moment window.scrollY is close enough can leave
 * hundreds of pixels still queued, and the page then settles a whole step
 * away from where the assertion thinks it is. Coarse approach, let it settle,
 * then correct against where it actually landed.
 */
async function settleTo(page: Page, target: number): Promise<number> {
  for (let round = 0; round < 8; round += 1) {
    const step = round === 0 ? 600 : 90;
    for (let i = 0; i < 400; i += 1) {
      const y = await page.evaluate(() => window.scrollY);
      if (Math.abs(target - y) <= 8) break;
      await page.mouse.wheel(0, Math.sign(target - y) * Math.min(step, Math.abs(target - y)));
      await page.waitForTimeout(4);
    }
    // Wait for the scroll to actually stop, not for a number of milliseconds.
    // A fixed wait is a race that a machine running three workers loses, and
    // it lost it by 5px on one run, which is the whole reason this is a
    // quiescence check now.
    const y = await quiesce(page);
    // Well inside half a step, which is 450px on a 900px frame.
    if (Math.abs(target - y) <= 100) break;
  }
  return quiesce(page);
}

/**
 * The scroll position once Lenis has stopped moving it.
 *
 * Returns as soon as the position has held for several consecutive reads,
 * rather than after a fixed wait, and gives up after a bounded number of
 * polls so a stuck page fails the assertion instead of hanging the test.
 */
async function quiesce(page: Page): Promise<number> {
  let last = Number.NaN;
  let stable = 0;
  let y = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 160 && stable < 6; i += 1) {
    await page.waitForTimeout(50);
    y = await page.evaluate(() => window.scrollY);
    if (Math.abs(y - last) < 0.5) stable += 1;
    else {
      stable = 0;
      last = y;
    }
  }
  return y;
}

async function worstContrast(page: Page): Promise<{ label: string; ratio: number }[]> {
  const boxes = await page.$$eval('.page-content *', (els) =>
    els
      .filter((el) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        // Effective opacity, not the element's own: the contact section fades
        // its whole block in, and a child at opacity 1 inside a wrapper at 0
        // is not painted at all.
        let node: Element | null = el;
        let painted = 1;
        while (node) {
          painted *= Number(getComputedStyle(node).opacity);
          node = node.parentElement;
        }
        if (painted < 0.99) return false;
        // aria-hidden is NOT a reason to skip: the work section's card band
        // is hidden from assistive tech because the same copy is carried by
        // the real list beside it, but it is the text a sighted reader
        // actually reads, and it is the text sitting over the point field.
        // Decorative marks carry no text nodes, so the next filter drops them.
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
    // `color` alone does not hide type whose fill comes from a background
    // clipped to the glyphs: the letters would still be in the shot, and each
    // one would be measured against itself.
    style.textContent =
      '.page-content, .page-content * {' +
      ' color: transparent !important;' +
      ' -webkit-text-fill-color: transparent !important;' +
      ' background-image: none !important;' +
      ' filter: none !important; }';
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
  // Seven stops, each with a settle and two screenshots.
  test.setTimeout(180_000);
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

  // And over the ring, where the copy sits in front of a lit plane.
  const work = await page.evaluate(() => {
    const section = document.getElementById('work')!;
    const box = section.getBoundingClientRect();
    return { top: box.top + window.scrollY, height: box.height };
  });
  // Every one of the four card positions, not a sample of two: each card's
  // copy sits over a different part of the field, and the field is thinned
  // under the band rather than covered.
  for (const [index, at] of [1 / 12, 3 / 12, 5 / 12, 7 / 12].entries()) {
    stops.push({ name: `work card ${index + 1}`, y: work.top + work.height * at });
  }

  // And on the inverted ground, where every rule about which colour is the
  // background and which is the type runs the other way round.
  const contact = await page.evaluate(() => {
    const section = document.getElementById('contact')!;
    const box = section.getBoundingClientRect();
    return { top: box.top + window.scrollY, height: box.height };
  });
  stops.push({
    name: 'contact settled',
    y: contact.top + (contact.height - (await page.evaluate(() => window.innerHeight))),
  });

  const failures: string[] = [];
  for (const stop of stops) {
    await page.evaluate((y) => window.scrollTo(0, y), stop.y);
    await page.waitForTimeout(2200);
    for (const result of await worstContrast(page)) {
      const floor = Number(/needs ([\d.]+)/.exec(result.label)![1]);
      // A gate reports pass or fail; the numbers behind it are worth having
      // when a brief asks for them, so they are one env var away.
      if (process.env.REPORT_CONTRAST) {
        console.log(`  ${stop.name} | ${result.label} | ${result.ratio}`);
      }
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

    // The work section falls back to a static stacked list, images and all.
    await expect(page.locator('section#work ul > li')).toHaveCount(4);
    await expect(page.locator('section#work img')).toHaveCount(4);
    const plates = await page.$$eval('section#work img', (els) =>
      els.map((el) => Number(getComputedStyle(el).opacity)),
    );
    expect(plates.every((o) => o === 1), 'a plate is not at full opacity').toBe(true);

    // Contact renders already inverted, with no cross-fade to sit through.
    const settled = await page.evaluate(() => ({
      inversion: Number(
        getComputedStyle(document.documentElement)
          .getPropertyValue('--inversion')
          .trim(),
      ),
      type: Number(getComputedStyle(document.querySelector('.contact-inner')!).opacity),
      ground: Number(getComputedStyle(document.querySelector('.contact-ground')!).opacity),
    }));
    expect(settled.inversion, 'contact is not already inverted').toBe(1);
    expect(settled.type, 'the contact type is not already there').toBe(1);
    expect(settled.ground, 'the inverted ground is not already there').toBe(1);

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


/* -------------------------------------------------------------------------- */
/* Station 4 — contact, the inversion, and the 404                            */
/* -------------------------------------------------------------------------- */

/**
 * The inversion's window, in the contact section's own 0..1. These are the
 * values `components/camera-rig.tsx` exports and `components/contact.tsx`
 * runs on; they are written out here rather than imported because that module
 * pulls in three and a GLSL loader that this runner has no business building.
 */
const INVERSION_FROM = 0.04;
const INVERSION_TO = 0.46;

/** `#RRGGBB` as the `rgb(r, g, b)` a computed style reports. */
function hexToRgb(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())!;
  return `rgb(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)})`;
}

/** The contact section's own 0..1, as a document scroll position. */
async function contactScroll(page: Page, fraction: number): Promise<number> {
  return page.evaluate((f) => {
    const box = document.getElementById('contact')!.getBoundingClientRect();
    const top = box.top + window.scrollY;
    return top + f * (box.height - window.innerHeight);
  }, fraction);
}

test('the contact section carries its copy exactly', async ({ page }) => {
  await page.goto('/');
  const contact = page.locator('section#contact');
  await expect(contact).toHaveCount(1);
  await expect(contact).toHaveAttribute('aria-label', 'Contact');

  // Nothing here is invented: every value is in docs/content.md.
  await expect(contact.locator('.contact-eyebrow')).toHaveText('04 / Contact');

  // The address is a copy-to-clipboard button now rather than a mailto link,
  // so it lives in its two spans instead of an href. The trailing "Copy"
  // affordance is part of the button, so read the spans and not innerText.
  const email = contact.locator('.contact-email');
  await expect(email).toHaveCount(1);
  expect(await email.evaluate((el) => el.tagName)).toBe('BUTTON');
  const address =
    ((await email.locator('.contact-email-user').textContent()) ?? '') +
    ((await email.locator('.contact-email-host').textContent()) ?? '');
  expect(address.replace(/\s+/g, '')).toBe('awaisnadeem548@gmail.com');

  const handles = contact.locator('.contact-handle');
  await expect(handles).toHaveCount(3);
  const expected = [
    ['LinkedIn', 'awais-nadeem21', 'https://www.linkedin.com/in/awais-nadeem21'],
    ['X', 'Awais97302060', 'https://x.com/Awais97302060'],
    ['GitHub', 'awaisn21', 'https://github.com/awaisn21'],
  ];
  for (const [index, [service, handle, href]] of expected.entries()) {
    const row = handles.nth(index);
    await expect(row).toHaveAttribute('href', href);
    await expect(row.locator('.contact-service')).toHaveText(service);
    await expect(row.locator('.contact-name')).toHaveText(handle);
    // A real link off the site says so, and says it out loud as well.
    await expect(row).toHaveAttribute('target', '_blank');
    await expect(row.locator('.contact-away')).toHaveCount(1);
    await expect(row.locator('.visually-hidden')).toHaveText('opens in a new tab');
  }

  const foot = (await contact.locator('.contact-foot').textContent()) ?? '';
  expect(foot).toContain('Lahore, Pakistan');
  expect(foot).toContain(String(new Date().getFullYear()));

  // The section is two viewports: the ground turns over across the first and
  // the page rests on the second.
  const steps = await page.evaluate(() => {
    const box = document.getElementById('contact')!.getBoundingClientRect();
    return box.height / window.innerHeight;
  });
  expect(steps).toBeGreaterThan(1.9);
  expect(steps).toBeLessThan(2.1);
});

test('the inversion never paints type a reader cannot read', async ({ page }) => {
  test.slow();
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const ground: number[] = [];
  const failures: string[] = [];

  // 0, 25, 50, 75 and 100% of the cross-fade, not only its ends: three things
  // move at once here and the middle is where contrast can collapse.
  for (const step of [0, 0.25, 0.5, 0.75, 1]) {
    const local = INVERSION_FROM + step * (INVERSION_TO - INVERSION_FROM);
    await page.evaluate((y) => window.scrollTo(0, y), await contactScroll(page, local));
    await page.waitForTimeout(1800);

    ground.push(
      await page.evaluate(() =>
        Number(
          getComputedStyle(document.documentElement)
            .getPropertyValue('--inversion')
            .trim(),
        ),
      ),
    );

    // worstContrast() only reports what is actually painted, so a block that
    // has not arrived yet is not measured. Everything that IS painted has to
    // clear its floor.
    for (const result of await worstContrast(page)) {
      const floor = Number(/needs ([\d.]+)/.exec(result.label)![1]);
      if (result.ratio < floor) {
        failures.push(`${Math.round(step * 100)}%: ${result.label} measured ${result.ratio}`);
      }
    }
  }

  expect(failures, `below AA during the inversion:\n${failures.join('\n')}`).toHaveLength(0);

  // And the ground really did travel: --ink at the start, --paper at the end,
  // monotonically, with no step back.
  expect(ground[0]).toBeLessThan(0.02);
  expect(ground[4]).toBeGreaterThan(0.98);
  for (let i = 1; i < ground.length; i += 1) {
    expect(ground[i], `the inversion went backwards at step ${i}`).toBeGreaterThanOrEqual(
      ground[i - 1] - 1e-3,
    );
  }
});

test('the contact type arrives on a ground that is already paper', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await page.evaluate((y) => window.scrollTo(0, y), await contactScroll(page, 1));
  await page.waitForTimeout(2000);

  const settled = await page.evaluate(() => {
    const inner = document.querySelector('.contact-inner')!;
    const ground = document.querySelector('.contact-ground')!;
    const box = ground.getBoundingClientRect();
    return {
      type: Number(getComputedStyle(inner).opacity),
      ground: Number(getComputedStyle(ground).opacity),
      // Full bleed: the ground is the page turning over, not a panel on it.
      width: Math.round(box.width),
      viewport: window.innerWidth,
      colour: getComputedStyle(document.querySelector('.contact-email')!).color,
      ink: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),
    };
  });

  expect(settled.type).toBeGreaterThan(0.99);
  expect(settled.ground).toBeGreaterThan(0.99);
  expect(settled.width).toBe(settled.viewport);
  // The type never cross-fades: it is --ink from the moment it exists.
  expect(settled.colour).toBe(hexToRgb(settled.ink));
});

test('focus is visible on the inverted ground', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await page.evaluate((y) => window.scrollTo(0, y), await contactScroll(page, 1));
  await page.waitForTimeout(2000);

  // Everything focusable on the inverted ground: the three handles, plus the
  // address, which is a copy button rather than a link. Counting anchors alone
  // would quietly stop covering the address.
  const links = page.locator('#contact a, #contact button');
  const count = await links.count();
  expect(count).toBe(4);

  for (let i = 0; i < count; i += 1) {
    const link = links.nth(i);
    await link.focus();
    const ring = await link.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        colour: style.outlineColor,
        width: parseFloat(style.outlineWidth),
        style: style.outlineStyle,
        ink: getComputedStyle(document.documentElement)
          .getPropertyValue('--ink')
          .trim(),
      };
    });
    // --ink, not --paper: the ground under it is inverted, and a paper ring on
    // a paper ground is no ring at all. Measured, not assumed.
    expect(ring.style, `link ${i} has no focus ring`).not.toBe('none');
    expect(ring.width, `link ${i} focus ring is too thin`).toBeGreaterThanOrEqual(2);
    expect(ring.colour, `link ${i} focus ring is not --ink`).toBe(hexToRgb(ring.ink));
  }
});

test('the address breaks rather than overflowing on a narrow frame', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  await page.evaluate((y) => window.scrollTo(0, y), await contactScroll(page, 1));
  await page.waitForTimeout(1200);

  const fit = await page.evaluate(() => {
    const email = document.querySelector('.contact-email')!;
    const box = email.getBoundingClientRect();
    return {
      right: box.right,
      lines: box.height / parseFloat(getComputedStyle(email).fontSize),
      viewport: window.innerWidth,
      scroll: document.documentElement.scrollWidth,
    };
  });

  expect(fit.right).toBeLessThanOrEqual(fit.viewport + 1);
  expect(fit.scroll, 'the page scrolls sideways at 320px').toBeLessThanOrEqual(
    fit.viewport + 1,
  );
  // The address now holds one line on a phone by choice. What matters is that
  // it fits: the two assertions above are the real guard, and they are checked
  // at 320px, narrower than any phone we target. This one only pins that the
  // line box has not collapsed or grown a stray wrap.
  expect(fit.lines).toBeGreaterThan(0.6);
  expect(fit.lines).toBeLessThan(1.4);
});

test('the 404 is a real page on the same scene', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    // The navigation itself is a 404 by design, and the browser logs the
    // status of every response. That line is the page working, not an error.
    const text = message.text();
    if (message.type() !== 'error') return;
    if (/status of 404/.test(text)) return;
    errors.push(text);
  });
  page.on('pageerror', (error) => errors.push(String(error)));

  const response = await page.goto('/this-page-does-not-exist');
  expect(response?.status()).toBe(404);
  await page.waitForTimeout(1500);

  // The same scene, not a framework default.
  await expect(page.locator('.scene-canvas canvas')).toHaveCount(1);
  await expect(page.locator('.rail')).toHaveCount(1);
  await expect(page.locator('.grain')).toHaveCount(1);

  await expect(page.locator('.lost-code')).toHaveText('Error / 404');
  const title = page.locator('h1');
  await expect(title).toHaveCount(1);
  await expect(title).toHaveText('Nothing here.');

  const link = page.locator('.lost-link');
  await expect(link).toHaveText('Return to start');
  await expect(link).toHaveAttribute('href', '/');
  expect(
    await link.evaluate((el) => getComputedStyle(el).textDecorationLine),
  ).toContain('underline');

  // No humour, no illustration, no emoji. The field carries the page.
  const body = await page.locator('main').innerText();
  expect(/\p{Extended_Pictographic}/u.test(body)).toBe(false);
  await expect(page.locator('main img, main svg')).toHaveCount(0);

  expect(errors, `console errors on the 404:\n${errors.join('\n')}`).toHaveLength(0);
});

/* -------------------------------------------------------------------------- */
/* The work CTA                                                               */
/* -------------------------------------------------------------------------- */

/**
 * The one exit from the work section.
 *
 * It lives inside `section.work`, which captures the pointer to drive the
 * ring. A capture on an ancestor retargets pointerup, so the browser resolves
 * the click to the section and the button never sees one. That is a silent
 * failure: the control looks fine and does nothing. This asserts the click
 * lands, and that the chip is legible rather than a hairline on a moving
 * field.
 */
test('the work CTA is legible and its click opens the modal', async ({ page }) => {
  const viewport = page.viewportSize()!;
  test.skip(viewport.width < 768, 'under 768px there is no ring and no CTA');

  await page.goto('/');

  // Into the work section, far enough that the CTA has mounted.
  for (let i = 0; i < 600; i += 1) {
    const there = await page.evaluate(
      () => document.getElementById('work')!.getBoundingClientRect().top <= 0,
    );
    if (there) break;
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(6);
  }

  const cta = page.locator('.work-cta');
  await expect(cta).toBeVisible({ timeout: 10_000 });

  // Legibility, read once the entry animation has settled: `work-cta-in` holds
  // the chip at 0 until it plays, so a single read right after mount measures
  // the animation rather than the design.
  await expect
    .poll(
      () => cta.evaluate((el) => Number(getComputedStyle(el).opacity)),
      { timeout: 5_000, message: 'the CTA settles at full strength' },
    )
    .toBe(1);

  const paint = await cta.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { background: cs.backgroundColor, borderColor: cs.borderTopColor };
  });
  expect(
    paint.background,
    'the CTA carries its own ground rather than sitting on the scene',
  ).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);

  // The actual bug: the click has to reach the button, not the section.
  await cta.click();
  await expect(page.locator('.wm-backdrop[role="dialog"]')).toBeVisible();

  // And it closes again, so the section is not left unusable.
  await page.locator('.wm-close').click();
  await expect(page.locator('.wm-backdrop')).toHaveCount(0);
});
