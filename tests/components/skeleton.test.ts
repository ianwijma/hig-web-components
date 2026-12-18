// glass-skeleton (S41, extra): standalone shapes, wrapper with `loading`, pulse, forced colours, text scale, cleanup.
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
let errors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./skeleton-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSkeleton.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-skeleton')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Waits for the element to render, then a frame (slotchange), then renders again. */
function settle(index = 0): Promise<void> {
  return page.evaluate(async (i) => {
    const element = document.querySelectorAll('glass-skeleton')[i] as HTMLElement & { updateComplete: Promise<unknown> };
    await element.updateComplete;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await element.updateComplete;
  }, index);
}

/** What the skeleton shows now. */
function inspect(index = 0) {
  return page.evaluate((i) => {
    const host = document.querySelectorAll('glass-skeleton')[i]!;
    const root = host.shadowRoot!;
    const base = root.querySelector('.base')!;
    const placeholder = root.querySelector('.placeholder') as HTMLElement;
    const content = root.querySelector('.content') as HTMLElement;
    const bars = [...root.querySelectorAll('.bar')] as HTMLElement[];
    const shape = root.querySelector('.shape') as HTMLElement | null;
    const shown = (element: HTMLElement) => getComputedStyle(element).display !== 'none';
    return {
      busy: base.getAttribute('aria-busy'),
      placeholderShown: shown(placeholder),
      contentShown: shown(content),
      contentInert: content.inert,
      bars: bars.length,
      barWidths: bars.map((bar) => bar.getBoundingClientRect().width),
      barHeights: bars.map((bar) => bar.getBoundingClientRect().height),
      shape: shape ? { width: shape.getBoundingClientRect().width, height: shape.getBoundingClientRect().height, radius: getComputedStyle(shape).borderRadius } : null,
      placeholderState: (host as HTMLElement).matches(':state(placeholder)'),
    };
  }, index);
}

/** Animations running on the placeholder wrapper of the first skeleton: the pulse. */
function pulseCount(index = 0): Promise<number> {
  return page.evaluate(
    (i) => document.querySelectorAll('glass-skeleton')[i]!.shadowRoot!.querySelector('.placeholder')!.getAnimations().length,
    index,
  );
}

function placeholderOpacity(): Promise<number> {
  return page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.placeholder')!).opacity));
}

