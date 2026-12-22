// Runs the FLIP helpers (measure, play, planFlip) in real Chromium (or the engine in BROWSER). Needs the Playwright browser.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

let ready: Promise<void> | undefined;
const setup = (): Promise<void> => (ready ??= launch());

async function launch(): Promise<void> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./flip-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  const engine = BROWSER_TYPES[ENGINE_NAME];
  if (!engine) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
  browser = await engine.launch();
}

async function open(): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext();
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

const TEST_TIMEOUT_MS = 30_000;

const test = (name: string, run: () => Promise<void>): void => {
  bunTest(
    name,
    async () => {
      await open();
      try {
        await run();
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

/** A host with three 100x40 boxes a, b, c in a row (`#host > #a #b #c`). `attrs` go on the host (a `motion` level, for example). */
async function mount(attrs = ''): Promise<void> {
  await page.evaluate((hostAttrs) => {
    window.glassFlip.define();
    document.body.innerHTML = `<glass-flip-test id="host" ${hostAttrs} style="display:flex;width:300px;margin:20px">${['a', 'b', 'c']
      .map((id) => `<div id="${id}" style="width:100px;height:40px">${id}</div>`)
      .join('')}</glass-flip-test>`;
  }, attrs);
  await page.evaluate(() => (document.getElementById('host') as unknown as { updateComplete: Promise<unknown> }).updateComplete);
}

test('importing the flip module registers, listens and queries nothing', async () => {
  const counts = await page.evaluate(() => ({ define: window.__defineCalls, matchMedia: window.__matchMediaCalls, listeners: window.__listenerCalls }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [] });
});

test('measure returns the rect of every item in viewport px', async () => {
  await mount();
  const rects = await page.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const snapshot = window.glassFlip.flipMeasure(items);
    return items.map((item) => ({ id: item.id, ...snapshot.get(item)! }));
  });
  expect(rects.map((r) => [r.id, r.left - rects[0]!.left, r.width, r.height])).toEqual([['a', 0, 100, 40], ['b', 100, 100, 40], ['c', 200, 100, 40]]);
});

test('full motion: a moved item slides from its old place (translate, added), the others and a new item do not', async () => {
  await mount();
  const result = await page.evaluate(() => {
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const before = window.glassFlip.flipMeasure(items);
    // a goes to the end: b and c move left by 100, a moves right by 200.
    document.getElementById('host')!.append(document.getElementById('a')!);
    const added = document.createElement('div');
    added.id = 'new';
    document.getElementById('host')!.append(added);
    const animations = window.glassFlip.flipPlay([...document.querySelectorAll<HTMLElement>('#host > div')], before, { motion: host.motion as never });
    return animations.map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      return { id: (effect.target as HTMLElement).id, composite: effect.composite, keyframes: effect.getKeyframes().map((k) => k.translate) };
    });
  });
  const byId = Object.fromEntries(result.map((r) => [r.id, r]));
  expect(Object.keys(byId).sort()).toEqual(['a', 'b', 'c']);
  expect(byId.a!.keyframes[0]).toMatch(/^-200px/);
  expect(byId.b!.keyframes[0]).toMatch(/^100px/);
  expect(byId.c!.keyframes[0]).toMatch(/^100px/);
  expect(byId.a!.composite).toBe('add');
});

test('reduced motion crossfades: the item fades in at its new place and a copy fades out at the old place, then is removed', async () => {
  await mount('motion="reduced"');
  const during = await page.evaluate(() => {
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const before = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('a')!);
    const animations = window.glassFlip.flipPlay(items, before, { motion: host.motion as never });
    const copies = [...document.querySelectorAll<HTMLElement>('#host > div[aria-hidden="true"]')];
    return {
      count: animations.length,
      translates: animations.filter((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => 'translate' in k)).length,
      copies: copies.length,
      inert: copies.every((c) => c.inert && !c.id),
    };
  });
  // Three items moved: three fades in, three copies fading out, no translate.
  expect(during).toMatchObject({ count: 6, translates: 0, copies: 3, inert: true });
  await page.waitForFunction(() => document.querySelectorAll('#host > div[aria-hidden="true"]').length === 0, undefined, { timeout: 5000 });
});

