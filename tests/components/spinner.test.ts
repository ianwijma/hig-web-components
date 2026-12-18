// glass-spinner (G24b WP-E): opacity-only loop, static ramp, semantics, sizes, colours.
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
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./spinner-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSpinner.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-spinner')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Opacity of the eight ticks of the first spinner, in clockwise order from the top. */
function opacities(): Promise<number[]> {
  return page.evaluate(() =>
    [...document.querySelector('glass-spinner')!.shadowRoot!.querySelectorAll('.tick')].map((tick) =>
      parseFloat(getComputedStyle(tick).opacity),
    ),
  );
}

/** Number of animations running on the ticks of the first spinner. */
function animationCount(): Promise<number> {
  return page.evaluate(() =>
    [...document.querySelector('glass-spinner')!.shadowRoot!.querySelectorAll('.tick')].reduce(
      (count, tick) => count + tick.getAnimations().length,
      0,
    ),
  );
}

/** Pauses the loop of every tick at `time` ms into the animation, so the result does not depend on timing. */
function seek(time: number): Promise<void> {
  return page.evaluate((t) => {
    for (const tick of document.querySelector('glass-spinner')!.shadowRoot!.querySelectorAll('.tick')) {
      for (const animation of tick.getAnimations()) {
        animation.pause();
        animation.currentTime = t;
      }
    }
  }, time);
}

/** Lets a few animation frames run, for a "nothing happens" check. No timers. */
const frames = (count = 3) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );

/** The ramp of the static spinner: the head, then the trail counter-clockwise. */
const STATIC_RAMP = [1, 0.15, 0.27, 0.39, 0.51, 0.63, 0.75, 0.87];

function argmax(values: number[]): number {
  return values.indexOf(Math.max(...values));
}

test('the opacity of a tick changes with time: it loops', async () => {
  await mount('<glass-spinner label="Loading"></glass-spinner>');
  expect(await animationCount()).toBe(8);
  await seek(0);
  const first = (await opacities())[0]!;
  await seek(500);
  const second = (await opacities())[0]!;
  expect(Math.abs(first - second)).toBeGreaterThan(0.3);
});

test('the bright tick walks clockwise: 0, 1, 2 ... one step per eighth of the period', async () => {
  await mount('<glass-spinner label="Loading"></glass-spinner>');
  const heads: number[] = [];
  for (let step = 0; step < 8; step++) {
    await seek(step * 125);
    heads.push(argmax(await opacities()));
  }
  expect(heads).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
});

test('the ticks are out of step: eight different opacities at one moment, a trail behind the head', async () => {
  await mount('<glass-spinner label="Loading"></glass-spinner>');
  await seek(60);
  const values = await opacities();
  expect(new Set(values.map((value) => value.toFixed(3))).size).toBe(8);
  // Counter-clockwise from the head the opacity falls: tick 0 (head), 7, 6 ... 1.
  const trail = [0, 7, 6, 5, 4, 3, 2, 1].map((index) => values[index]!);
  expect([...trail].sort((a, b) => b - a)).toEqual(trail);
});

test('clockwise also in right-to-left text: the layout is the same and the head walks the same way', async () => {
  const centres = async () =>
    page.evaluate(() => {
      const host = document.querySelector('glass-spinner')!;
      const box = host.getBoundingClientRect();
      return [...host.shadowRoot!.querySelectorAll('.tick')].map((tick) => {
        const rect = tick.getBoundingClientRect();
        return [rect.left + rect.width / 2 - (box.left + box.width / 2), rect.top + rect.height / 2 - (box.top + box.height / 2)].map(
          // `+ 0` turns -0 into 0.
          (value) => Math.round(value) + 0,
        );
      });
    });
  await mount('<glass-spinner label="Loading" platform="ios" control-size="large"></glass-spinner>');
  const ltr = await centres();
  // Tick 2 is a quarter turn clockwise from the top: right of the centre.
  expect(ltr[2]![0]).toBeGreaterThan(5);
  await mount('<glass-spinner label="Loading" platform="ios" control-size="large" dir="rtl"></glass-spinner>');
  const rtl = await centres();
  // Same positions, give or take a pixel of rounding (WebKit rounds the rotated boxes differently).
  rtl.forEach((point, index) => point.forEach((value, axis) => expect(Math.abs(value - ltr[index]![axis]!)).toBeLessThanOrEqual(1)));
  const heads: number[] = [];
  for (const time of [0, 125, 250]) {
    await seek(time);
    heads.push(argmax(await opacities()));
  }
  expect(heads).toEqual([0, 1, 2]);
});