/** Pauses the pulse at `time` ms, so the result does not depend on timing. */
function seek(time: number): Promise<void> {
  return page.evaluate((t) => {
    for (const animation of document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.placeholder')!.getAnimations()) {
      animation.pause();
      animation.currentTime = t;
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

/** Runs `change` on the first skeleton and waits for its update. */
function change(action: string): Promise<void> {
  return page.evaluate(async (source) => {
    const element = document.querySelector('glass-skeleton') as HTMLElement & { updateComplete: Promise<unknown> };
    new Function('el', source)(element);
    await element.updateComplete;
  }, action);
}

test('standalone text: the placeholder shows, busy, no content, one bar', async () => {
  await mount('<glass-skeleton style="inline-size: 200px"></glass-skeleton>');
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.placeholderShown).toBe(true);
  expect(result.contentShown).toBe(false);
  expect(result.contentInert).toBe(true);
  expect(result.bars).toBe(1);
  expect(result.barWidths[0]).toBe(200);
  expect(result.placeholderState).toBe(true);
});

test('standalone rect fills the host size', async () => {
  await mount('<glass-skeleton shape="rect" style="inline-size: 240px; block-size: 80px"></glass-skeleton>');
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.bars).toBe(0);
  expect(result.shape!.width).toBe(240);
  expect(result.shape!.height).toBe(80);
  expect(parseFloat(result.shape!.radius)).toBeGreaterThan(0);
});

test('a rect without a host height still has a height of its own', async () => {
  await mount('<glass-skeleton shape="rect" style="inline-size: 100px"></glass-skeleton>');
  const result = await inspect();
  expect(result.shape!.width).toBe(100);
  expect(result.shape!.height).toBeGreaterThan(20);
});

test('standalone circle: round, the token size by default, the host width when set', async () => {
  await mount('<glass-skeleton shape="circle" platform="ios"></glass-skeleton><glass-skeleton shape="circle" platform="macos"></glass-skeleton><glass-skeleton shape="circle" style="inline-size: 64px"></glass-skeleton>');
  const [ios, macos, wide] = [await inspect(0), await inspect(1), await inspect(2)];
  expect(ios.busy).toBe('true');
  expect([ios.shape!.width, ios.shape!.height]).toEqual([40, 40]);
  expect([macos.shape!.width, macos.shape!.height]).toEqual([32, 32]);
  expect([wide.shape!.width, wide.shape!.height]).toEqual([64, 64]);
  expect(ios.shape!.radius).toBe('50%');
});

test('circle wrapper: the token width only while loading, the content keeps its own width after', async () => {
  await mount('<glass-skeleton shape="circle" loading platform="ios"><div style="inline-size: 200px; block-size: 20px"></div></glass-skeleton>');
  const width = () => page.evaluate(() => document.querySelector('glass-skeleton')!.getBoundingClientRect().width);
  expect(await width()).toBe(40);
  await page.evaluate(() => document.querySelector('glass-skeleton')!.removeAttribute('loading'));
  await settle();
  expect(await width()).toBeGreaterThan(40);
});

test('every shape exposes its parts and hides the bars from assistive technology', async () => {
  await mount('<glass-skeleton lines="2"></glass-skeleton><glass-skeleton shape="rect"></glass-skeleton>');
  const parts = await page.evaluate(() =>
    [...document.querySelectorAll('glass-skeleton')].map((host) => {
      const root = host.shadowRoot!;
      return {
        base: root.querySelectorAll('[part="base"]').length,
        placeholder: root.querySelectorAll('[part="placeholder"]').length,
        content: root.querySelectorAll('[part="content"]').length,
        bar: root.querySelectorAll('[part="bar"]').length,
        shape: root.querySelectorAll('[part="shape"]').length,
        hidden: [...root.querySelectorAll('.bars, .shape')].every((node) => node.getAttribute('aria-hidden') === 'true'),
      };
    }),
  );
  expect(parts).toEqual([
    { base: 1, placeholder: 1, content: 1, bar: 2, shape: 0, hidden: true },
    { base: 1, placeholder: 1, content: 1, bar: 0, shape: 1, hidden: true },
  ]);
});

test('lines: one by default, the number asked for, the last is shorter', async () => {
  await mount('<glass-skeleton style="inline-size: 200px"></glass-skeleton><glass-skeleton lines="3" style="inline-size: 200px"></glass-skeleton><glass-skeleton lines="2" style="inline-size: 200px"></glass-skeleton>');
  const [one, three, two] = [await inspect(0), await inspect(1), await inspect(2)];
  expect(one.barWidths).toEqual([200]);
  expect(three.barWidths).toEqual([200, 200, 120]);
  expect(two.barWidths).toEqual([200, 120]);
  // The bars have a gap between them.
  const gap = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('glass-skeleton')[1]!.shadowRoot!.querySelectorAll('.bar')];
    return bars[1]!.getBoundingClientRect().top - bars[0]!.getBoundingClientRect().bottom;
  });
  expect(gap).toBeGreaterThan(0);
});

test('lines as the placeholder of content: three by default, the attribute wins', async () => {
  await mount('<glass-skeleton loading><p>Hello</p></glass-skeleton><glass-skeleton loading lines="5"><p>Hello</p></glass-skeleton>');
  expect((await inspect(0)).bars).toBe(3);
  expect((await inspect(1)).bars).toBe(5);
});