test('reduced motion: the old-place copy sits at the old rect under a transformed ancestor', async () => {
  await mount('motion="reduced"');
  const result = await page.evaluate(() => {
    // A transformed ancestor is the containing block of fixed and absolute boxes alike.
    document.body.style.transform = 'translate(37px, 23px)';
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const before = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('a')!);
    window.glassFlip.flipPlay(items, before, { motion: host.motion as never });
    const copies = [...document.querySelectorAll<HTMLElement>('#host > div[aria-hidden="true"]')];
    const wanted = items.map((item) => before.get(item)!);
    return copies.map((copy) => {
      const rect = copy.getBoundingClientRect();
      return wanted.some((from) => Math.abs(from.left - rect.left) < 1 && Math.abs(from.top - rect.top) < 1 && Math.abs(from.width - rect.width) < 1);
    });
  });
  expect(result).toEqual([true, true, true]);
});

test('motion none: nothing plays and nothing is added', async () => {
  await mount('motion="none"');
  const result = await page.evaluate(() => {
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const before = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('a')!);
    const animations = window.glassFlip.flipPlay(items, before, { motion: host.motion as never });
    return { animations: animations.length, running: items.flatMap((item) => item.getAnimations()).length, children: document.getElementById('host')!.children.length };
  });
  expect(result).toEqual({ animations: 0, running: 0, children: 3 });
});

test('an item the app animates itself is left alone', async () => {
  await mount();
  const result = await page.evaluate(() => {
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    // The app slides `b` itself with a transform animation.
    items[1]!.animate([{ transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 5000 });
    const before = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('a')!);
    const animations = window.glassFlip.flipPlay(items, before, { motion: host.motion as never });
    return animations.map((animation) => ((animation.effect as KeyframeEffect).target as HTMLElement).id).sort();
  });
  expect(result).toEqual(['a', 'c']);
});

test('a new play cancels the slide that is still running', async () => {
  await mount();
  const result = await page.evaluate(() => {
    const host = document.getElementById('host') as unknown as { motion: unknown };
    const items = [...document.querySelectorAll<HTMLElement>('#host > div')];
    const first = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('a')!);
    const one = window.glassFlip.flipPlay(items, first, { motion: host.motion as never });
    const second = window.glassFlip.flipMeasure(items);
    document.getElementById('host')!.append(document.getElementById('b')!);
    window.glassFlip.flipPlay(items, second, { motion: host.motion as never });
    return one.map((animation) => animation.playState);
  });
  expect(result.every((state) => state === 'idle')).toBe(true);
});

test('planFlip: the first measure plans nothing, a later move plans a slide from the old place, a quiet read only records', async () => {
  await mount();
  const result = await page.evaluate(() => {
    const target = document.getElementById('a')!;
    const record = window.glassFlip.createFlipRecord();
    const origin = { x: 0, y: 0, sx: 1, sy: 1 };
    const first = window.glassFlip.planFlip(target, record, origin, true);
    const known = record.known;
    document.getElementById('host')!.append(target);
    const quiet = window.glassFlip.planFlip(target, record, origin, false);
    document.getElementById('host')!.prepend(target);
    const plan = window.glassFlip.planFlip(target, record, origin, true);
    const shift = plan ? window.glassFlip.playFlipPlan(plan, 'spring.smooth') : null;
    return { first, known, quiet, from: plan ? [plan.fromX, plan.fromY] : null, shift, animating: record.anim?.playState };
  });
  expect(result.first).toBeNull();
  expect(result.known).toBe(true);
  expect(result.quiet).toBeNull();
  // The record said "at the end" (the quiet read), then the item went back to the start: it slides from +200.
  expect(result.from).toEqual([200, 0]);
  expect(result.shift).toEqual({ x: 200, y: 0 });
  expect(result.animating).toBe('running');
});