for (const [name, markup, setup] of [
  ['full', '<glass-spinner label="Loading"></glass-spinner>', undefined],
  ['reduced', '<glass-spinner label="Loading" motion="reduced"></glass-spinner>', undefined],
  ['reduced by the system', '<glass-spinner label="Loading"></glass-spinner>', { reducedMotion: 'reduce' as const }],
  ['none', '<glass-spinner label="Loading" motion="none"></glass-spinner>', undefined],
] as const) {
  test(`no transform is ever animated or changes (motion ${name})`, async () => {
    if (setup) await page.emulateMedia(setup);
    await mount(markup);
    const before = await page.evaluate(() => {
      const host = document.querySelector('glass-spinner')!;
      const ticks = [...host.shadowRoot!.querySelectorAll('.tick')];
      return ticks.map((tick) => getComputedStyle(tick).transform);
    });
    await frames();
    const result = await page.evaluate(() => {
      const host = document.querySelector('glass-spinner')!;
      const nodes = [host, ...host.shadowRoot!.querySelectorAll('*')];
      const properties = new Set<string>();
      for (const node of nodes) {
        for (const animation of node.getAnimations()) {
          for (const frame of (animation.effect as KeyframeEffect).getKeyframes()) {
            for (const key of Object.keys(frame)) properties.add(key);
          }
        }
      }
      const after = [...host.shadowRoot!.querySelectorAll('.tick')].map((tick) => getComputedStyle(tick).transform);
      return { properties: [...properties], after };
    });
    for (const property of result.properties) expect(['opacity', 'offset', 'computedOffset', 'easing', 'composite']).toContain(property);
    expect(result.after).toEqual(before);
    // Ticks 0 and 2 really are turned (a quarter turn apart), so a constant "none" would not pass.
    expect(before[0]).not.toBe(before[2]);
  });
}

test('motion="none" is the static ramp: no animation, the head at the top, nothing changes', async () => {
  await mount('<glass-spinner label="Loading" motion="none"></glass-spinner>');
  expect(await animationCount()).toBe(0);
  const first = await opacities();
  expect(first).toEqual(STATIC_RAMP);
  await frames();
  expect(await opacities()).toEqual(first);
});

test('motion-loop="none" is the static ramp too', async () => {
  await mount('<glass-spinner label="Loading" motion-loop="none"></glass-spinner>');
  expect(await animationCount()).toBe(0);
  expect(await opacities()).toEqual(STATIC_RAMP);
});

test('Reduce Motion (the system setting or motion="reduced") does not change the loop: opacity still runs', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-spinner label="Loading"></glass-spinner><glass-spinner label="Other" motion="reduced"></glass-spinner>');
  expect(await animationCount()).toBe(8);
  await seek(0);
  const first = (await opacities())[0]!;
  await seek(500);
  expect(Math.abs((await opacities())[0]! - first)).toBeGreaterThan(0.3);
  expect(
    await page.evaluate(
      () => [...document.querySelectorAll('glass-spinner')[1]!.shadowRoot!.querySelectorAll('.tick')].reduce((n, tick) => n + tick.getAnimations().length, 0),
    ),
  ).toBe(8);
});

test('changing motion to none stops the loop and back to auto starts it again', async () => {
  await mount('<glass-spinner label="Loading"></glass-spinner>');
  expect(await animationCount()).toBe(8);
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { updateComplete: Promise<unknown> };
    spinner.setAttribute('motion', 'none');
    await spinner.updateComplete;
  });
  expect(await animationCount()).toBe(0);
  expect(await opacities()).toEqual(STATIC_RAMP);
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { updateComplete: Promise<unknown> };
    spinner.removeAttribute('motion');
    await spinner.updateComplete;
  });
  expect(await animationCount()).toBe(8);
});