test('lines that are not a number of 1 or more are the default; a large number is capped', async () => {
  await mount('<glass-skeleton lines="0"></glass-skeleton><glass-skeleton lines="abc"></glass-skeleton><glass-skeleton lines="-2"></glass-skeleton><glass-skeleton lines="2.7"></glass-skeleton><glass-skeleton lines="500"></glass-skeleton>');
  const counts: number[] = [];
  for (let index = 0; index < 5; index++) counts.push((await inspect(index)).bars);
  expect(counts).toEqual([1, 1, 1, 2, 20]);
  expect(errors).toEqual([]);
});

test('the lines of a shape that is not text are not drawn', async () => {
  await mount('<glass-skeleton shape="circle" lines="4"></glass-skeleton>');
  const result = await inspect();
  expect(result.bars).toBe(0);
  expect(result.shape).not.toBeNull();
});

test('wrapper with loading: busy, the content hidden and inert, the placeholder shown', async () => {
  await mount('<glass-skeleton loading><button id="inner">Buy</button></glass-skeleton>');
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.placeholderShown).toBe(true);
  expect(result.contentShown).toBe(false);
  expect(result.contentInert).toBe(true);
  // The hidden content cannot take focus.
  const focused = await page.evaluate(() => {
    (document.querySelector('#inner') as HTMLElement).focus();
    return document.activeElement === document.querySelector('#inner');
  });
  expect(focused).toBe(false);
});

test('wrapper with loading: the slot="placeholder" content of the app is used instead of the bars', async () => {
  await mount('<glass-skeleton loading><div slot="placeholder" id="own">Own</div><p>Hello</p></glass-skeleton>');
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-skeleton')!;
    const slot = host.shadowRoot!.querySelector('slot[name="placeholder"]') as HTMLSlotElement;
    return {
      assigned: slot.assignedElements().map((element) => element.id),
      ownShown: getComputedStyle(document.querySelector('#own')!).display !== 'none',
      // The built-in bars are only the fallback of the slot: they are not rendered when the app gives a placeholder.
      barsRendered: host.shadowRoot!.querySelectorAll('.bar').length > 0 && slot.assignedElements().length === 0,
    };
  });
  expect(result).toEqual({ assigned: ['own'], ownShown: true, barsRendered: false });
  const own = await inspect();
  expect(own.busy).toBe('true');
  expect(own.placeholderShown).toBe(true);
});

test('a slot="placeholder" child alone is not content: the skeleton is still standalone', async () => {
  await mount('<glass-skeleton><div slot="placeholder">Own</div></glass-skeleton>');
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.contentShown).toBe(false);
});

test('without loading and with content: the content shows, no aria-busy, no placeholder', async () => {
  await mount('<glass-skeleton><p>Hello</p></glass-skeleton><glass-skeleton>Just text</glass-skeleton>');
  for (const index of [0, 1]) {
    const result = await inspect(index);
    expect(result.busy).toBeNull();
    expect(result.placeholderShown).toBe(false);
    expect(result.contentShown).toBe(true);
    expect(result.contentInert).toBe(false);
    expect(result.placeholderState).toBe(false);
  }
});

test('removing loading: aria-busy goes, the content shows and fades in (enter)', async () => {
  await mount('<glass-skeleton loading><p>Hello</p></glass-skeleton>');
  const start = await page.evaluate(async () => {
    const host = document.querySelector('glass-skeleton') as HTMLElement & { updateComplete: Promise<unknown> };
    host.removeAttribute('loading');
    await host.updateComplete;
    const content = host.shadowRoot!.querySelector('.content') as HTMLElement;
    const animations = content.getAnimations();
    return {
      busy: host.shadowRoot!.querySelector('.base')!.getAttribute('aria-busy'),
      shown: getComputedStyle(content).display !== 'none',
      inert: content.inert,
      animations: animations.length,
      properties: animations.flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))).filter((key) => key === 'opacity'),
      opacity: parseFloat(getComputedStyle(content).opacity),
    };
  });
  expect(start.busy).toBeNull();
  expect(start.shown).toBe(true);
  expect(start.inert).toBe(false);
  expect(start.animations).toBeGreaterThan(0);
  expect(start.properties.length).toBeGreaterThan(0);
  expect(start.opacity).toBeLessThan(0.5);
  await page.evaluate(async () => {
    const content = document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content')!;
    await Promise.all(content.getAnimations().map((animation) => animation.finished));
  });
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content')!).opacity)).toBe('1');
  expect((await inspect()).placeholderShown).toBe(false);
});

