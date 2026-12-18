// glass-popover (S09): invoking, dismissal, placement, the arrow (side, offset, flips, RTL, edges), the sheet with
// grabber, close button and drag, the glass level order, properties set early, forced colours and reduced motion.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
// Each test gets a fresh page and context. A test that changes nothing in the engine's behaviour is not repeated per engine.
import { expect, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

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
      lib: { entry: fileURLToPath(new URL('./popover-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
}

async function open(options: BrowserContextOptions = {}): Promise<void> {
  await setup();
  await context?.close();
  context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

const TEST_TIMEOUT_MS = 30_000;

/** Runs a test on a fresh page, opened and closed inside the test so a slow setup counts against its own timeout. */
const test = (name: string, run: () => Promise<void>, options: BrowserContextOptions = {}): void => {
  bunTest(
    name,
    async () => {
      await open(options);
      try {
        await run();
      } finally {
        await context.close();
      }
    },
    TEST_TIMEOUT_MS,
  );
};

type Pop = HTMLElement & {
  placement: string;
  closeLabel: string | null;
  sheetDismiss: string;
  presentation: string;
  updateComplete: Promise<unknown>;
};

/** Defines the elements and puts markup on the page. Waits for every popover to render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassPopoverComponent.defineAll();
    // Page-level rules of axe: a title and a language.
    document.title = 'Popover';
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;
    await Promise.all([...document.querySelectorAll('glass-popover')].map((element) => (element as Pop).updateComplete));
  }, markup);
}

/** An invoker at a place, and a popover. The page is big enough to scroll. */
function basic(options: { at?: string; popover?: string; inner?: string; invoker?: string } = {}): string {
  const { at = 'left: 400px; top: 300px', popover = '', inner = '<p style="margin:0;inline-size:200px">Content of the popover</p>', invoker = 'button' } = options;
  return `<div style="position:relative;block-size:1600px;inline-size:1000px">
    <${invoker} id="inv" style="position:absolute;${at}" commandfor="p" command="toggle-popover">Open</${invoker}>
    <glass-popover id="p" ${popover}>${inner}</glass-popover>
    <button id="outside" style="position:absolute;left:10px;top:10px">Outside</button>
  </div>`;
}

interface Tail {
  side: string;
  offset: number;
  width: number;
  height: number;
}

/** The tail the popover draws now: the property of its surface. */
function tail(): Promise<Tail | null> {
  return page.evaluate(() => {
    const surface = document.getElementById('p')!.shadowRoot!.querySelector('glass-surface') as (HTMLElement & { tail?: Tail | null }) | null;
    return surface?.tail ? { ...surface.tail } : null;
  });
}

/** Waits until the popover is open, finished its entry motion, and the arrow did not change for a few frames. */
async function settled(): Promise<void> {
  await page.waitForFunction(() => document.getElementById('p')!.matches(':popover-open'));
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const popover = document.getElementById('p') as Pop;
        const read = () => JSON.stringify((popover.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: unknown })?.tail ?? null);
        let last = '';
        let stable = 0;
        const step = () => {
          const now = read();
          stable = now === last && popover.getAnimations().length === 0 ? stable + 1 : 0;
          last = now;
          if (stable >= 4) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

async function openByClick(): Promise<void> {
  await page.click('#inv');
  await settled();
}

function isOpen(): Promise<boolean> {
  return page.evaluate(() => document.getElementById('p')!.matches(':popover-open'));
}

/** The box of an element as numbers. `#p .grabber` finds `.grabber` in the shadow root of `#p`. */
function box(selector: string): Promise<{ left: number; top: number; right: number; bottom: number; width: number; height: number }> {
  return page.evaluate((s) => {
    const [hostSelector, ...rest] = s.split(' ');
    const host = document.querySelector(hostSelector!)!;
    const r = (rest.length ? host.shadowRoot!.querySelector(rest.join(' '))! : host).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, selector);
}

// Invoking and dismissal

test('opens from a native commandfor button, anchored to it, with position-anchor set', async () => {
  await mount(basic());
  await openByClick();
  const result = await page.evaluate(() => {
    const p = document.getElementById('p')!;
    return {
      popover: p.getAttribute('popover'),
      anchored: p.hasAttribute('data-glass-anchored'),
      positionAnchor: p.style.getPropertyValue('position-anchor'),
      presentation: (p as Pop).presentation,
      expanded: (document.getElementById('inv') as HTMLButtonElement).matches('[aria-expanded]'),
    };
  });
  expect(result.popover).toBe('auto');
  expect(result.anchored).toBe(true);
  expect(result.positionAnchor).toMatch(/^--glass-popover-anchor-/);
  expect(result.presentation).toBe('popover');
  const anchor = await box('#inv');
  const popover = await box('#p');
  // Below the button, centred on it.
  expect(popover.top).toBeGreaterThan(anchor.bottom);
  expect(Math.abs((popover.left + popover.right) / 2 - (anchor.left + anchor.right) / 2)).toBeLessThan(2);
});

test('opens from a glass-button commandfor: the anchor is the glass-button host', async () => {
  await mount(basic({ invoker: 'glass-button' }));
  await page.waitForFunction(() => !!document.getElementById('inv')!.shadowRoot);
  await page.click('#inv');
  await settled();
  const anchor = await box('#inv');
  const popover = await box('#p');
  expect(popover.top).toBeGreaterThan(anchor.bottom);
  expect(Math.abs((popover.left + popover.right) / 2 - (anchor.left + anchor.right) / 2)).toBeLessThan(2);
  expect((await tail())?.side).toBe('top');
});

test('dismissal: Esc and a mouse click outside close, a click inside does not', async () => {
  await mount(basic({ inner: '<button id="in">Inside</button>' }));
  await openByClick();
  await page.click('#in');
  expect(await isOpen()).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await openByClick();
  await page.mouse.click(700, 600);
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
});

test('dismissal: a real touch tap outside closes', async () => {
  await mount(basic());
  await page.click('#inv');
  await settled();
  await page.touchscreen.tap(700, 600);
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
}, { hasTouch: true });

test('beforetoggle preventDefault keeps the popover closed', async () => {
  await mount(basic());
  await page.evaluate(() => document.getElementById('p')!.addEventListener('beforetoggle', (event) => event.preventDefault()));
  await page.click('#inv');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await isOpen()).toBe(false);
  expect(await tail()).toBeNull();
});

test('showPopover({ source }) and togglePopover({ source }) anchor the popover where ToggleEvent.source is missing (Chrome 135 to 139, Safari 26.2 to 26.4)', async () => {
  await mount(basic());
  await page.evaluate(() => {
    // The older engines: the event has no `source`.
    Object.defineProperty(ToggleEvent.prototype, 'source', { configurable: true, get: () => undefined });
  });
  for (const call of ['showPopover', 'togglePopover'] as const) {
    await page.evaluate((name) => {
      const p = document.getElementById('p') as HTMLElement;
      p[name]({ source: document.getElementById('inv') as HTMLElement } as never);
    }, call);
    await settled();
    expect(await page.evaluate(() => document.getElementById('p')!.hasAttribute('data-glass-anchored'))).toBe(true);
    const anchor = await box('#inv');
    const popover = await box('#p');
    expect(popover.top).toBeGreaterThan(anchor.bottom);
    expect((await tail())?.side).toBe('top');
    await page.evaluate(() => (document.getElementById('p') as HTMLElement).hidePopover());
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
    // The source of one call does not stay for the next: a plain call is centred again.
    await page.evaluate(() => (document.getElementById('p') as HTMLElement).showPopover());
    await settled();
    expect(await page.evaluate(() => document.getElementById('p')!.hasAttribute('data-glass-anchored'))).toBe(false);
    await page.evaluate(() => (document.getElementById('p') as HTMLElement).hidePopover());
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
});

test('a popover without an anchor is centred and has no arrow', async () => {
  await mount(basic());
  await page.evaluate(() => (document.getElementById('p') as HTMLElement).showPopover());
  await settled();
  const popover = await box('#p');
  expect(Math.abs((popover.left + popover.right) / 2 - 512)).toBeLessThan(2);
  expect(Math.abs((popover.top + popover.bottom) / 2 - 384)).toBeLessThan(2);
  expect(await tail()).toBeNull();
});

// Placement and the arrow

test('placement: each side puts the popover on that side and the arrow on the facing edge', async () => {
  const seen: Record<string, string> = {};
  for (const placement of ['top', 'bottom', 'start', 'end']) {
    await mount(basic({ popover: `placement="${placement}"` }));
    await openByClick();
    const anchor = await box('#inv');
    const popover = await box('#p');
    const side = (await tail())?.side ?? 'none';
    const where =
      popover.bottom <= anchor.top ? 'above' : popover.top >= anchor.bottom ? 'below' : popover.right <= anchor.left ? 'left' : popover.left >= anchor.right ? 'right' : 'overlap';
    seen[placement] = `${where}:${side}`;
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
  expect(seen).toEqual({ top: 'above:bottom', bottom: 'below:top', start: 'left:right', end: 'right:left' });
});

test('placement: start and end follow the writing direction, the arrow side stays physical', async () => {
  const seen: Record<string, string> = {};
  for (const placement of ['start', 'end']) {
    await mount(`<div dir="rtl">${basic({ popover: `placement="${placement}"` })}</div>`);
    await openByClick();
    const anchor = await box('#inv');
    const popover = await box('#p');
    seen[placement] = `${popover.right <= anchor.left ? 'left' : popover.left >= anchor.right ? 'right' : 'overlap'}:${(await tail())?.side}`;
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
  // RTL: start is the right side, end is the left side.
  expect(seen).toEqual({ start: 'right:left', end: 'left:right' });
});

test('right-to-left: the arrow of a top or bottom popover points at the centre of the anchor, also a 44px one (Firefox right-aligns it)', async () => {
  for (const placement of ['top', 'bottom']) {
    await mount(`<div dir="rtl" style="position:relative;block-size:1600px;inline-size:1000px">
      <button id="inv" style="position:absolute;left:400px;top:300px;inline-size:44px;block-size:44px;padding:0" commandfor="p" command="toggle-popover">+</button>
      <glass-popover id="p" placement="${placement}"><p style="margin:0;inline-size:200px">Content of the popover</p></glass-popover>
    </div>`);
    await openByClick();
    await settled();
    const anchor = await box('#inv');
    const popover = await box('#p');
    const tip = popover.left + ((await tail())?.offset ?? Number.NaN);
    const centre = (anchor.left + anchor.right) / 2;
    expect({ placement, off: Math.abs(tip - centre) < 1.5 }).toEqual({ placement, off: true });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
});

test('right-to-left: the surface grows out of the side of the arrow, in ltr and rtl (physical, not logical)', async () => {
  for (const dir of ['ltr', 'rtl']) {
    for (const placement of ['start', 'end']) {
      await mount(`<div dir="${dir}">${basic({ popover: `placement="${placement}"` })}</div>`);
      await openByClick();
      const side = (await tail())?.side;
      const { host, surface, arrow } = await page.evaluate(() => {
        const popover = document.getElementById('p')!;
        const rect = (element: Element) => {
          const r = element.getBoundingClientRect();
          return { left: r.left, right: r.right };
        };
        const element = popover.shadowRoot!.querySelector('glass-surface')!;
        return { host: rect(popover), surface: rect(element), arrow: parseFloat(getComputedStyle(popover).getPropertyValue('--glass-popover-arrow-height')) };
      });
      const label = `${dir} ${placement}`;
      // The surface is as wide as the host plus the arrow, and the extra room is on the arrow side.
      if (side === 'left') {
        expect(Math.round(host.left - surface.left), label).toBe(Math.round(arrow));
        expect(Math.round(surface.right - host.right), label).toBe(0);
      } else {
        expect(side, label).toBe('right');
        expect(Math.round(surface.right - host.right), label).toBe(Math.round(arrow));
        expect(Math.round(host.left - surface.left), label).toBe(0);
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
    }
  }
});

test('the arrow shadow follows the shadow token when it changes while the popover is open (a platform change on an ancestor)', async () => {
  await mount(basic({ popover: 'popover="manual"' }));
  await openByClick();
  const layers = () =>
    page.evaluate(() => document.getElementById('p')!.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelectorAll('.tail-shadow').length);
  const before = await layers();
  expect(before).toBeGreaterThan(0);
  await page.evaluate(() => {
    // The token as another platform resolves it, with no event the surface hears (the surface declares its platform tokens itself, so it is set there).
    const surface = document.getElementById('p')!.shadowRoot!.querySelector('glass-surface') as HTMLElement;
    surface.style.setProperty('--glass-material-shadow', '0 4px 8px rgb(0 0 0 / 0.5), 0 2px 4px rgb(0 0 0 / 0.4), 0 1px 2px rgb(0 0 0 / 0.3)');
  });
  await page.waitForFunction(
    (count) => document.getElementById('p')!.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelectorAll('.tail-shadow').length === count,
    3,
  );
  expect(await layers()).toBe(3);
});

test('the arrow goes away when the anchor is removed while the popover is open', async () => {
  await mount(basic({ popover: 'popover="manual"' }));
  await openByClick();
  expect(await tail()).not.toBeNull();
  await page.evaluate(() => document.getElementById('inv')!.remove());
  await page.waitForFunction(() => {
    const surface = document.getElementById('p')!.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: unknown };
    return !surface.tail;
  });
  expect(await tail()).toBeNull();
});

/** Counts the layout and style reads of the popover and its anchor from now on: `window.reads`. */
async function countReads(): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { reads: number; frames: number };
    w.reads = 0;
    w.frames = 0;
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.id === 'p' || this.id === 'inv') w.reads++;
      return rect.call(this);
    };
    const style = window.getComputedStyle;
    window.getComputedStyle = function (this: unknown, element: Element, pseudo?: string | null) {
      if (element.id === 'p' || element.localName === 'glass-surface') w.reads++;
      return style.call(window, element, pseudo);
    } as typeof window.getComputedStyle;
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => {
      w.frames++;
      return raf.call(window, callback);
    };
  });
}

const reads = () => page.evaluate(() => (window as unknown as { reads: number }).reads);

/** Lets `count` frames pass (a frame counter that is not patched: the test's own). */
const idleFrames = (count: number) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );

test('an open popover with an anchor that has settled does no layout or style work (no frame loop)', async () => {
  await mount(basic());
  await openByClick();
  await countReads();
  await idleFrames(40);
  expect(await reads()).toBe(0);
});

test('an open popover as a sheet, or without an anchor, does no layout or style work at all', async () => {
  await mount(basic());
  await page.evaluate(() => (document.getElementById('p') as HTMLElement).showPopover());
  await settled();
  await countReads();
  await idleFrames(30);
  expect(await reads()).toBe(0);
  await page.evaluate(() => (document.getElementById('p') as HTMLElement).hidePopover());
  await page.setViewportSize({ width: 400, height: 700 });
  await mount(basic());
  await page.click('#inv');
  await page.waitForFunction(() => document.getElementById('p')!.matches(':popover-open'));
  await idleFrames(10);
  await countReads();
  await idleFrames(30);
  expect(await reads()).toBe(0);
});

test('the arrow follows the anchor after the popover has settled: a scroll moves it', async () => {
  await mount(basic({ at: 'left: 400px; top: 900px', popover: 'popover="manual"' }));
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.click('#inv');
  await settled();
  expect((await tail())?.side).toBe('top');
  // A scroll that takes the anchor towards the bottom edge: the popover no longer fits below it and flips.
  await page.evaluate(() => window.scrollTo(0, 200));
  await page.waitForFunction(() => document.getElementById('p')!.shadowRoot!.querySelector<HTMLElement & { tail?: { side: string } }>('glass-surface')!.tail?.side === 'bottom');
});

test('the arrow follows the anchor after the popover has settled: a window resize moves it', async () => {
  await mount(basic({ at: 'left: 400px; top: 500px', popover: 'popover="manual"' }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#inv');
  await settled();
  expect((await tail())?.side).toBe('top');
  // A shorter window: the popover no longer fits below the anchor and flips.
  await page.setViewportSize({ width: 1024, height: 580 });
  await page.waitForFunction(() => document.getElementById('p')!.shadowRoot!.querySelector<HTMLElement & { tail?: { side: string } }>('glass-surface')!.tail?.side === 'bottom');
});

/** Puts `html` in a shadow root of a plain element and waits for the popover `#p` in it to render. */
async function mountInShadow(html: string): Promise<void> {
  await page.evaluate(async (markup) => {
    window.glassPopoverComponent.defineAll();
    document.title = 'Popover';
    document.documentElement.lang = 'en';
    const host = document.createElement('div');
    host.id = 'host';
    document.body.append(host);
    host.attachShadow({ mode: 'open' }).innerHTML = markup;
    await (host.shadowRoot!.getElementById('p') as Pop).updateComplete;
  }, html);
}

/** The arrow side of `#p` inside the shadow root of `#host`. */
const shadowSide = () =>
  page.evaluate(() => {
    const p = document.getElementById('host')!.shadowRoot!.getElementById('p') as Pop;
    return (p.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: { side: string } }).tail?.side ?? null;
  });

test('the arrow follows a scroll inside a shadow root (scroll is not composed, so the window never sees it)', async () => {
  await mountInShadow(`<div id="scroller" style="position:fixed;top:0;left:0;width:800px;height:760px;overflow:auto">
    <div style="position:relative;height:2400px"><button id="inv" style="position:absolute;left:300px;top:950px">Open</button>
    <glass-popover id="p" popover="manual">Content</glass-popover></div></div>`);
  await page.evaluate(() => {
    const root = document.getElementById('host')!.shadowRoot!;
    root.getElementById('scroller')!.scrollTop = 400;
  });
  await page.evaluate(() => {
    const root = document.getElementById('host')!.shadowRoot!;
    (root.getElementById('p') as unknown as { showPopover(o: object): void }).showPopover({ source: root.getElementById('inv') });
  });
  await page.waitForFunction(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.matches(':popover-open'));
  await page.waitForFunction(() => {
    const p = document.getElementById('host')!.shadowRoot!.getElementById('p') as Pop;
    return (p.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: { side: string } }).tail?.side === 'top';
  });
  await page.waitForFunction(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.getAnimations().length === 0);
  await idleFrames(15);
  // The anchor moves towards the bottom edge: the popover flips above it. Only a scroll in the shadow root moves it.
  await page.evaluate(() => (document.getElementById('host')!.shadowRoot!.getElementById('scroller')!.scrollTop = 200));
  await page.waitForFunction(() => {
    const p = document.getElementById('host')!.shadowRoot!.getElementById('p') as Pop;
    return (p.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: { side: string } }).tail?.side === 'bottom';
  });
  expect(await shadowSide()).toBe('bottom');
});

test('the arrow follows a transition with a delay while it runs, not only when it ends (transitionrun comes at the start of the delay)', async () => {
  await mount(basic({ at: 'left: 400px; top: 450px', popover: 'popover="manual"' }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await openByClick();
  expect((await tail())?.side).toBe('top');
  await page.evaluate(async () => {
    const stage = document.getElementById('inv')!.parentElement!;
    stage.style.transition = 'transform 3s linear 1s';
    await new Promise((resolve) => requestAnimationFrame(resolve));
    stage.style.transform = 'translateY(300px)';
  });
  // The popover flips above the anchor when the anchor is far enough down, which is long before the transition ends.
  await page.waitForFunction(
    () =>
      document.getAnimations().some((animation) => animation.playState === 'running' && (animation as CSSTransition).transitionProperty === 'transform') &&
      (document.getElementById('p') as Pop).shadowRoot!.querySelector<HTMLElement & { tail?: { side: string } }>('glass-surface')!.tail?.side === 'bottom',
    undefined,
    { polling: 'raf', timeout: 8000 },
  );
});

test('a change of an attribute on the document element makes a popover inside a shadow root look again (platform and scheme tokens come from there)', async () => {
  await mountInShadow(`<button id="inv" style="position:fixed;left:300px;top:300px">Open</button><glass-popover id="p" popover="manual">Content</glass-popover>`);
  await page.evaluate(() => {
    const root = document.getElementById('host')!.shadowRoot!;
    (root.getElementById('p') as unknown as { showPopover(o: object): void }).showPopover({ source: root.getElementById('inv') });
  });
  await page.waitForFunction(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.matches(':popover-open'));
  await page.waitForFunction(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.getAnimations().length === 0);
  await idleFrames(20);
  await countReads();
  await idleFrames(10);
  expect(await reads()).toBe(0);
  await page.evaluate(() => document.documentElement.setAttribute('platform', 'macos'));
  await page.waitForFunction(() => (window as unknown as { reads: number }).reads > 0);
});

test('the controller takes off only its own showPopover wrapper: an own override set after connect stays on disconnect', async () => {
  await mount(basic());
  const result = await page.evaluate(() => {
    const p = document.getElementById('p') as HTMLElement & { showPopover: unknown };
    const own = Object.prototype.hasOwnProperty.call(p, 'showPopover');
    const spy = () => {};
    p.showPopover = spy;
    p.remove();
    const kept = p.showPopover === spy;
    p.showPopover = undefined as never;
    delete (p as unknown as Record<string, unknown>).showPopover;
    document.body.append(p);
    p.remove();
    return { own, kept, cleaned: !Object.prototype.hasOwnProperty.call(p, 'showPopover') };
  });
  expect(result).toEqual({ own: true, kept: true, cleaned: true });
});

test('flip: near the bottom edge the popover goes above the anchor and the arrow flips to the bottom edge', async () => {
  await mount(basic({ at: 'left: 400px; top: 700px' }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await openByClick();
  const anchor = await box('#inv');
  const popover = await box('#p');
  expect(popover.bottom).toBeLessThanOrEqual(anchor.top);
  expect((await tail())?.side).toBe('bottom');
});

test('the arrow follows a flip while the anchor scrolls', async () => {
  await mount(basic({ at: 'left: 400px; top: 500px', popover: 'popover="manual"' }));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#inv');
  await settled();
  expect((await tail())?.side).toBe('top');
  // The anchor moves towards the bottom edge until the popover no longer fits below it (as a scroll would do).
  await page.evaluate(() => (document.getElementById('inv')!.style.top = '700px'));
  await page.waitForFunction(() => (document.getElementById('p') as Pop).shadowRoot!.querySelector<HTMLElement & { tail?: { side: string } }>('glass-surface')!.tail?.side === 'bottom');
  const anchor = await box('#inv');
  const popover = await box('#p');
  expect(popover.bottom).toBeLessThanOrEqual(anchor.top);
});

test('the arrow keeps pointing at the anchor when the popover is shifted away from a window edge', async () => {
  // The popover is 200 px wide plus padding: centred on an anchor 90 px from the left edge it would leave the window.
  await mount(basic({ at: 'left: 70px; top: 300px' }));
  await openByClick();
  const anchor = await box('#inv');
  const popover = await box('#p');
  const found = await tail();
  expect(popover.left).toBeGreaterThanOrEqual(0);
  // The anchor centre in the popover is where the arrow is (unless clamped by the corner).
  const centre = (anchor.left + anchor.right) / 2 - popover.left;
  const min = 20 + 19.5; // radius 20 + half of the arrow width 39 (macOS)
  expect(found!.side).toBe('top');
  expect(Math.abs(found!.offset - Math.max(min, centre))).toBeLessThanOrEqual(1);
});

test('the arrow offset is clamped clear of the corners when the anchor is at the very edge', async () => {
  await mount(basic({ at: 'left: 0px; top: 300px' }));
  await openByClick();
  const found = await tail();
  const popover = await box('#p');
  expect(found!.side).toBe('top');
  expect(found!.offset).toBeGreaterThanOrEqual(20 + 19.5 - 1);
  expect(found!.offset).toBeLessThanOrEqual(popover.width - 20 - 19.5 + 1);
});

test('the arrow takes its size from the tokens of the platform', async () => {
  const sizes: Record<string, [number, number]> = {};
  for (const platform of ['ios', 'macos']) {
    await mount(basic({ popover: `platform="${platform}"` }));
    await openByClick();
    const found = await tail();
    sizes[platform] = [found!.width, found!.height];
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
  // The macOS token is 10.5px: on this 1x screen the height is snapped to whole device pixels, so 11.
  expect(sizes).toEqual({ ios: [56, 13], macos: [39, 11] });
});

test('the host box does not change size when the arrow changes side, the open scale starts at the tip', async () => {
  const sizes: Record<string, string> = {};
  for (const placement of ['top', 'bottom']) {
    await mount(basic({ popover: `placement="${placement}"` }));
    await openByClick();
    sizes[placement] = await page.evaluate(() => {
      const p = document.getElementById('p') as HTMLElement;
      return `${p.offsetWidth}x${p.offsetHeight} ${getComputedStyle(p).marginTop} ${getComputedStyle(p).marginBottom}`;
    });
    const origin = await page.evaluate(() => (document.getElementById('p') as HTMLElement).style.getPropertyValue('transform-origin'));
    const found = (await tail())!;
    const popover = await box('#p');
    // The tip is outside the host box on the arrow side.
    // Firefox adds the z part ("0px") that Chromium leaves out.
    expect(origin.replace(/ 0px$/, '')).toBe(`${found.offset}px ${placement === 'bottom' ? -found.height : popover.height + found.height}px`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
  expect(sizes.top).toBe(sizes.bottom);
});

test('a renderer switch while open keeps the arrow', async () => {
  await mount(basic());
  await openByClick();
  const before = await tail();
  await page.evaluate(() => document.getElementById('p')!.setAttribute('renderer', 'svg'));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await tail()).toEqual(before!);
  expect(await isOpen()).toBe(true);
});

// Glass level: the popover is thick unless an own value, an area or configure() says otherwise

/** The glass level the popover hands to its surface. */
function level(): Promise<string | null | undefined> {
  return page.evaluate(
    async () => {
      const popover = document.getElementById('p') as Pop;
      await popover.updateComplete;
      return (popover.shadowRoot!.querySelector('glass-surface') as HTMLElement & { glassLevel?: string | null }).glassLevel;
    },
  );
}

test('glass level: thick by default, an own attribute, an area and configure() win in that order', async () => {
  await mount(`<glass-config id="area">${basic()}</glass-config>`);
  expect(await level()).toBe('thick');
  await page.evaluate(() => window.glassPopoverComponent.configure({ glassLevel: 'frosted' }));
  expect(await level()).toBe('frosted');
  await page.evaluate(() => document.getElementById('area')!.setAttribute('glass-level', 'clear'));
  expect(await level()).toBe('clear');
  await page.evaluate(() => document.getElementById('p')!.setAttribute('glass-level', 'thin'));
  expect(await level()).toBe('thin');
  await page.evaluate(() => document.getElementById('p')!.removeAttribute('glass-level'));
  expect(await level()).toBe('clear');
  await page.evaluate(() => document.getElementById('area')!.removeAttribute('glass-level'));
  expect(await level()).toBe('frosted');
  await page.evaluate(() => window.glassPopoverComponent.resetConfig());
  expect(await level()).toBe('thick');
});

// Properties set early

test('properties set before the element was upgraded are applied', async () => {
  await page.evaluate(() => {
    document.body.innerHTML = '<glass-popover id="p">x</glass-popover>';
    const popover = document.getElementById('p') as Pop;
    popover.placement = 'top';
    popover.sheetDismiss = 'both';
    popover.closeLabel = 'Schliessen';
    window.glassPopoverComponent.defineAll();
  });
  await page.evaluate(() => (document.getElementById('p') as Pop).updateComplete);
  const result = await page.evaluate(() => {
    const popover = document.getElementById('p') as Pop;
    return {
      placement: popover.getAttribute('placement'),
      used: popover.getAttribute('data-glass-placement'),
      dismiss: popover.getAttribute('data-glass-sheet-dismiss'),
      labels: [...popover.shadowRoot!.querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label')),
    };
  });
  expect(result).toEqual({ placement: 'top', used: 'top', dismiss: 'both', labels: ['Schliessen', 'Schliessen'] });
});

test('a popover made, given a placement, added and opened in one task has that placement and its arrow', async () => {
  await mount('<button id="inv" style="position:absolute;left:400px;top:400px">Open</button>');
  await page.evaluate(() => {
    const popover = document.createElement('glass-popover') as Pop;
    popover.id = 'p';
    popover.textContent = 'Content';
    // Set after it was connected, before the first render: the controller reads it again at open.
    document.body.append(popover);
    popover.placement = 'top';
    (popover as unknown as { showPopover(options: object): void }).showPopover({ source: document.getElementById('inv') });
  });
  await settled();
  const anchor = await box('#inv');
  const popover = await box('#p');
  expect(popover.bottom).toBeLessThanOrEqual(anchor.top);
  expect((await tail())?.side).toBe('bottom');
});

test('a placement set while open moves the popover to that side', async () => {
  await mount(basic({ popover: 'popover="manual"' }));
  await openByClick();
  expect((await tail())?.side).toBe('top');
  await page.evaluate(() => ((document.getElementById('p') as Pop).placement = 'top'));
  await page.waitForFunction(() => (document.getElementById('p') as Pop).shadowRoot!.querySelector<HTMLElement & { tail?: { side: string } }>('glass-surface')!.tail?.side === 'bottom');
});

// Close label

test('the close label is Close by default and follows close-label', async () => {
  await open({ viewport: { width: 400, height: 700 } });
  await mount(basic({ popover: 'sheet-dismiss="both"' }));
  const names = () =>
    page.evaluate(() => [...document.getElementById('p')!.shadowRoot!.querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label')));
  expect(await names()).toEqual(['Close', 'Close']);
  await page.evaluate(() => document.getElementById('p')!.setAttribute('close-label', 'Sluiten'));
  await page.evaluate(() => (document.getElementById('p') as Pop).updateComplete);
  expect(await names()).toEqual(['Sluiten', 'Sluiten']);
});

// Forced colours, reduced motion

test('forced colours: no arrow, a CanvasText border on the panel', async () => {
  await mount(basic());
  await openByClick();
  expect(await tail()).toBeNull();
  const border = await page.evaluate(() => {
    const surface = document.getElementById('p')!.shadowRoot!.querySelector('glass-surface')!;
    const style = getComputedStyle(surface);
    return { width: style.borderTopWidth, style: style.borderTopStyle };
  });
  expect(border).toEqual({ width: '1px', style: 'solid' });
}, { forcedColors: 'active' });

test('without forced colours the panel has the arrow and no border', async () => {
  await mount(basic());
  await openByClick();
  expect(await tail()).not.toBeNull();
  const border = await page.evaluate(() => getComputedStyle(document.getElementById('p')!.shadowRoot!.querySelector('glass-surface')!).borderTopWidth);
  expect(border).toBe('0px');
});

/** The scale the popover has on each of the first frames after it opens. */
function scalesWhileOpening(): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const popover = document.getElementById('p') as HTMLElement;
        (popover as unknown as { showPopover(options: object): void }).showPopover({ source: document.getElementById('inv') });
        const seen: string[] = [];
        const step = () => {
          seen.push(getComputedStyle(popover).scale);
          if (seen.length >= 12) resolve(seen);
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

test('motion: the popover grows from a smaller scale when it opens', async () => {
  await mount(basic());
  const scales = await scalesWhileOpening();
  expect(scales.some((scale) => scale !== 'none' && scale !== '1')).toBe(true);
});

test('reduced motion: the popover does not scale when it opens', async () => {
  await mount(basic());
  const scales = await scalesWhileOpening();
  expect(scales.every((scale) => scale === 'none' || scale === '1')).toBe(true);
}, { reducedMotion: 'reduce' });

// Accessibility

test('axe: an open popover and an open sheet have no violations', async () => {
  await mount(basic({ inner: '<p style="margin:0">Content of the popover</p>', popover: 'role="dialog" aria-label="Details"' }));
  await openByClick();
  const popover = await new AxeBuilder({ page }).analyze();
  expect(popover.violations.map((violation) => violation.id)).toEqual([]);
});

test('axe: an open sheet with a grabber and a close button has no violations', async () => {
  await mount(basic({ popover: 'role="dialog" aria-label="Details" sheet-dismiss="both"' }));
  await openByClick();
  expect(await page.evaluate(() => document.getElementById('p')!.getAttribute('data-glass-presentation'))).toBe('sheet');
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
}, { viewport: { width: 400, height: 700 } });

// Sheet

const SHEET = { viewport: { width: 400, height: 700 } } as const;

/** Where the panel is relative to the host box: how far a drag moved it. */
function panelOffset(): Promise<number> {
  return page.evaluate(() => {
    const popover = document.getElementById('p')!;
    return popover.shadowRoot!.querySelector('.panel')!.getBoundingClientRect().top - popover.getBoundingClientRect().top;
  });
}

function sheetControls(): Promise<{ grabber: boolean; close: boolean; closeShown: boolean; grabberShown: boolean }> {
  return page.evaluate(() => {
    const root = document.getElementById('p')!.shadowRoot!;
    const shown = (selector: string) => {
      const element = root.querySelector(selector) as HTMLElement | null;
      return !!element && element.getBoundingClientRect().width > 0;
    };
    return { grabber: !!root.querySelector('.grabber'), close: !!root.querySelector('.close'), closeShown: shown('.close'), grabberShown: shown('.grabber') };
  });
}

test('sheet: a narrow window makes a sheet with a grabber by default and no close button', async () => {
  await mount(basic());
  await openByClick();
  expect(await page.evaluate(() => (document.getElementById('p') as Pop).presentation)).toBe('sheet');
  expect(await tail()).toBeNull();
  expect(await sheetControls()).toEqual({ grabber: true, close: false, closeShown: false, grabberShown: true });
  const host = await box('#p');
  expect(host.left).toBe(0);
  expect(host.width).toBe(400);
  expect(host.bottom).toBe(700);
}, SHEET);

test('sheet-dismiss: grabber, close and both render the right controls; a popover shows none of them', async () => {
  const seen: Record<string, string> = {};
  for (const dismiss of ['grabber', 'close', 'both']) {
    await mount(basic({ popover: `sheet-dismiss="${dismiss}"` }));
    await openByClick();
    const controls = await sheetControls();
    seen[dismiss] = `${controls.grabberShown}/${controls.closeShown}`;
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
  expect(seen).toEqual({ grabber: 'true/false', close: 'false/true', both: 'true/true' });
}, SHEET);

test('sheet-dismiss: in a wide window the sheet controls are not shown', async () => {
  await mount(basic({ popover: 'sheet-dismiss="both"' }));
  await openByClick();
  expect(await sheetControls()).toEqual({ grabber: true, close: true, closeShown: false, grabberShown: false });
});

test('sheet-by container: a wide window with a narrow container is a sheet', async () => {
  await mount(`<div style="container: glass-layout / inline-size; inline-size: 300px">${basic()}</div>`);
  await page.evaluate(() => (document.getElementById('p') as HTMLElement).setAttribute('sheet-by', 'container'));
  await page.click('#inv');
  await settled();
  expect(await page.evaluate(() => (document.getElementById('p') as Pop).presentation)).toBe('sheet');
  expect(await sheetControls()).toMatchObject({ grabberShown: true });
});

test('the grabber is a labelled button: click, Enter and Space close the sheet', async () => {
  for (const how of ['click', 'Enter', 'Space']) {
    await mount(basic());
    await openByClick();
    const role = await page.evaluate(() => {
      const grabber = document.getElementById('p')!.shadowRoot!.querySelector('.grabber') as HTMLButtonElement;
      return { tag: grabber.localName, label: grabber.getAttribute('aria-label'), part: grabber.getAttribute('part') };
    });
    expect(role).toEqual({ tag: 'button', label: 'Close', part: 'grabber' });
    if (how === 'click') await page.click('#p .grabber');
    else {
      await page.focus('#p .grabber');
      await page.keyboard.press(how === 'Space' ? ' ' : 'Enter');
    }
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
}, SHEET);

test('the close button closes the sheet by click and by tap, also when an ancestor cancels the click', async () => {
  for (const how of ['click', 'tap']) {
    await mount(`<div id="ancestor">${basic({ popover: 'sheet-dismiss="close"' })}</div>`);
    await openByClick();
    // After the open: a cancelled click would also cancel the invoker's own command.
    await page.evaluate(() => {
      const ancestor = document.getElementById('ancestor')!;
      ancestor.addEventListener('click', (event) => event.preventDefault(), true);
      ancestor.addEventListener('click', (event) => event.preventDefault());
    });
    if (how === 'click') await page.click('#p .close');
    else {
      const rect = await box('#p .close');
      await page.touchscreen.tap(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  }
}, { ...SHEET, hasTouch: true });

test('drag: a slow short drag down follows the finger and springs back, the sheet stays open', async () => {
  await mount(basic());
  await openByClick();
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 20, { steps: 4 });
  expect(Math.abs((await panelOffset()) - 20)).toBeLessThan(2);
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForFunction(() => {
    const popover = document.getElementById('p')!;
    return Math.abs(popover.shadowRoot!.querySelector('.panel')!.getBoundingClientRect().top - popover.getBoundingClientRect().top) < 0.5;
  });
  expect(await isOpen()).toBe(true);
}, SHEET);

test('drag: a slow drag down past the distance closes the sheet', async () => {
  await mount(basic());
  await openByClick();
  const panel = await box('#p');
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + panel.height * 0.7, { steps: 8 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
}, SHEET);

test('drag: a fast flick down over a short distance closes the sheet', async () => {
  // Firefox delivers the protocol moves too slowly to reach the release speed, so the speed cannot be tested there.
  if (engineName === 'firefox') return;
  await mount(basic({ inner: '<p style="margin:0;block-size:400px">Tall content</p>' }));
  await openByClick();
  // Pointer events made in the page, one every 8 ms of the page's own clock (as in sheet.test.ts), so the release speed does not
  // depend on how busy the machine or the protocol is.
  const height = await page.evaluate(() => document.getElementById('p')!.getBoundingClientRect().height);
  // Short of the distance that closes on its own (a fraction of the sheet height), so only the speed can close it.
  expect(26).toBeLessThan(height * 0.4);
  await page.evaluate(() => {
    const grabber = document.getElementById('p')!.shadowRoot!.querySelector('.grabber') as HTMLElement;
    const r = grabber.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const fire = (type: string, py: number): void => {
      grabber.dispatchEvent(
        new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 77, isPrimary: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: py }),
      );
    };
    fire('pointerdown', y);
    for (let step = 1; step <= 4; step++) {
      const end = performance.now() + 8;
      while (performance.now() < end);
      fire('pointermove', y + (26 * step) / 4);
    }
    fire('pointerup', y + 26);
  });
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
}, SHEET);

test('drag: dragging up stretches with resistance and springs back; the sheet stays open', async () => {
  await mount(basic());
  await openByClick();
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 200, { steps: 8 });
  const stretched = await panelOffset();
  expect(stretched).toBeLessThan(-20);
  // Resistance: the sheet moved less than the finger.
  expect(stretched).toBeGreaterThan(-200);
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForFunction(() => {
    const popover = document.getElementById('p')!;
    return Math.abs(popover.shadowRoot!.querySelector('.panel')!.getBoundingClientRect().top - popover.getBoundingClientRect().top) < 0.5;
  });
  expect(await isOpen()).toBe(true);
}, SHEET);

test('drag: the top zone of the sheet beside the grabber drags too', async () => {
  await mount(basic());
  await openByClick();
  const host = await box('#p');
  const zone = await box('#p .grab-zone');
  // Near the inline start of the zone, not on the grabber bar.
  const x = host.left + 12;
  const y = zone.top + 8;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 30, { steps: 4 });
  expect(await panelOffset()).toBeGreaterThan(20);
  await page.waitForTimeout(300);
  await page.mouse.up();
}, SHEET);

test('drag: with gestures off the grabber does not drag but still closes by press', async () => {
  await mount(basic({ popover: 'gestures="off"' }));
  await openByClick();
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 40, { steps: 4 });
  expect(await panelOffset()).toBe(0);
  await page.mouse.up();
  expect(await isOpen()).toBe(true);
  await page.click('#p .grabber');
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
}, SHEET);

test('drag: a real touch drag down closes the sheet, a short slow one springs back', async () => {
  if (engineName !== 'chromium') return; // Touch events can be sent through the protocol in Chromium only.
  await mount(basic());
  await openByClick();
  const client = await context.newCDPSession(page);
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: number) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + at, id: 1 }] });
  // Short and slow: springs back.
  await touch('touchStart', 0);
  for (const at of [5, 12, 20]) await touch('touchMove', at);
  expect(Math.abs((await panelOffset()) - 20)).toBeLessThan(3);
  await page.waitForTimeout(300);
  await touch('touchEnd', 20);
  await page.waitForFunction(() => {
    const popover = document.getElementById('p')!;
    return Math.abs(popover.shadowRoot!.querySelector('.panel')!.getBoundingClientRect().top - popover.getBoundingClientRect().top) < 0.5;
  });
  expect(await isOpen()).toBe(true);
  // Long: closes.
  await touch('touchStart', 0);
  for (const at of [20, 40, 60, 80, 100]) await touch('touchMove', at);
  await page.waitForTimeout(300);
  await touch('touchEnd', 100);
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
}, { ...SHEET, hasTouch: true });

test('drag: a sheet that was dragged and dismissed opens at rest the next time', async () => {
  await mount(basic());
  await openByClick();
  const panel = await box('#p');
  const grabber = await box('#p .grabber');
  const x = grabber.left + grabber.width / 2;
  const y = grabber.top + grabber.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + panel.height * 0.7, { steps: 6 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'));
  await page.waitForTimeout(500);
  await openByClick();
  expect(Math.abs(await panelOffset())).toBeLessThan(0.5);
}, SHEET);