test('the loop stops when the spinner leaves the page and starts again when it comes back', async () => {
  await mount('<div id="slot"><glass-spinner label="Loading"></glass-spinner></div>');
  const moved = await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { updateComplete: Promise<unknown> };
    spinner.remove();
    const detached = [...spinner.shadowRoot!.querySelectorAll('.tick')].reduce((n, tick) => n + tick.getAnimations().length, 0);
    document.body.append(spinner);
    await spinner.updateComplete;
    const count = () => [...spinner.shadowRoot!.querySelectorAll('.tick')].reduce((n, tick) => n + tick.getAnimations().length, 0);
    // The loop starts after the next frame: wait for the condition, not for a time.
    while (count() !== 8) await new Promise((resolve) => requestAnimationFrame(resolve));
    return { detached, back: count() };
  });
  expect(moved).toEqual({ detached: 0, back: 8 });
});

/** What the spinner tells assistive technology: its internals (all engines). */
function semantics() {
  return page.evaluate(() => {
    const { internals } = document.querySelector('glass-spinner') as unknown as {
      internals: { role: string | null; ariaLabel: string | null; ariaHidden: string | null; ariaValueNow: string | null };
    };
    return { role: internals.role, name: internals.ariaLabel, hidden: internals.ariaHidden, value: internals.ariaValueNow };
  });
}

/** Names of the progress bars in the browser's own accessibility tree. Chromium only (CDP). */
async function progressbarNames(): Promise<string[] | undefined> {
  if (engineName !== 'chromium') return undefined;
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
    nodes: { ignored?: boolean; role?: { value: string }; name?: { value: string }; properties?: { name: string }[] }[];
  };
  const bars = nodes.filter((n) => !n.ignored && n.role?.value === 'progressbar');
  // No value: an indeterminate bar has no valuenow.
  for (const bar of bars) expect(bar.properties?.some((p) => p.name === 'valuenow') ?? false).toBe(false);
  return bars.map((n) => n.name?.value ?? '');
}

const glassWarnings = () => warnings.filter((text) => text.startsWith('[glass]'));

test('with a label: a progress bar with that name and no value', async () => {
  await mount('<glass-spinner label="Loading messages"></glass-spinner>');
  expect(await semantics()).toEqual({ role: 'progressbar', name: 'Loading messages', hidden: null, value: null });
  const names = await progressbarNames();
  if (names) expect(names).toEqual(['Loading messages']);
  expect(glassWarnings()).toEqual([]);
});

test('without a label: hidden from assistive technology, and a development warning', async () => {
  await mount('<glass-spinner></glass-spinner>');
  expect(await semantics()).toEqual({ role: 'none', name: null, hidden: 'true', value: null });
  const names = await progressbarNames();
  if (names) expect(names).toEqual([]);
  expect(glassWarnings().filter((text) => text.includes('<glass-spinner> has no label'))).toHaveLength(1);
});

test('without a label but aria-hidden="true" (inside a busy button): hidden and no warning', async () => {
  await mount('<glass-spinner aria-hidden="true"></glass-spinner>');
  expect((await semantics()).hidden).toBe('true');
  expect(glassWarnings()).toEqual([]);
});

test('setting the label later names it, removing it hides it again', async () => {
  await mount('<glass-spinner aria-hidden="true"></glass-spinner>');
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { label: string; updateComplete: Promise<unknown> };
    spinner.label = 'Saving';
    await spinner.updateComplete;
  });
  expect(await semantics()).toEqual({ role: 'progressbar', name: 'Saving', hidden: null, value: null });
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { label: string; updateComplete: Promise<unknown> };
    spinner.label = '';
    await spinner.updateComplete;
  });
  expect(await semantics()).toEqual({ role: 'none', name: null, hidden: 'true', value: null });
});