test('the fade-in jumps with motion="none"', async () => {
  await mount('<glass-skeleton loading motion="none"><p>Hello</p></glass-skeleton>');
  await change('el.loading = false');
  const result = await page.evaluate(() => {
    const content = document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content') as HTMLElement;
    return { animations: content.getAnimations().length, opacity: getComputedStyle(content).opacity };
  });
  expect(result).toEqual({ animations: 0, opacity: '1' });
});

test('the fade-in is a fade (no movement) under Reduce Motion', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-skeleton loading><p>Hello</p></glass-skeleton>');
  await change('el.loading = false');
  const properties = await page.evaluate(() => {
    const content = document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content') as HTMLElement;
    return content.getAnimations().flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame)));
  });
  expect(properties).toContain('opacity');
  expect(properties.filter((key) => key === 'transform' || key === 'translate' || key === 'scale')).toEqual([]);
});

test('the first render with content does not fade', async () => {
  await mount('<glass-skeleton><p>Hello</p></glass-skeleton>');
  const content = await page.evaluate(() => {
    const element = document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content') as HTMLElement;
    return { animations: element.getAnimations().length, opacity: getComputedStyle(element).opacity };
  });
  expect(content).toEqual({ animations: 0, opacity: '1' });
});

test('loading set again shows the placeholder, busy and the pulse again', async () => {
  await mount('<glass-skeleton><p>Hello</p></glass-skeleton>');
  expect(await pulseCount()).toBe(0);
  await change('el.loading = true');
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.placeholderShown).toBe(true);
  expect(result.contentShown).toBe(false);
  expect(result.contentInert).toBe(true);
  expect(await pulseCount()).toBe(1);
});

test('content added later to a standalone skeleton replaces the placeholder and fades in', async () => {
  await mount('<glass-skeleton></glass-skeleton>');
  expect((await inspect()).busy).toBe('true');
  expect(await pulseCount()).toBe(1);
  await page.evaluate(() => {
    const paragraph = document.createElement('p');
    paragraph.textContent = 'Arrived';
    document.querySelector('glass-skeleton')!.append(paragraph);
  });
  await settle();
  const result = await inspect();
  expect(result.busy).toBeNull();
  expect(result.placeholderShown).toBe(false);
  expect(result.contentShown).toBe(true);
  expect(await pulseCount()).toBe(0);
  const animated = await page.evaluate(() => document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.content')!.getAnimations().length);
  expect(animated).toBeGreaterThan(0);
});

test('content removed later brings the placeholder back', async () => {
  await mount('<glass-skeleton><p id="p">Hello</p></glass-skeleton>');
  expect((await inspect()).busy).toBeNull();
  await page.evaluate(() => document.querySelector('#p')!.remove());
  await settle();
  const result = await inspect();
  expect(result.busy).toBe('true');
  expect(result.placeholderShown).toBe(true);
  expect(await pulseCount()).toBe(1);
});

test('text added to the slot counts as content, white space does not', async () => {
  await mount('<glass-skeleton>   </glass-skeleton>');
  expect((await inspect()).busy).toBe('true');
  await page.evaluate(() => {
    document.querySelector('glass-skeleton')!.append(document.createTextNode('Words'));
  });
  await settle();
  expect((await inspect()).busy).toBeNull();
});

test('the pulse is an opacity animation that dims and comes back', async () => {
  await mount('<glass-skeleton lines="2"></glass-skeleton>');
  expect(await pulseCount()).toBe(1);
  await seek(0);
  const bright = await placeholderOpacity();
  await seek(500);
  const dim = await placeholderOpacity();
  expect(bright).toBeCloseTo(1, 1);
  expect(dim).toBeLessThan(0.6);
  expect(dim).toBeGreaterThan(0.2);
  const properties = await page.evaluate(() =>
    [...document.querySelector('glass-skeleton')!.shadowRoot!.querySelectorAll('*')]
      .flatMap((node) => node.getAnimations())
      .flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))),
  );
  for (const property of properties) expect(['opacity', 'offset', 'computedOffset', 'easing', 'composite']).toContain(property);
});

