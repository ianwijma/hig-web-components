// glass-disclosure-triangle and glass-disclosure-chevron (S05-a, S05-b): angles, mirroring, first render, turn, Reduce Motion, semantics, size.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./disclosure-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

const TAGS = [
  { tag: 'glass-disclosure-triangle', closed: 0, open: 90 },
  { tag: 'glass-disclosure-chevron', closed: 90, open: -90 },
] as const;

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassDisclosure.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-disclosure-triangle, glass-disclosure-chevron')].map(
        (e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete,
      ),
    );
  }, markup);
}

/** The turn of the first glyph in degrees (0 when there is none). */
function angle(): Promise<number> {
  return page.evaluate(() => {
    const glyph = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!.shadowRoot!.querySelector('.main')!;
    const value = parseFloat(getComputedStyle(glyph).rotate);
    return Number.isFinite(value) ? value : 0;
  });
}

/** Opacity of the glyph and of the ghost (the old angle of a crossfade) of the first element. */
function opacities(): Promise<{ glyph: number; ghost: number }> {
  return page.evaluate(() => {
    const root = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!.shadowRoot!;
    return {
      glyph: parseFloat(getComputedStyle(root.querySelector('.main')!).opacity),
      ghost: parseFloat(getComputedStyle(root.querySelector('.ghost')!).opacity),
    };
  });
}

/** Number of Web Animations on the glyph and the ghost of the first element. */
function animationCount(): Promise<number> {
  return page.evaluate(() => {
    const root = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!.shadowRoot!;
    return [...root.querySelectorAll('svg')].reduce((count, svg) => count + svg.getAnimations().length, 0);
  });
}

/** Sets `open` on the first element (several values run in one task) and waits for the update, then samples the angle once per frame. */
function toggleAndSample(values: boolean[], frames: number): Promise<number[]> {
  return page.evaluate(
    async ({ values, frames }) => {
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron') as HTMLElement & {
        open: boolean;
        updateComplete: Promise<unknown>;
      };
      for (const value of values) el.open = value;
      await el.updateComplete;
      const glyph = el.shadowRoot!.querySelector('.main')!;
      const read = () => parseFloat(getComputedStyle(glyph).rotate) || 0;
      const samples = [read()];
      for (let i = 0; i < frames; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        samples.push(read());
      }
      return samples;
    },
    { values, frames },
  );
}

for (const { tag, closed, open } of TAGS) {
  test(`${tag}: closed and open angles`, async () => {
    await mount(`<${tag}></${tag}><${tag} open></${tag}>`);
    const angles = await page.evaluate(() =>
      [...document.querySelectorAll('glass-disclosure-triangle, glass-disclosure-chevron')].map(
        (e) => parseFloat(getComputedStyle(e.shadowRoot!.querySelector('.main')!).rotate) || 0,
      ),
    );
    expect(angles).toEqual([closed, open]);
  });

  test(`${tag}: open reflects as an attribute and as the open state`, async () => {
    await mount(`<${tag}></${tag}>`);
    const result = await page.evaluate(async () => {
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron') as HTMLElement & {
        open: boolean;
        updateComplete: Promise<unknown>;
      };
      el.open = true;
      await el.updateComplete;
      return { attribute: el.hasAttribute('open'), state: el.matches(':state(open)') };
    });
    expect(result).toEqual({ attribute: true, state: true });
  });
}

// ---- mirroring

/** The transform of the glyph box (`.base`) of the first element. */
function baseTransform(): Promise<string> {
  return page.evaluate(() => {
    const base = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!.shadowRoot!.querySelector('.base')!;
    return getComputedStyle(base).transform;
  });
}
const MIRRORED = 'matrix(-1, 0, 0, 1, 0, 0)';

for (const { tag } of TAGS) {
  test(`${tag}: .base mirrors with dir="rtl" on an ancestor, not in LTR`, async () => {
    await mount(`<div dir="rtl"><${tag}></${tag}></div>`);
    expect(await baseTransform()).toBe(MIRRORED);
    await mount(`<div dir="ltr"><${tag}></${tag}></div>`);
    expect(await baseTransform()).toBe('none');
  });

  test(`${tag}: .base mirrors with the dir attribute (setting) on the element`, async () => {
    await mount(`<${tag} dir="rtl"></${tag}>`);
    expect(await baseTransform()).toBe(MIRRORED);
  });

  test(`${tag}: dir="ltr" on the element in an rtl page is not mirrored`, async () => {
    await mount(`<div dir="rtl"><${tag} dir="ltr"></${tag}></div>`);
    expect(await baseTransform()).toBe('none');
  });

  test(`${tag}: configure({ dir: 'rtl' }) mirrors on an ltr page`, async () => {
    await page.evaluate(() => window.glassDisclosure.configure({ dir: 'rtl' }));
    await mount(`<${tag}></${tag}>`);
    expect(await baseTransform()).toBe(MIRRORED);
  });

  test(`${tag}: the turn is on the glyph, so the angle is the same in rtl`, async () => {
    await mount(`<div dir="rtl"><${tag} open></${tag}></div>`);
    expect(await angle()).toBe(TAGS.find((t) => t.tag === tag)!.open);
  });
}