test('sizes: iOS 14 / 20 / 35, macOS 16 / 24 / 32', async () => {
  const cases = [
    ['ios', 'small', 14],
    ['ios', 'medium', 20],
    ['ios', 'large', 35],
    ['macos', 'small', 16],
    ['macos', 'medium', 24],
    ['macos', 'large', 32],
  ] as const;
  await mount(cases.map(([platform, size]) => `<glass-spinner label="x" platform="${platform}" control-size="${size}"></glass-spinner>`).join(''));
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('glass-spinner')].map((spinner) => {
      const box = spinner.getBoundingClientRect();
      return [box.width, box.height];
    }),
  );
  expect(boxes).toEqual(cases.map(([, , size]) => [size, size]));
});

test('the tick geometry follows the size: the tick is a fraction of the box', async () => {
  await mount('<glass-spinner label="x" platform="ios" control-size="large"></glass-spinner>');
  const tick = await page.evaluate(() => {
    const element = document.querySelector('glass-spinner')!.shadowRoot!.querySelector('.tick') as HTMLElement;
    return [element.offsetWidth, element.offsetHeight];
  });
  // 35 x 0.13335 and 35 x 0.33335, rounded by layout.
  expect(tick[0]).toBeCloseTo(4.667, 0);
  expect(tick[1]).toBeCloseTo(11.667, 0);
});

test('colour: secondary label colour by default, primary label colour under Increase Contrast', async () => {
  await mount('<glass-spinner label="x"></glass-spinner>');
  const colour = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-spinner')!.shadowRoot!.querySelector('.tick')!).backgroundColor);
  const normal = await colour();
  // The secondary label colour has an alpha (0.6), the primary one has none.
  expect(normal).toMatch(/^rgba\(.*0\.6\)$/);
  await page.evaluate(async () => {
    window.glassSpinner.configure({ contrast: 'more' });
    await (document.querySelector('glass-spinner') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  const more = await colour();
  expect(more).not.toBe(normal);
  expect(more).toMatch(/^rgb\(/);
  expect(await page.evaluate(() => (document.querySelector('glass-spinner') as HTMLElement & { matches(selector: string): boolean }).matches(':state(more-contrast)'))).toBe(true);
});

test('forced colours: the ticks are CanvasText', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-spinner label="x"></glass-spinner><span id="probe" style="color: CanvasText">x</span>');
  const colours = await page.evaluate(() => ({
    tick: getComputedStyle(document.querySelector('glass-spinner')!.shadowRoot!.querySelector('.tick')!).backgroundColor,
    canvasText: getComputedStyle(document.querySelector('#probe')!).color,
  }));
  expect(colours.tick).toBe(colours.canvasText);
});

test('the ticks are exposed as parts: base and eight ticks', async () => {
  await mount('<glass-spinner label="x"></glass-spinner>');
  const parts = await page.evaluate(() => {
    const root = document.querySelector('glass-spinner')!.shadowRoot!;
    return { base: root.querySelectorAll('[part="base"]').length, tick: root.querySelectorAll('[part="tick"]').length };
  });
  expect(parts).toEqual({ base: 1, tick: 8 });
});

test('the internal ticks channel fills the spokes in and stops the loop; null starts it again', async () => {
  await mount('<glass-spinner label="x"></glass-spinner>');
  expect(await animationCount()).toBe(8);
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { ticks: number | null; updateComplete: Promise<unknown> };
    spinner.ticks = 3.5;
    await spinner.updateComplete;
  });
  expect(await animationCount()).toBe(0);
  expect(await opacities()).toEqual([1, 1, 1, 0.5, 0, 0, 0, 0]);
  await page.evaluate(async () => {
    const spinner = document.querySelector('glass-spinner') as HTMLElement & { ticks: number | null; updateComplete: Promise<unknown> };
    spinner.ticks = null;
    await spinner.updateComplete;
  });
  expect(await animationCount()).toBe(8);
});

test('axe is clean with a label', async () => {
  await mount('<main><h1>Test page</h1><glass-spinner label="Loading messages"></glass-spinner></main>');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'spinner test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
