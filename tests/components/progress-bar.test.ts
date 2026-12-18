// glass-progress-bar (S41, C6-01): native progress semantics, naming, fill direction, indeterminate loop, Reduce Motion,
// thickness, forced colours, attribute removal, removal mid-loop.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassProgressBar } from './progress-bar-fixture';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./progress-bar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  page.setDefaultTimeout(3000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    // Lit prints its own dev mode notice as a warning.
    if (message.type() === 'warning' && !message.text().startsWith('Lit is in dev mode')) warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Bar = GlassProgressBar;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassProgressBar.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Bar>('glass-progress-bar')].map((el) => el.updateComplete));
  }, markup);
}

/** Runs a function on the first bar in the page, then waits for its update. `arg` is a JSON value. */
function onEl<T, A = undefined>(fn: (el: Bar, arg: A) => T, arg?: A): Promise<Awaited<T>> {
  return page.evaluate(
    `(async () => { const el = document.querySelector('glass-progress-bar'); const arg = ${JSON.stringify(arg ?? null)}; const r = await (${fn.toString()})(el, arg); await el.updateComplete; return r; })()`,
  ) as Promise<Awaited<T>>;
}

const settle = (): Promise<unknown> => page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 60)));

/** What the inner `<progress>` shows. */
const inner = () =>
  onEl((el) => {
    const progress = el.shadowRoot!.querySelector('progress')!;
    return {
      value: progress.getAttribute('value'),
      max: progress.getAttribute('max'),
      valuetext: progress.getAttribute('aria-valuetext'),
      label: progress.getAttribute('aria-label'),
      position: progress.position,
    };
  });

/** The accessibility tree node of the progress bar (chromium only). */
async function axNode(): Promise<{ role: string; name: string; props: Record<string, unknown> } | undefined> {
  const client = await context.newCDPSession(page);
  await client.send('Accessibility.enable');
  const { nodes } = (await client.send('Accessibility.getFullAXTree')) as {
    nodes: { role?: { value: string }; name?: { value: string }; value?: { value: unknown }; properties?: { name: string; value: { value: unknown } }[] }[];
  };
  const node = nodes.find((candidate) => candidate.role?.value === 'progressbar');
  if (!node) return undefined;
  const props = Object.fromEntries((node.properties ?? []).map((property) => [property.name, property.value.value]));
  if (node.value) props.valuenow = node.value.value;
  return { role: node.role!.value, name: node.name?.value ?? '', props };
}

/** Boxes of the track, the fill and the segment of the first bar. */
const boxes = () =>
  onEl((el) => {
    const rect = (selector: string) => {
      const r = el.shadowRoot!.querySelector(selector)!.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, height: r.height };
    };
    return { track: rect('.track'), fill: rect('.fill'), segment: rect('.segment') };
  });

/** Number of loop animations: the sweep on .base (the fill's own `--glass-progress` animation is not counted) and the opacity pulse on the segment. */
const animations = () =>
  onEl((el) => {
    const root = el.shadowRoot!;
    const sweeps = root
      .querySelector('.base')!
      .getAnimations()
      .filter((anim) => (anim.effect as KeyframeEffect).getKeyframes().some((frame) => '--glass-progress-sweep' in frame));
    return { sweep: sweeps.length, segment: root.querySelector('.segment')!.getAnimations().length };
  });

// Determinate