for (const [name, markup, setup] of [
  ['the system setting', '<glass-skeleton></glass-skeleton>', { reducedMotion: 'reduce' as const }],
  ['motion="reduced"', '<glass-skeleton motion="reduced"></glass-skeleton>', undefined],
] as const) {
  test(`the pulse keeps running under Reduce Motion (${name})`, async () => {
    if (setup) await page.emulateMedia(setup);
    await mount(markup);
    expect(await pulseCount()).toBe(1);
    await seek(0);
    const first = await placeholderOpacity();
    await seek(500);
    expect(Math.abs((await placeholderOpacity()) - first)).toBeGreaterThan(0.3);
  });
}

test('motion="none" stops the pulse: no animation, full opacity, nothing changes', async () => {
  await mount('<glass-skeleton motion="none"></glass-skeleton>');
  expect(await pulseCount()).toBe(0);
  expect(await placeholderOpacity()).toBe(1);
  await frames();
  expect(await placeholderOpacity()).toBe(1);
  expect((await inspect()).busy).toBe('true');
});

test('motion-loop="none" stops the pulse too', async () => {
  await mount('<glass-skeleton motion-loop="none"></glass-skeleton>');
  expect(await pulseCount()).toBe(0);
  expect(await placeholderOpacity()).toBe(1);
});

test('changing motion to none stops the pulse and back to auto starts it again', async () => {
  await mount('<glass-skeleton></glass-skeleton>');
  expect(await pulseCount()).toBe(1);
  await change("el.setAttribute('motion', 'none')");
  expect(await pulseCount()).toBe(0);
  expect(await placeholderOpacity()).toBe(1);
  await change("el.removeAttribute('motion')");
  expect(await pulseCount()).toBe(1);
});

test('the pulse stops when loading ends and starts again with loading', async () => {
  await mount('<glass-skeleton loading><p>Hello</p></glass-skeleton>');
  expect(await pulseCount()).toBe(1);
  await change('el.loading = false');
  expect(await pulseCount()).toBe(0);
  await change('el.loading = true');
  expect(await pulseCount()).toBe(1);
});

test('the pulse runs on the app placeholder as well', async () => {
  await mount('<glass-skeleton loading><div slot="placeholder">Own</div><p>Hello</p></glass-skeleton>');
  expect(await pulseCount()).toBe(1);
});

test('removed while pulsing: nothing keeps running; back in the page the pulse starts again', async () => {
  await mount('<div id="slot"><glass-skeleton></glass-skeleton></div>');
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-skeleton') as HTMLElement & { updateComplete: Promise<unknown> };
    const placeholder = host.shadowRoot!.querySelector('.placeholder')!;
    host.remove();
    const detached = placeholder.getAnimations().length;
    document.body.append(host);
    await host.updateComplete;
    const count = () => placeholder.getAnimations().length;
    while (count() !== 1) await new Promise((resolve) => requestAnimationFrame(resolve));
    return { detached, back: count() };
  });
  expect(result).toEqual({ detached: 0, back: 1 });
  expect(errors).toEqual([]);
});

