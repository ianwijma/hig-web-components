// glass-progress-circle (S41, C6-02): native progress semantics, naming, ring geometry, inner spinner for the indeterminate
// state, sizes per platform and control size, motion, forced colours, attribute removal.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassProgressCircle } from './progress-circle-fixture';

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
      lib: { entry: fileURLToPath(new URL('./progress-circle-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Circle = GlassProgressCircle;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassProgressCircle.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Circle>('glass-progress-circle')].map((el) => el.updateComplete));
    // The inner spinner renders on its own.
    await Promise.all(
      [...document.querySelectorAll('glass-progress-circle')].flatMap((el) =>
        [...el.shadowRoot!.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-spinner')].map((spinner) => spinner.updateComplete),
      ),
    );
  }, markup);
}

/** Runs a function on the first circle in the page, then waits for its update. `arg` is a JSON value. */
function onEl<T, A = undefined>(fn: (el: Circle, arg: A) => T, arg?: A): Promise<Awaited<T>> {
  return page.evaluate(
    `(async () => { const el = document.querySelector('glass-progress-circle'); const arg = ${JSON.stringify(arg ?? null)}; const r = await (${fn.toString()})(el, arg); await el.updateComplete; return r; })()`,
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

/** The accessibility tree node of the progress (chromium only). */
async function axNode(): Promise<{ role: string; name: string; props: Record<string, unknown> } | undefined> {
  const client = await context.newCDPSession(page);
  await client.send('Accessibility.enable');
  const { nodes } = (await client.send('Accessibility.getFullAXTree')) as {
    nodes: { role?: { value: string }; name?: { value: string }; value?: { value: unknown }; properties?: { name: string; value: { value: unknown } }[] }[];
  };
  const nodeList = nodes.filter((candidate) => candidate.role?.value === 'progressbar');
  const node = nodeList[0];
  if (!node) return undefined;
  const props = Object.fromEntries((node.properties ?? []).map((property) => [property.name, property.value.value]));
  if (node.value) props.valuenow = node.value.value;
  return { role: node.role!.value, name: node.name?.value ?? '', props };
}

/** The ring: the arc's dash (percent of the path) and whether it is shown, the stroke widths, the radius. */
const ring = () =>
  onEl((el) => {
    const root = el.shadowRoot!;
    const arc = getComputedStyle(root.querySelector('.arc')!);
    const track = getComputedStyle(root.querySelector('.track')!);
    return {
      // The computed value can keep its calc(): "calc(25px), 100px" in Chromium, "25px, 100px" elsewhere.
      dash: parseFloat(/-?\d+(\.\d+)?/.exec(arc.strokeDasharray)![0]),
      arcOpacity: parseFloat(arc.opacity),
      arcStroke: arc.stroke,
      trackStroke: track.stroke,
      width: parseFloat(arc.strokeWidth),
      cap: arc.strokeLinecap,
      radius: parseFloat(arc.r),
      ringDisplay: getComputedStyle(root.querySelector('.ring')!).display,
      transform: arc.transform,
    };
  });

// Determinate

test('a value makes it a determinate progressbar with aria-valuenow and aria-valuemax', async () => {
  await mount('<glass-progress-circle label="Download" value="3" max="8"></glass-progress-circle>');
  expect(await inner()).toMatchObject({ value: '3', max: '8', position: 3 / 8 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
  if (engineName === 'chromium') {
    const node = await axNode();
    expect(node?.role).toBe('progressbar');
    expect(node?.props.valuemax).toBe(8);
    expect(node?.props.valuenow).toBe(3);
  }
});

test('the ring has an accent arc with round ends, as long as the fraction, on a gray track', async () => {
  await mount('<glass-progress-circle label="Download" accent="#ff0000" motion="none" value="0.25"></glass-progress-circle>');
  const state = await ring();
  expect(state.dash).toBeCloseTo(25, 3);
  expect(state.cap).toBe('round');
  expect(state.arcStroke).toBe('rgb(255, 0, 0)');
  expect(state.trackStroke).not.toBe(state.arcStroke);
  expect(state.ringDisplay).not.toBe('none');
  await onEl((el) => (el.value = 1));
  expect((await ring()).dash).toBeCloseTo(100, 3);
  await onEl((el) => (el.value = 0));
  // Nothing is drawn at 0 (a round cap would make a dot).
  expect((await ring()).arcOpacity).toBe(0);
});

test('value of Infinity is full and -Infinity is empty, not indeterminate (same base as the bar)', async () => {
  await mount('<glass-progress-circle label="Upload" value="0.5" max="4"></glass-progress-circle>');
  await onEl((el) => el.setAttribute('value', '1e400'));
  expect(await inner()).toMatchObject({ value: '4', max: '4' });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
  await onEl((el) => el.setAttribute('value', '-1e400'));
  expect((await inner()).value).toBe('0');
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(false);
});

test('the arc starts at 12 o clock and runs clockwise: the first point is straight above the middle', async () => {
  await mount('<glass-progress-circle label="Download" motion="none" value="0.25" control-size="large" platform="macos"></glass-progress-circle>');
  const points = await onEl((el) => {
    const arc = el.shadowRoot!.querySelector<SVGCircleElement>('.arc')!;
    const box = el.getBoundingClientRect();
    // The start of the path in screen space: the circle path starts at 3 o'clock, then the style rotates it back a quarter.
    const start = arc.getPointAtLength(0);
    const quarter = arc.getPointAtLength(25 * (arc.getTotalLength() / 100));
    const matrix = arc.getScreenCTM()!;
    const screen = (point: DOMPoint) => ({ x: point.matrixTransform(matrix).x - box.left, y: point.matrixTransform(matrix).y - box.top });
    return { start: screen(start), quarter: screen(quarter), middle: box.width / 2 };
  });
  expect(points.start.x).toBeCloseTo(points.middle, 0);
  expect(points.start.y).toBeLessThan(points.middle);
  // A quarter of the way clockwise ends at 3 o'clock.
  expect(points.quarter.x).toBeGreaterThan(points.middle);
  expect(points.quarter.y).toBeCloseTo(points.middle, 0);
});

test('right-to-left does not mirror the ring (S41-j)', async () => {
  await mount('<glass-progress-circle dir="rtl" label="Download" motion="none" value="0.25" control-size="large" platform="macos"></glass-progress-circle>');
  const quarter = await onEl((el) => {
    const arc = el.shadowRoot!.querySelector<SVGCircleElement>('.arc')!;
    const box = el.getBoundingClientRect();
    const point = arc.getPointAtLength(25 * (arc.getTotalLength() / 100)).matrixTransform(arc.getScreenCTM()!);
    return { x: point.x - box.left, middle: box.width / 2 };
  });
  expect(quarter.x).toBeGreaterThan(quarter.middle);
});

test('a value change animates and jumps with motion="none"', async () => {
  await mount('<glass-progress-circle label="Download" value="0"></glass-progress-circle>');
  await onEl((el) => (el.value = 1));
  await page.waitForFunction(
    () =>
      parseFloat(
        /-?\d+(\.\d+)?/.exec(getComputedStyle(document.querySelector('glass-progress-circle')!.shadowRoot!.querySelector('.arc')!).strokeDasharray)![0],
      ) > 99.9,
  );
  await mount('<glass-progress-circle label="Download" motion="none" value="0"></glass-progress-circle>');
  await onEl((el) => (el.value = 0.5));
  expect((await ring()).dash).toBeCloseTo(50, 3);
});

test('Reduce Motion makes a value change jump', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-progress-circle label="Download" value="0"></glass-progress-circle>');
  await onEl((el) => (el.value = 0.5));
  expect((await ring()).dash).toBeCloseTo(50, 3);
});

// Indeterminate

test('no value is indeterminate: no aria-valuenow, an inner aria-hidden glass-spinner, no ring', async () => {
  await mount('<glass-progress-circle label="Loading"></glass-progress-circle>');
  expect(await inner()).toMatchObject({ value: null, position: -1 });
  expect(await onEl((el) => el.matches(':state(indeterminate)'))).toBe(true);
  const spinner = await onEl((el) => {
    const element = el.shadowRoot!.querySelector<HTMLElement>('glass-spinner');
    return element
      ? {
          ariaHidden: element.getAttribute('aria-hidden'),
          defined: customElements.get('glass-spinner') !== undefined,
          upgraded: element.shadowRoot !== null,
          display: getComputedStyle(element).display,
          ticks: element.shadowRoot?.querySelectorAll('.tick').length ?? 0,
          part: element.getAttribute('part'),
        }
      : null;
  });
  expect(spinner).toEqual({ ariaHidden: 'true', defined: true, upgraded: true, display: 'block', ticks: 8, part: 'spinner' });
  expect((await ring()).ringDisplay).toBe('none');
  // Only the circle is a progress bar: the spinner adds none.
  expect(await page.evaluate(() => document.querySelectorAll('glass-progress-circle')[0]!.shadowRoot!.querySelectorAll('[role="progressbar"]').length)).toBe(0);
  if (engineName === 'chromium') {
    const node = await axNode();
    expect(node?.role).toBe('progressbar');
    expect(node?.name).toBe('Loading');
    expect('valuenow' in (node?.props ?? {})).toBe(false);
  }
  expect(warnings).toEqual([]);
});

test('defining the circle defines the spinner (G25-g)', async () => {
  await page.evaluate(() => window.glassProgressCircle.defineAll());
  expect(await page.evaluate(() => customElements.get('glass-spinner') !== undefined)).toBe(true);
});

test('the inner spinner spins (the loop runs) and follows the motion mode of the circle', async () => {
  const animationCount = () =>
    onEl((el) => [...el.shadowRoot!.querySelector('glass-spinner')!.shadowRoot!.querySelectorAll('.tick')].reduce((count, tick) => count + tick.getAnimations().length, 0));
  await mount('<glass-progress-circle label="Loading"></glass-progress-circle>');
  expect(await animationCount()).toBe(8);
  // Standing still: nothing runs (the spinner shows its static ramp).
  await mount('<glass-progress-circle label="Loading" motion="none"></glass-progress-circle>');
  expect(await animationCount()).toBe(0);
  // Reduce Motion: opacity only, so the spinner keeps spinning (G24b-p).
  await mount('<glass-progress-circle label="Loading" motion="reduced"></glass-progress-circle>');
  expect(await animationCount()).toBe(8);
});

test('going determinate removes the spinner and shows the ring; going indeterminate puts the spinner back', async () => {
  await mount('<glass-progress-circle label="Loading"></glass-progress-circle>');
  await onEl((el) => (el.value = 0.5));
  expect(await onEl((el) => el.shadowRoot!.querySelector('glass-spinner'))).toBeNull();
  expect((await ring()).ringDisplay).not.toBe('none');
  await onEl((el) => (el.value = null));
  expect(await onEl((el) => el.shadowRoot!.querySelector('glass-spinner') !== null)).toBe(true);
});

test('removed while indeterminate: no error, and no animation is left on the spinner', async () => {
  await mount('<glass-progress-circle label="Loading"></glass-progress-circle>');
  const left = await page.evaluate(async () => {
    const el = document.querySelector('glass-progress-circle') as Circle;
    const ticks = [...el.shadowRoot!.querySelector('glass-spinner')!.shadowRoot!.querySelectorAll('.tick')];
    el.remove();
    await new Promise((resolve) => setTimeout(resolve, 60));
    return ticks.reduce((count, tick) => count + tick.getAnimations().length, 0);
  });
  expect(left).toBe(0);
});

test('removed mid value change: no error', async () => {
  await mount('<glass-progress-circle label="Download" value="0"></glass-progress-circle>');
  await onEl((el) => {
    el.value = 1;
    el.remove();
  });
  await settle();
});

// Size

test('size per platform and control size: iOS 14 / 20 / 35, macOS 16 / 24 / 32, stroke 2 to 4 px', async () => {
  const sizes: Record<string, number[]> = {};
  const strokes: Record<string, number> = {};
  for (const platform of ['ios', 'macos']) {
    for (const size of ['small', 'medium', 'large']) {
      await mount(`<glass-progress-circle label="Download" value="0.5" motion="none" platform="${platform}" control-size="${size}"></glass-progress-circle>`);
      const box = await onEl((el) => {
        const rect = el.getBoundingClientRect();
        return [rect.width, rect.height];
      });
      sizes[`${platform}-${size}`] = box;
      strokes[`${platform}-${size}`] = (await ring()).width;
    }
  }
  expect(sizes).toEqual({
    'ios-small': [14, 14],
    'ios-medium': [20, 20],
    'ios-large': [35, 35],
    'macos-small': [16, 16],
    'macos-medium': [24, 24],
    'macos-large': [32, 32],
  });
  expect(strokes).toEqual({ 'ios-small': 2, 'ios-medium': 2.5, 'ios-large': 4, 'macos-small': 2, 'macos-medium': 3, 'macos-large': 4 });
});

test('the ring fits the box: the radius is half the box minus half the stroke', async () => {
  await mount('<glass-progress-circle label="Download" value="0.5" motion="none" platform="macos" control-size="large"></glass-progress-circle>');
  expect((await ring()).radius).toBeCloseTo((32 - 4) / 2, 2);
});

test('the indeterminate spinner has the same size as the ring', async () => {
  for (const [platform, size, expected] of [['ios', 'small', 14], ['ios', 'large', 35], ['macos', 'medium', 24]] as const) {
    await mount(`<glass-progress-circle label="Loading" platform="${platform}" control-size="${size}"></glass-progress-circle>`);
    const box = await onEl((el) => el.shadowRoot!.querySelector('glass-spinner')!.getBoundingClientRect().width);
    expect(box).toBe(expected);
  }
});

// Name

test('the label attribute names the inner progress; the host aria-label, aria-labelledby and <label for> win', async () => {
  await mount('<glass-progress-circle label="Download" value="0.5"></glass-progress-circle>');
  expect((await inner()).label).toBe('Download');
  expect(warnings).toEqual([]);
  await mount('<glass-progress-circle label="Own" aria-label="From host" value="0.5"></glass-progress-circle>');
  expect((await inner()).label).toBe('From host');
  await mount('<span id="t">Storage used</span><glass-progress-circle label="Own" aria-labelledby="t" value="0.5"></glass-progress-circle>');
  expect((await inner()).label).toBeNull();
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Storage used');
  await page.evaluate(() => {
    document.body.innerHTML = '<label for="p">Disk</label><glass-progress-circle id="p" label="Own" value="0.5"></glass-progress-circle>';
  });
  await page.evaluate(() => (document.querySelector('glass-progress-circle') as Circle).updateComplete);
  await settle();
  expect((await inner()).label).toBeNull();
  if (engineName === 'chromium') expect((await axNode())?.name).toBe('Disk');
});

test('no name at all warns in development and the circle is still exposed', async () => {
  await mount('<glass-progress-circle value="0.5"></glass-progress-circle>');
  expect(warnings.filter((text) => text.includes('no accessible name')).length).toBe(1);
  if (engineName === 'chromium') expect((await axNode())?.role).toBe('progressbar');
});

test('value-text becomes aria-valuetext and goes away with the attribute', async () => {
  await mount('<glass-progress-circle label="Files" value="3" max="8" value-text="3 of 8 files"></glass-progress-circle>');
  expect((await inner()).valuetext).toBe('3 of 8 files');
  await onEl((el) => el.removeAttribute('value-text'));
  expect((await inner()).valuetext).toBeNull();
});

// Colours

test('Increase Contrast gives the track a stronger colour', async () => {
  await mount('<glass-progress-circle label="Download" value="0.5" motion="none"></glass-progress-circle>');
  const before = (await ring()).trackStroke;
  await page.evaluate(() => window.glassProgressCircle.configure({ contrast: 'more' }));
  await settle();
  expect(await onEl((el) => el.matches(':state(more-contrast)'))).toBe(true);
  expect((await ring()).trackStroke).not.toBe(before);
});

test('forced colours: track GrayText, arc Highlight, and the indeterminate spinner looks different', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(
    '<glass-progress-circle label="A" value="0.5" motion="none"></glass-progress-circle><glass-progress-circle label="B" motion="none"></glass-progress-circle>',
  );
  const read = await page.evaluate(() => {
    const [determinate, indeterminate] = [...document.querySelectorAll('glass-progress-circle')];
    const probe = (system: string) => {
      const element = document.createElement('span');
      element.style.color = system;
      document.body.append(element);
      const value = getComputedStyle(element).color;
      element.remove();
      return value;
    };
    const arc = getComputedStyle(determinate!.shadowRoot!.querySelector('.arc')!);
    const track = getComputedStyle(determinate!.shadowRoot!.querySelector('.track')!);
    const spinner = indeterminate!.shadowRoot!.querySelector('glass-spinner')!;
    return {
      arc: arc.stroke,
      track: track.stroke,
      highlight: probe('Highlight'),
      grayText: probe('GrayText'),
      spinnerColor: getComputedStyle(spinner).color,
      canvasText: probe('CanvasText'),
      ringShown: getComputedStyle(determinate!.shadowRoot!.querySelector('.ring')!).display !== 'none',
      indeterminateRing: getComputedStyle(indeterminate!.shadowRoot!.querySelector('.ring')!).display,
    };
  });
  expect(read.arc).toBe(read.highlight);
  expect(read.track).toBe(read.grayText);
  expect(read.arc).not.toBe(read.track);
  expect(read.spinnerColor).toBe(read.canvasText);
  expect(read.ringShown).toBe(true);
  expect(read.indeterminateRing).toBe('none');
});

// Attributes

test('every attribute removed or set to null never throws', async () => {
  await mount(
    '<glass-progress-circle label="Download" value="3" max="8" value-text="3 of 8" platform="ios" control-size="small" accent="green" motion="reduced" motion-state="smooth" motion-loop="none"></glass-progress-circle>',
  );
  for (const name of ['label', 'value', 'max', 'value-text', 'platform', 'control-size', 'accent', 'motion', 'motion-state', 'motion-loop']) {
    await onEl((el, attribute) => el.removeAttribute(attribute as string), name);
  }
  expect(await inner()).toMatchObject({ value: null, max: '1', valuetext: null });
  expect(await onEl((el) => el.shadowRoot!.querySelector('glass-spinner') !== null)).toBe(true);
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
    document.body.innerHTML = '<glass-progress-circle label="Download" value="0.1"></glass-progress-circle>';
    (document.querySelector('glass-progress-circle') as Circle).value = 0.6;
    window.glassProgressCircle.defineAll();
    await customElements.whenDefined('glass-progress-circle');
    await (document.querySelector('glass-progress-circle') as Circle).updateComplete;
  });
  expect((await inner()).value).toBe('0.6');
});

// Accessibility

test('axe finds no violation in a determinate and an indeterminate circle', async () => {
  await mount(
    '<main><h1>Test page</h1><glass-progress-circle label="Download" value="0.5"></glass-progress-circle><glass-progress-circle label="Loading"></glass-progress-circle></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'progress circle test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