test('a value makes it a determinate progressbar with aria-valuenow and aria-valuemax', async () => {
  await mount('<glass-progress-bar label="Upload" value="3" max="8"></glass-progress-bar>');
  expect(await inner()).toMatchObject({ value: '3', max: '8', position: 3 / 8 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
  if (engineName === 'chromium') {
    const node = await axNode();
    expect(node?.role).toBe('progressbar');
    expect(node?.props.valuemin).toBe(0);
    expect(node?.props.valuemax).toBe(8);
    expect(node?.props.valuenow).toBe(3);
  }
});

test('value-text becomes aria-valuetext and goes away with the attribute', async () => {
  await mount('<glass-progress-bar label="Files" value="3" max="8" value-text="3 of 8 files"></glass-progress-bar>');
  expect((await inner()).valuetext).toBe('3 of 8 files');
  await onEl((el) => el.removeAttribute('value-text'));
  expect((await inner()).valuetext).toBeNull();
});

test('the fill is as wide as the fraction of the track', async () => {
  await mount('<glass-progress-bar label="Upload" motion="none" value="0.4" style="inline-size: 200px"></glass-progress-bar>');
  const { track, fill } = await boxes();
  expect(track.width).toBeCloseTo(200, 0);
  expect(fill.width).toBeCloseTo(80, 0);
  await onEl((el) => (el.value = 1));
  expect((await boxes()).fill.width).toBeCloseTo(200, 0);
  await onEl((el) => (el.value = 0));
  expect((await boxes()).fill.width).toBe(0);
});

test('a value change animates and jumps with motion="none"', async () => {
  await mount('<glass-progress-bar label="Upload" value="0" style="inline-size: 200px"></glass-progress-bar>');
  await onEl((el) => (el.value = 1));
  // Right after the change the fill is still on its way: an animation runs on .base and the fill is not yet full.
  expect(await onEl((el) => el.shadowRoot!.querySelector('.base')!.getAnimations().length)).toBeGreaterThan(0);
  expect((await boxes()).fill.width).toBeLessThan(199);
  await page.waitForFunction(
    () => document.querySelector('glass-progress-bar')!.shadowRoot!.querySelector('.fill')!.getBoundingClientRect().width > 199,
  );
  await mount('<glass-progress-bar label="Upload" motion="none" value="0" style="inline-size: 200px"></glass-progress-bar>');
  await onEl((el) => (el.value = 0.5));
  expect((await boxes()).fill.width).toBeCloseTo(100, 0);
});

test('the fill starts at the inline start: left in LTR, right in RTL', async () => {
  await mount('<glass-progress-bar label="Upload" motion="none" value="0.25" style="inline-size: 200px"></glass-progress-bar>');
  let { track, fill } = await boxes();
  expect(fill.left).toBeCloseTo(track.left, 0);
  await mount('<glass-progress-bar dir="rtl" label="Upload" motion="none" value="0.25" style="inline-size: 200px"></glass-progress-bar>');
  ({ track, fill } = await boxes());
  expect(fill.right).toBeCloseTo(track.right, 0);
  expect(fill.width).toBeCloseTo(50, 0);
});

// Indeterminate

test('no value is indeterminate: no value attribute, no aria-valuenow, a role of progressbar', async () => {
  await mount('<glass-progress-bar label="Loading"></glass-progress-bar>');
  expect(await inner()).toMatchObject({ value: null, position: -1 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(true);
  if (engineName === 'chromium') {
    const node = await axNode();
    expect(node?.role).toBe('progressbar');
    expect('valuenow' in (node?.props ?? {})).toBe(false);
  }
  const shown = await onEl((el) => ({
    fill: getComputedStyle(el.shadowRoot!.querySelector('.fill')!).display,
    segment: getComputedStyle(el.shadowRoot!.querySelector('.segment')!).display,
  }));
  expect(shown).toEqual({ fill: 'none', segment: 'block' });
});

test('the indeterminate loop slides the segment across the track, in the inline direction', async () => {
  await mount('<glass-progress-bar label="Loading" style="inline-size: 200px"></glass-progress-bar>');
  expect((await animations()).sweep).toBe(1);
  // Freeze the loop at two points of its cycle: a quarter and three quarters through.
  const at = (time: number) =>
    onEl((el, ms) => {
      const anim = el.shadowRoot!.querySelector('.base')!.getAnimations()[0]!;
      anim.pause();
      anim.currentTime = ms as number;
      const track = el.shadowRoot!.querySelector('.track')!.getBoundingClientRect();
      const segment = el.shadowRoot!.querySelector('.segment')!.getBoundingClientRect();
      return { track: track.left, left: segment.left, width: segment.width };
    }, time);
  const early = await at(250);
  const late = await at(750);
  expect(late.left).toBeGreaterThan(early.left);
  expect(early.width).toBeCloseTo(80, 0);
  // At the start it is fully before the track, at the end fully behind it.
  expect((await at(0)).left).toBeCloseTo(early.track - 80, 0);
});

test('in right-to-left text the segment slides the other way', async () => {
  await mount('<glass-progress-bar dir="rtl" label="Loading" style="inline-size: 200px"></glass-progress-bar>');
  const at = (time: number) =>
    onEl((el, ms) => {
      const anim = el.shadowRoot!.querySelector('.base')!.getAnimations()[0]!;
      anim.pause();
      anim.currentTime = ms as number;
      return el.shadowRoot!.querySelector('.segment')!.getBoundingClientRect().left;
    }, time);
  const early = await at(250);
  const late = await at(750);
  expect(late).toBeLessThan(early);
});

test('Reduce Motion: no slide, the segment spans the track and its opacity pulses', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-progress-bar label="Loading" style="inline-size: 200px"></glass-progress-bar>');
  expect(await animations()).toEqual({ sweep: 0, segment: 1 });
  const { track, segment } = await boxes();
  expect(segment.left).toBeCloseTo(track.left + 60, 0);
  expect(segment.width).toBeCloseTo(80, 0);
  expect(await onEl((el) => el.matches(':state(indeterminate-still)'))).toBe(true);
  // The opacity is a real pulse: it differs a half cycle apart.
  const opacityAt = (time: number) =>
    onEl((el, ms) => {
      const anim = el.shadowRoot!.querySelector('.segment')!.getAnimations()[0]!;
      anim.pause();
      anim.currentTime = ms as number;
      return parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.segment')!).opacity);
    }, time);
  const start = await opacityAt(0);
  const middle = await opacityAt(500);
  expect(start).toBeCloseTo(1, 1);
  expect(middle).toBeLessThan(0.6);
});

test('the motion attribute set to reduced does the same as the system setting', async () => {
  await mount('<glass-progress-bar label="Loading" motion="reduced" style="inline-size: 200px"></glass-progress-bar>');
  expect(await animations()).toEqual({ sweep: 0, segment: 1 });
});

test('motion="none": the segment stands still over the track, nothing runs', async () => {
  await mount('<glass-progress-bar label="Loading" motion="none" style="inline-size: 200px"></glass-progress-bar>');
  expect(await animations()).toEqual({ sweep: 0, segment: 0 });
  const { track, segment } = await boxes();
  expect(segment.width).toBeCloseTo(track.width * 0.4, 0);
  expect(await onEl((el) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.segment')!).opacity))).toBe(1);
  await settle();
  expect((await boxes()).segment.left).toBeCloseTo(track.left + track.width * 0.3, 0);
});

test('a still indeterminate bar differs from a full determinate bar (S41-x)', async () => {
  for (const attribute of ['motion="none"', 'motion-loop="none"']) {
    await mount(`<glass-progress-bar label="Loading" ${attribute} style="inline-size: 200px"></glass-progress-bar>`);
    const still = await boxes();
    await mount(`<glass-progress-bar label="Done" value="1" motion="none" style="inline-size: 200px"></glass-progress-bar>`);
    const full = await boxes();
    expect(full.fill.width).toBeCloseTo(200, 0);
    expect(still.segment.width).toBeCloseTo(80, 0);
    expect(still.segment.width).toBeLessThan(full.fill.width - 100);
    expect(still.segment.left - still.track.left).toBeCloseTo(60, 0);
  }
});

test('motion-loop="none" stands still while the rest keeps its motion', async () => {
  await mount('<glass-progress-bar label="Loading" motion-loop="none" style="inline-size: 200px"></glass-progress-bar>');
  expect(await animations()).toEqual({ sweep: 0, segment: 0 });
  expect(await onEl((el) => el.matches(':state(indeterminate-still)'))).toBe(true);
});

test('going determinate stops the loop, going indeterminate starts it again, and the motion mode switches it', async () => {
  await mount('<glass-progress-bar label="Loading" style="inline-size: 200px"></glass-progress-bar>');
  expect((await animations()).sweep).toBe(1);
  await onEl((el) => (el.value = 0.5));
  expect(await animations()).toEqual({ sweep: 0, segment: 0 });
  await onEl((el) => (el.value = null));
  expect((await animations()).sweep).toBe(1);
  await onEl((el) => el.setAttribute('motion', 'reduced'));
  await settle();
  expect(await animations()).toEqual({ sweep: 0, segment: 1 });
  await onEl((el) => el.setAttribute('motion', 'none'));
  await settle();
  expect(await animations()).toEqual({ sweep: 0, segment: 0 });
  await onEl((el) => el.removeAttribute('motion'));
  await settle();
  expect((await animations()).sweep).toBe(1);
});

test('removed mid-loop: nothing keeps running, and it starts again when it is put back', async () => {
  await mount('<glass-progress-bar label="Loading" style="inline-size: 200px"></glass-progress-bar>');
  const left = await page.evaluate(async () => {
    const el = document.querySelector('glass-progress-bar') as Bar;
    const base = el.shadowRoot!.querySelector('.base')!;
    const segment = el.shadowRoot!.querySelector('.segment')!;
    el.remove();
    await new Promise((resolve) => setTimeout(resolve, 60));
    const afterRemoval = base.getAnimations().length + segment.getAnimations().length;
    document.body.append(el);
    await el.updateComplete;
    return { afterRemoval, afterReconnect: base.getAnimations().length };
  });
  expect(left).toEqual({ afterRemoval: 0, afterReconnect: 1 });
});

test('removed mid value change: no error', async () => {
  await mount('<glass-progress-bar label="Upload" value="0"></glass-progress-bar>');
  await onEl((el) => {
    el.value = 1;
    el.remove();
  });
  await settle();
});

// Name

test('the label attribute names the inner progress; the host aria-label, aria-labelledby and <label for> win', async () => {
  await mount('<glass-progress-bar label="Upload" value="0.5"></glass-progress-bar>');
  expect((await inner()).label).toBe('Upload');
  expect(warnings).toEqual([]);
  await mount('<glass-progress-bar label="Own" aria-label="From host" value="0.5"></glass-progress-bar>');
  expect((await inner()).label).toBe('From host');
  await mount('<span id="t">Storage used</span><glass-progress-bar label="Own" aria-labelledby="t" value="0.5"></glass-progress-bar>');
  expect((await inner()).label).toBeNull();
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Storage used');
  await page.evaluate(() => {
    document.body.innerHTML = '<label for="p">Disk</label><glass-progress-bar id="p" label="Own" value="0.5"></glass-progress-bar>';
  });
  await page.evaluate(() => (document.querySelector('glass-progress-bar') as Bar).updateComplete);
  await settle();
  expect((await inner()).label).toBeNull();
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Disk');
});

test('no name at all warns in development and the bar is still exposed', async () => {
  await mount('<glass-progress-bar value="0.5"></glass-progress-bar>');
  expect(warnings.filter((text) => text.includes('no accessible name')).length).toBe(1);
  if (engineName === 'chromium') expect((await axNode())?.role).toBe('progressbar');
});

// Thickness

test('thickness: iOS 4 px at every size, macOS small 6, medium 10, large 10', async () => {
  const heights: Record<string, number> = {};
  for (const platform of ['ios', 'macos']) {
    for (const size of ['small', 'medium', 'large']) {
      await mount(`<glass-progress-bar label="Upload" value="0.5" platform="${platform}" control-size="${size}" style="inline-size: 200px"></glass-progress-bar>`);
      heights[`${platform}-${size}`] = (await boxes()).track.height;
    }
  }
  expect(heights).toEqual({
    'ios-small': 4,
    'ios-medium': 4,
    'ios-large': 4,
    'macos-small': 6,
    'macos-medium': 10,
    'macos-large': 10,
  });
});

test('the bar fills the inline size of its container', async () => {
  await mount('<div style="inline-size: 300px"><glass-progress-bar label="Upload" value="0.5"></glass-progress-bar></div>');
  expect((await boxes()).track.width).toBeCloseTo(300, 0);
});

// Colours

test('the fill is the accent colour, the track the progress track colour', async () => {
  await mount('<glass-progress-bar label="Upload" accent="#ff0000" value="0.5" motion="none"></glass-progress-bar>');
  const colours = await onEl((el) => ({
    fill: getComputedStyle(el.shadowRoot!.querySelector('.fill')!).backgroundColor,
    track: getComputedStyle(el.shadowRoot!.querySelector('.track')!).backgroundColor,
  }));
  expect(colours.fill).toBe('rgb(255, 0, 0)');
  expect(colours.track).not.toBe(colours.fill);
  expect(colours.track).toMatch(/^rgba\(/);
});

test('Increase Contrast gives the track a stronger edge', async () => {
  await mount('<glass-progress-bar label="Upload" value="0.5"></glass-progress-bar>');
  const edge = () => onEl((el) => getComputedStyle(el.shadowRoot!.querySelector('.track')!).boxShadow);
  expect(await edge()).toBe('none');
  await page.evaluate(() => window.glassProgressBar.configure({ contrast: 'more' }));
  await settle();
  expect(await onEl((el) => el.matches(':state(more-contrast)'))).toBe(true);
  expect(await edge()).not.toBe('none');
});

test('forced colours: a CanvasText border on the track, a Highlight fill, and the states differ', async () => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await mount(
    '<glass-progress-bar label="A" value="0.4" motion="none" style="inline-size: 200px"></glass-progress-bar><glass-progress-bar label="B" motion="reduced" style="inline-size: 200px"></glass-progress-bar>',
  );
  const read = (index: number) =>
    page.evaluate((i) => {
      const root = document.querySelectorAll('glass-progress-bar')[i]!.shadowRoot!;
      const track = getComputedStyle(root.querySelector('.track')!);
      const fill = root.querySelector('.fill')!.getBoundingClientRect();
      const segment = root.querySelector('.segment')!.getBoundingClientRect();
      const trackBox = root.querySelector('.track')!.getBoundingClientRect();
      return {
        border: track.borderTopStyle,
        borderColor: track.borderTopColor,
        fillColor: getComputedStyle(root.querySelector('.fill')!).backgroundColor,
        segmentColor: getComputedStyle(root.querySelector('.segment')!).backgroundColor,
        fillWidth: fill.width,
        segmentWidth: segment.width,
        segmentOffset: segment.left - trackBox.left,
      };
    }, index);
  const determinate = await read(0);
  const indeterminate = await read(1);
  expect(determinate.border).toBe('solid');
  expect(determinate.borderColor).not.toBe(determinate.fillColor);
  expect(determinate.fillColor).toBe(indeterminate.segmentColor);
  // A still indeterminate bar is a centred part of the track: it does not look like a full bar or a determinate fill.
  expect(indeterminate.segmentWidth).toBeLessThan(determinate.fillWidth + 1);
  expect(indeterminate.segmentWidth).toBeCloseTo(80, -1);
  expect(indeterminate.segmentOffset).toBeGreaterThan(40);
});

// Attributes

test('every attribute removed or set to null never throws', async () => {
  await mount(
    '<glass-progress-bar label="Upload" value="3" max="8" value-text="3 of 8" platform="ios" control-size="small" accent="green" motion="reduced" motion-state="smooth" motion-loop="none"></glass-progress-bar>',
  );
  for (const name of ['label', 'value', 'max', 'value-text', 'platform', 'control-size', 'accent', 'motion', 'motion-state', 'motion-loop']) {
    await onEl((el, attribute) => el.removeAttribute(attribute as string), name);
  }
  expect(await inner()).toMatchObject({ value: null, max: '1', valuetext: null });
  await onEl((el) => {
    const loose = el as unknown as Record<string, unknown>;
    for (const property of ['value', 'max', 'label', 'valueText']) loose[property] = null;
    for (const property of ['value', 'max', 'label', 'valueText']) loose[property] = undefined;
  });
  await onEl((el) => el.setAttribute('value', '0.5'));
  expect(await inner()).toMatchObject({ value: '0.5', max: '1' });
  await settle();
});

test('pre-upgrade properties win over the markup', async () => {
  await page.evaluate(async () => {
    document.body.innerHTML = '<glass-progress-bar label="Upload" value="0.1"></glass-progress-bar>';
    (document.querySelector('glass-progress-bar') as Bar).value = 0.6;
    window.glassProgressBar.defineAll();
    await customElements.whenDefined('glass-progress-bar');
    await (document.querySelector('glass-progress-bar') as Bar).updateComplete;
  });
  expect((await inner()).value).toBe('0.6');
});

// Accessibility

test('axe finds no violation in a determinate and an indeterminate bar', async () => {
  await mount(
    '<main><h1>Test page</h1><glass-progress-bar label="Upload" value="0.5"></glass-progress-bar><glass-progress-bar label="Loading"></glass-progress-bar></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'progress bar test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