test('removed while the content fades in: the fade is stopped and nothing throws', async () => {
  await mount('<glass-skeleton loading><p>Hello</p></glass-skeleton>');
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-skeleton') as HTMLElement & { updateComplete: Promise<unknown>; loading: boolean };
    host.loading = false;
    await host.updateComplete;
    const content = host.shadowRoot!.querySelector('.content') as HTMLElement;
    const running = content.getAnimations().length;
    host.remove();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return { running, after: content.getAnimations().length, opacity: getComputedStyle(content).opacity };
  });
  expect(result.running).toBeGreaterThan(0);
  expect(result.after).toBe(0);
  expect(errors).toEqual([]);
});

test('forced colours: the bars and shapes get a CanvasText outline, the fill does not matter', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-skeleton lines="2"></glass-skeleton><glass-skeleton shape="rect"></glass-skeleton><glass-skeleton shape="circle"></glass-skeleton><span id="probe" style="color: CanvasText">x</span>');
  const outlines = await page.evaluate(() => {
    const probe = getComputedStyle(document.querySelector('#probe')!).color;
    return [...document.querySelectorAll('glass-skeleton')].map((host) => {
      const target = host.shadowRoot!.querySelector('.bar, .shape')!;
      const style = getComputedStyle(target);
      return { colour: style.outlineColor === probe, style: style.outlineStyle, width: style.outlineWidth };
    });
  });
  expect(outlines).toEqual([
    { colour: true, style: 'solid', width: '1px' },
    { colour: true, style: 'solid', width: '1px' },
    { colour: true, style: 'solid', width: '1px' },
  ]);
});