// ---- first render

for (const { tag, open } of TAGS) {
  test(`${tag}: open in markup: final angle at the first update, nothing animates`, async () => {
    await mount(`<${tag} open></${tag}>`);
    expect(await angle()).toBe(open);
    expect(await animationCount()).toBe(0);
    expect(await opacities()).toEqual({ glyph: 1, ghost: 0 });
    // Still there after some frames: nothing runs.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await angle()).toBe(open);
  });

  test(`${tag}: open set as a property before define() (upgrade): final angle at once`, async () => {
    const result = await page.evaluate(async (t) => {
      document.body.innerHTML = `<${t}></${t}>`;
      const el = document.querySelector(t) as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
      el.open = true;
      window.glassDisclosure.defineAll();
      await el.updateComplete;
      const glyph = el.shadowRoot!.querySelector('.main')!;
      return { angle: parseFloat(getComputedStyle(glyph).rotate), animations: glyph.getAnimations().length, attribute: el.hasAttribute('open') };
    }, tag);
    expect(result).toEqual({ angle: open, animations: 0, attribute: true });
  });
}

// ---- the turn

for (const { tag, closed, open } of TAGS) {
  test(`${tag}: opening turns through the angles in between and ends at the open angle`, async () => {
    await mount(`<${tag}></${tag}>`);
    const samples = await toggleAndSample([true], 90);
    const between = samples.filter((value) => (value - closed) * (value - open) < 0);
    expect(between.length).toBeGreaterThan(2);
    expect(samples.at(-1)).toBeCloseTo(open, 0);
    expect(await angle()).toBeCloseTo(open, 0);
  });

  test(`${tag}: several toggles in one task animate to the last value only`, async () => {
    await mount(`<${tag}></${tag}>`);
    // true, false, true: ends open, and the first sample is still the closed angle.
    const samples = await toggleAndSample([true, false, true], 90);
    expect(samples[0]).toBeCloseTo(closed, 0);
    expect(samples.at(-1)).toBeCloseTo(open, 0);
    // true, false: nothing changed, nothing moves.
    await mount(`<${tag}></${tag}>`);
    const still = await toggleAndSample([true, false], 5);
    expect(still.every((value) => value === closed)).toBe(true);
  });

  test(`${tag}: toggling mid-turn turns back from the current angle and ends closed`, async () => {
    await mount(`<${tag}></${tag}>`);
    const result = await page.evaluate(async () => {
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron') as HTMLElement & {
        open: boolean;
        updateComplete: Promise<unknown>;
      };
      const glyph = el.shadowRoot!.querySelector('.main')!;
      const read = () => parseFloat(getComputedStyle(glyph).rotate) || 0;
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const start = read();
      el.open = true;
      await el.updateComplete;
      for (let i = 0; i < 6; i++) await frame();
      const mid = read();
      el.open = false;
      await el.updateComplete;
      const first = read();
      for (let i = 0; i < 120; i++) await frame();
      return { start, mid, first, end: read() };
    });
    // Mid-turn: moved away from the start, not yet at the target; the reversal starts there, not with a jump.
    expect(result.mid).not.toBe(result.start);
    expect(Math.abs(result.first - result.mid)).toBeLessThan(10);
    expect(result.end).toBeCloseTo(closed, 0);
  });
}

// ---- Reduce Motion

const REDUCED = [
  ['motion="reduced"', 'motion="reduced"', undefined],
  ['the system setting', '', { reducedMotion: 'reduce' as const }],
] as const;

for (const { tag, closed, open } of TAGS) {
  for (const [name, attribute, media] of REDUCED) {
    test(`${tag}: Reduce Motion (${name}): the angle jumps and the old angle fades out while the new one fades in`, async () => {
      if (media) await page.emulateMedia(media);
      await mount(`<${tag} ${attribute}></${tag}>`);
      const result = await page.evaluate(async () => {
        const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron') as HTMLElement & {
          open: boolean;
          updateComplete: Promise<unknown>;
        };
        const root = el.shadowRoot!;
        const glyph = root.querySelector('.main')!;
        const ghost = root.querySelector('.ghost')!;
        const read = (node: Element, property: 'rotate' | 'opacity') => parseFloat(getComputedStyle(node)[property]) || 0;
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        el.open = true;
        await el.updateComplete;
        const at = { angle: read(glyph, 'rotate'), ghostAngle: read(ghost, 'rotate'), glyph: read(glyph, 'opacity'), ghost: read(ghost, 'opacity') };
        for (let i = 0; i < 4; i++) await frame();
        const mid = { glyph: read(glyph, 'opacity'), ghost: read(ghost, 'opacity') };
        for (let i = 0; i < 120; i++) await frame();
        const end = { glyph: read(glyph, 'opacity'), ghost: read(ghost, 'opacity'), angle: read(glyph, 'rotate') };
        return { at, mid, end };
      });
      // The glyph is at the new angle at once, the ghost still shows the old one, fully visible.
      expect(result.at.angle).toBe(open);
      expect(result.at.ghostAngle).toBe(closed);
      expect(result.at.ghost).toBe(1);
      expect(result.at.glyph).toBe(0);
      // Crossfading: the ghost fades out, the glyph fades in, and neither overshoots.
      expect(result.mid.ghost).toBeLessThan(1);
      expect(result.mid.glyph).toBeGreaterThan(0);
      expect(result.mid.ghost).toBeGreaterThanOrEqual(0);
      expect(result.mid.glyph).toBeLessThanOrEqual(1);
      expect(result.end).toEqual({ glyph: 1, ghost: 0, angle: open });
    });
  }

  test(`${tag}: motion="none": jumps, no fade, no animation`, async () => {
    await mount(`<${tag} motion="none"></${tag}>`);
    const samples = await toggleAndSample([true], 6);
    expect(samples.every((value) => value === open)).toBe(true);
    expect(await opacities()).toEqual({ glyph: 1, ghost: 0 });
    expect(await animationCount()).toBe(0);
  });
}

// ---- semantics

for (const { tag } of TAGS) {
  test(`${tag}: hidden from assistive technology, no role, no name`, async () => {
    await mount(`<${tag}></${tag}>`);
    const internals = await page.evaluate(() => {
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron') as unknown as {
        internals: { role: string | null; ariaLabel: string | null; ariaHidden: string | null };
      };
      return { role: el.internals.role, name: el.internals.ariaLabel, hidden: el.internals.ariaHidden };
    });
    expect(internals).toEqual({ role: null, name: null, hidden: 'true' });
  });

  test(`${tag}: axe is clean in a button with aria-expanded, and the button's name is its text`, async () => {
    await mount(
      `<main><h1>Test page</h1><button aria-expanded="false">Details <${tag}></${tag}></button><button aria-expanded="true">More <${tag} open></${tag}></button></main>`,
    );
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'disclosure test';
    });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    expect(await page.getByRole('button', { name: 'Details', exact: true }).count()).toBe(1);
    expect(await page.getByRole('button', { name: 'More', exact: true }).count()).toBe(1);
  });

  test(`${tag}: not interactive: a click reaches the button, no pointer capture`, async () => {
    await mount(`<button id="b" style="padding:20px"><${tag} text-style="large-title"></${tag}></button>`);
    await page.evaluate(() => {
      const w = window as unknown as { clicks: number; captures: number };
      w.clicks = 0;
      w.captures = 0;
      document.getElementById('b')!.addEventListener('click', () => w.clicks++);
      const original = Element.prototype.setPointerCapture;
      Element.prototype.setPointerCapture = function (id: number) {
        w.captures++;
        return original.call(this, id);
      };
    });
    await page.locator(tag).click();
    const result = await page.evaluate(() => {
      const w = window as unknown as { clicks: number; captures: number };
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!;
      return { clicks: w.clicks, captures: w.captures, captured: el.hasPointerCapture(1) };
    });
    expect(result).toEqual({ clicks: 1, captures: 0, captured: false });
  });
}

// ---- size and stroke

/** Width and height of the first element. */
function box(): Promise<{ width: number; height: number }> {
  return page.evaluate(() => {
    const rect = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
}

for (const { tag } of TAGS) {
  test(`${tag}: the size follows text-style and scale like an icon`, async () => {
    const sizes: Record<string, number> = {};
    for (const [name, attributes] of [
      ['body', ''],
      ['small', 'scale="small"'],
      ['large', 'scale="large"'],
      ['title-1', 'text-style="title-1"'],
      ['caption-2', 'text-style="caption-2"'],
    ] as const) {
      await mount(`<${tag} ${attributes}></${tag}>`);
      const { width, height } = await box();
      expect(width).toBe(height);
      sizes[name] = width;
    }
    expect(sizes.body).toBeGreaterThan(0);
    expect(sizes.small! / sizes.body!).toBeCloseTo(0.8, 2);
    expect(sizes.large! / sizes.body!).toBeCloseTo(1.25, 2);
    expect(sizes['title-1']).toBeGreaterThan(sizes.body!);
    expect(sizes['caption-2']).toBeLessThan(sizes.body!);
  });

  test(`${tag}: the stroke is the text colour (currentColor)`, async () => {
    await mount(`<p style="color: rgb(10, 120, 200)"><${tag} open></${tag}></p>`);
    const result = await page.evaluate(() => {
      const el = document.querySelector('glass-disclosure-triangle, glass-disclosure-chevron')!;
      const glyph = el.shadowRoot!.querySelector('.main')!;
      const style = getComputedStyle(glyph);
      return { stroke: style.stroke, color: getComputedStyle(el.parentElement!).color, fill: style.fill, width: parseFloat(style.strokeWidth) };
    });
    expect(result.stroke).toBe(result.color);
    expect(result.stroke).toBe('rgb(10, 120, 200)');
    expect(result.fill).toBe('none');
    expect(result.width).toBeGreaterThan(0);
  });
}