test('without forced colours there is no outline', async () => {
  await mount('<glass-skeleton></glass-skeleton>');
  const style = await page.evaluate(() => getComputedStyle(document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.bar')!).outlineStyle);
  expect(style).toBe('none');
});

test('colour: the secondary system fill, the strongest system fill under Increase Contrast', async () => {
  await mount('<glass-skeleton></glass-skeleton>');
  const fill = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-skeleton')!.shadowRoot!.querySelector('.bar')!).backgroundColor);
  const normal = await fill();
  const token = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.background = 'var(--glass-color-fill-secondary)';
    document.querySelector('glass-skeleton')!.shadowRoot!.append(probe);
    const value = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return value;
  });
  expect(normal).toBe(token);
  await page.evaluate(async () => {
    window.glassSkeleton.configure({ contrast: 'more' });
    await (document.querySelector('glass-skeleton') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  const more = await fill();
  expect(more).not.toBe(normal);
  expect(await page.evaluate(() => (document.querySelector('glass-skeleton') as HTMLElement).matches(':state(more-contrast)'))).toBe(true);
});

test('text bars: 14 px high on iOS, 10 px on macOS', async () => {
  await mount('<glass-skeleton platform="ios"></glass-skeleton><glass-skeleton platform="macos"></glass-skeleton>');
  expect((await inspect(0)).barHeights).toEqual([14]);
  expect((await inspect(1)).barHeights).toEqual([10]);
});

test('text scale: the text bars grow with --glass-text-scale, a rect and a circle do not', async () => {
  await mount(
    '<glass-skeleton platform="ios" lines="2"></glass-skeleton><glass-skeleton platform="ios" lines="2" style="--glass-text-scale: 2"></glass-skeleton><glass-skeleton platform="ios" shape="circle" style="--glass-text-scale: 2"></glass-skeleton><glass-skeleton platform="ios" shape="rect" style="--glass-text-scale: 2; block-size: 50px"></glass-skeleton>',
  );
  const [normal, scaled, circle, rect] = [await inspect(0), await inspect(1), await inspect(2), await inspect(3)];
  expect(normal.barHeights).toEqual([14, 14]);
  expect(scaled.barHeights).toEqual([28, 28]);
  expect([circle.shape!.width, circle.shape!.height]).toEqual([40, 40]);
  expect(rect.shape!.height).toBe(50);
  // The radius follows the height: still a capsule.
  const radius = await page.evaluate(() => getComputedStyle(document.querySelectorAll('glass-skeleton')[1]!.shadowRoot!.querySelector('.bar')!).borderTopLeftRadius);
  expect(radius).toBe('14px');
});

test('right-to-left text: the last line is short at the end side', async () => {
  await mount('<glass-skeleton lines="2" dir="rtl" style="inline-size: 200px"></glass-skeleton>');
  const edges = await page.evaluate(() => {
    const host = document.querySelector('glass-skeleton')!;
    const bars = [...host.shadowRoot!.querySelectorAll('.bar')].map((bar) => bar.getBoundingClientRect());
    const box = host.getBoundingClientRect();
    return { widths: bars.map((bar) => bar.width), startEdgeOfLast: box.right - bars[1]!.right };
  });
  expect(edges.widths).toEqual([200, 120]);
  // The short bar starts at the right (the inline start).
  expect(edges.startEdgeOfLast).toBe(0);
});

test('shape values: text by default, an unknown one is text; the shape can change later', async () => {
  await mount('<glass-skeleton shape="blob"></glass-skeleton>');
  expect((await inspect()).bars).toBe(1);
  await change("el.setAttribute('shape', 'circle')");
  let result = await inspect();
  expect(result.bars).toBe(0);
  expect(result.shape).not.toBeNull();
  await change("el.setAttribute('shape', 'rect')");
  result = await inspect();
  expect(result.shape).not.toBeNull();
  const states = await page.evaluate(() => {
    const host = document.querySelector('glass-skeleton') as HTMLElement;
    return ['text', 'rect', 'circle'].map((name) => host.matches(`:state(shape-${name})`));
  });
  expect(states).toEqual([false, true, false]);
});

test('attributes removed or set to null never crash an update', async () => {
  await mount('<glass-skeleton loading shape="circle" lines="3" motion="none" platform="ios" motion-loop="none" control-size="large"><p>x</p></glass-skeleton>');
  for (const name of ['loading', 'shape', 'lines', 'motion', 'platform', 'motion-loop', 'control-size']) {
    await change(`el.removeAttribute('${name}')`);
  }
  let result = await inspect();
  expect(result.busy).toBeNull();
  expect(result.contentShown).toBe(true);
  // Properties set to null or undefined (React and Vue do this when a prop is cleared).
  await change('el.shape = null; el.lines = null; el.loading = null; el.motion = null');
  await change('el.shape = undefined; el.lines = undefined; el.loading = undefined');
  await change('el.loading = true; el.lines = NaN');
  result = await inspect();
  expect(result.bars).toBe(3);
  expect(result.busy).toBe('true');
  await change("el.setAttribute('lines', ''); el.setAttribute('shape', '')");
  expect((await inspect()).bars).toBe(3);
  // The same on a standalone skeleton.
  await mount('<glass-skeleton shape="rect" lines="2"></glass-skeleton>');
  await change("el.removeAttribute('shape'); el.removeAttribute('lines')");
  result = await inspect();
  expect(result.bars).toBe(1);
  expect(result.busy).toBe('true');
  expect(errors).toEqual([]);
});

test('the loading attribute and property are in step', async () => {
  await mount('<glass-skeleton><p>x</p></glass-skeleton>');
  await change('el.loading = true');
  expect(await page.evaluate(() => document.querySelector('glass-skeleton')!.hasAttribute('loading'))).toBe(true);
  await change('el.loading = false');
  expect(await page.evaluate(() => document.querySelector('glass-skeleton')!.hasAttribute('loading'))).toBe(false);
});

test('axe is clean: standalone, loading wrapper and loaded content', async () => {
  await mount(
    '<main><h1>Test page</h1><glass-skeleton lines="3"></glass-skeleton><glass-skeleton loading><p>Hidden while loading</p></glass-skeleton><glass-skeleton><p>Loaded</p></glass-skeleton></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'skeleton test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
