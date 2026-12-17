// glass-scroll-view (S04): the host is the scroller, the edge bands, edges and scrollbar settings, the tab stop, the
// iOS bounce, preferences, forced colours and the properties before the first render.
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
      lib: { entry: fileURLToPath(new URL('./scroll-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context (the glass surface test with `renderer="webgl"`).
  browser = await { chromium, webkit, firefox }[engineName].launch(
    // Chromium keeps its scrollbars (no `--hide-scrollbars`): classic bars take room, the case the overlay sizing must survive.
    engineName === 'chromium'
      ? { ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
      : {},
  );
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

type View = HTMLElement & {
  updateComplete: Promise<unknown>;
  edgeEffect: string;
  edges: string;
  scrollbar: string;
};

/** Rows of 30px: `count` of them is `count * 30` px tall. */
const rows = (count = 40): string =>
  Array.from({ length: count }, (_, index) => `<div style="block-size:30px">Row ${index}</div>`).join('');

/** A box that is 900px wide and 900px tall: it overflows a 300x200 view on both axes. */
const WIDE = '<div style="inline-size:900px;block-size:900px;background:linear-gradient(90deg,#fa0,#08f)">Wide</div>';

/** The usual view: 300x200, iOS metrics, named. Rows or other content go between the tags. */
const view = (content: string, attributes = ''): string =>
  `<glass-scroll-view id="v" aria-label="List" ${attributes.includes('platform=') ? '' : 'platform="ios"'} style="block-size:200px;inline-size:300px" ${attributes}>${content}</glass-scroll-view>`;

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassScrollView.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-scroll-view')].map((e) => (e as View).updateComplete));
  }, markup);
}

/** The custom states of the first view that are set, in a fixed order. */
function states(): Promise<string[]> {
  return page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    return ['overflowing', 'overflow-top', 'overflow-bottom', 'overflow-start', 'overflow-end'].filter((state) => el.matches(`:state(${state})`));
  });
}

/** Scrolls the first view and waits for the position to be there. */
function scrollTo(top?: number, left?: number): Promise<void> {
  return page.evaluate(
    ([t, l]) => {
      const el = document.querySelector('glass-scroll-view')!;
      el.scrollTo({ top: t ?? el.scrollTop, left: l ?? el.scrollLeft, behavior: 'instant' });
    },
    [top, left] as const,
  );
}

/** The opacity of a band as drawn: the line layer follows the same variable as the blur layers. Null: no such band. */
function bandOpacity(edge: string, index = 0): Promise<number | null> {
  return page.evaluate(
    ([name, i]) => {
      const band = document.querySelectorAll('glass-scroll-view')[i!]!.shadowRoot!.querySelector(`.edge.${name}`);
      return band ? parseFloat(getComputedStyle(band, '::after').opacity) : null;
    },
    [edge, index] as const,
  );
}

/** Waits until a band has faded to a value (the fade is a transition on the opacity). */
async function bandAt(edge: string, value: number): Promise<void> {
  await page.waitForFunction(
    ([name, v]) => {
      const band = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector(`.edge.${name}`);
      return band !== null && parseFloat(getComputedStyle(band, '::after').opacity) === v;
    },
    [edge, value] as const,
  );
}

/** Lets a few animation frames run, for a "nothing happens" check. */
function frames(count = 3): Promise<void> {
  return page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );
}

/** Waits until the first view has `tabindex`, or not. The tab stop is set after the first measure. */
function hasTabindex(on: boolean): Promise<unknown> {
  return page.waitForFunction((want) => document.querySelector('glass-scroll-view')!.hasAttribute('tabindex') === want, on);
}

const tabindex = (): Promise<string | null> => page.evaluate(() => document.querySelector('glass-scroll-view')!.getAttribute('tabindex'));
const scrollTop = (): Promise<number> => page.evaluate(() => document.querySelector('glass-scroll-view')!.scrollTop);
const scrollLeft = (): Promise<number> => page.evaluate(() => document.querySelector('glass-scroll-view')!.scrollLeft);

/** The renderers every visual state is checked under (S04 Q9: the edge effect is the same CSS in each). */
const RENDERERS = ['css', 'svg', 'webgl'] as const;

/** Registers the WebGL renderer where the engine can run it (software GL in Chromium); elsewhere the surface steps down to css. */
async function prepare(renderer: string): Promise<void> {
  if (renderer === 'webgl' && engineName === 'chromium') await page.evaluate(() => window.glassScrollView.useWebgl('rgb(255, 150, 20)'));
}

// ---------------------------------------------------------------------------------------------------------------------
// The host is the scroller

test('S-1 the host is the scroller: scrollTop scrolls it and scroll and scrollend fire on it', async () => {
  await mount(view(rows()));
  const result = await page.evaluate(async () => {
    const el = document.querySelector('glass-scroll-view') as View;
    const log: string[] = [];
    el.addEventListener('scroll', (event) => log.push(`scroll:${event.target === el}`));
    const ended = new Promise<void>((resolve) =>
      el.addEventListener('scrollend', (event) => {
        log.push(`scrollend:${event.target === el}`);
        resolve();
      }),
    );
    el.scrollTop = 100;
    await ended;
    // A second scrollend would show up within a few frames.
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { top: el.scrollTop, log, shadowScrollers: [...el.shadowRoot!.querySelectorAll('*')].filter((n) => n.scrollHeight > n.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(n).overflowY)).length };
  });
  expect(result.top).toBe(100);
  expect(result.log).toContain('scroll:true');
  expect(result.log).toContain('scrollend:true');
  // Exactly one scrollend (a native one, or the fill-in where the engine has none).
  expect(result.log.filter((entry) => entry.startsWith('scrollend')).length).toBe(1);
  expect(result.shadowScrollers).toBe(0);
});

test('S-2 scroll does not bubble: a document capture listener sees it, a bubble listener does not', async () => {
  await mount(view(rows()));
  const result = await page.evaluate(async () => {
    const el = document.querySelector('glass-scroll-view') as View;
    const log: string[] = [];
    document.addEventListener('scroll', (event) => log.push(`capture:${event.target === el}`), { capture: true });
    document.addEventListener('scroll', () => log.push('bubble'));
    const ended = new Promise<void>((resolve) => el.addEventListener('scrollend', () => resolve()));
    el.scrollTop = 50;
    await ended;
    return log;
  });
  expect(result).toContain('capture:true');
  expect(result).not.toContain('bubble');
});

test('S-3 scrollend fires after a wheel, the keyboard and a smooth scrollTo', async () => {
  await mount(view(rows()));
  const count = (): Promise<number> => page.evaluate(() => (window as unknown as { ends: number }).ends);
  await page.evaluate(() => {
    (window as unknown as { ends: number }).ends = 0;
    document.querySelector('glass-scroll-view')!.addEventListener('scrollend', () => (window as unknown as { ends: number }).ends++);
  });
  await page.locator('glass-scroll-view').hover();
  await page.mouse.wheel(0, 60);
  // Firefox (headless) does not send scrollend after a wheel, not even for a plain `<div>`: the wheel scrolled is all we can ask.
  if (engineName === 'firefox') await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollTop > 0);
  else await page.waitForFunction(() => (window as unknown as { ends: number }).ends === 1);
  const afterWheel = await count();
  await hasTabindex(true);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.focus());
  await page.keyboard.press('PageDown');
  await page.waitForFunction((before) => (window as unknown as { ends: number }).ends === before + 1, afterWheel);
  await page.evaluate(() => document.querySelector('glass-scroll-view')!.scrollTo({ top: 600, behavior: 'smooth' }));
  await page.waitForFunction((before) => (window as unknown as { ends: number }).ends === before + 2, afterWheel);
  await frames(5);
  expect(await count()).toBe(afterWheel + 2);
  expect(await scrollTop()).toBe(600);
});

// ---------------------------------------------------------------------------------------------------------------------
// The tab stop

test('S-4 a view that fits is no tab stop; growing makes it one; shrinking again removes it', async () => {
  await mount(`<button id="a">before</button>${view(rows(3))}<button id="b">after</button>`);
  await frames(3);
  expect(await tabindex()).toBe(null);
  await page.evaluate(() => document.getElementById('a')!.focus());
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.id)).toBe('b');

  await page.evaluate(() => document.querySelector('glass-scroll-view')!.insertAdjacentHTML('beforeend', Array.from({ length: 30 }, (_, i) => `<div class="more" style="block-size:30px">More ${i}</div>`).join('')));
  await hasTabindex(true);
  expect(await tabindex()).toBe('0');
  await page.evaluate(() => document.getElementById('a')!.focus());
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.localName)).toBe('glass-scroll-view');

  await page.evaluate(() => {
    (document.activeElement as HTMLElement).blur();
    document.querySelectorAll('.more').forEach((node) => node.remove());
  });
  await hasTabindex(false);
});

test('S-4b the tab stop is not there at first paint (no extra attribute for a hydrating framework)', async () => {
  const early = await page.evaluate(async (markup) => {
    window.glassScrollView.defineAll();
    const host = document.createElement('div');
    document.body.append(host);
    host.innerHTML = markup;
    const el = host.querySelector('glass-scroll-view') as View;
    const sync = el.hasAttribute('tabindex');
    await el.updateComplete;
    return { sync, afterUpdate: el.hasAttribute('tabindex'), overflowing: el.matches(':state(overflowing)') };
  }, view(rows()));
  // Overflowing already, but no attribute yet: it comes in the next frame.
  expect(early).toEqual({ sync: false, afterUpdate: false, overflowing: true });
  await hasTabindex(true);
});

test('S-4c the tab stop does not wait for a frame: a page that runs none (hidden, unfocused WebKit) still gets it', async () => {
  const result = await page.evaluate(async (markup) => {
    const raf = window.requestAnimationFrame;
    // A page that is not visible runs no animation frame.
    window.requestAnimationFrame = () => 0;
    try {
      window.glassScrollView.defineAll();
      document.body.innerHTML = markup;
      const el = document.querySelector('glass-scroll-view') as View;
      await el.updateComplete;
      const early = el.hasAttribute('tabindex');
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { early, late: el.getAttribute('tabindex') };
    } finally {
      window.requestAnimationFrame = raf;
    }
  }, view(rows()));
  expect(result).toEqual({ early: false, late: '0' });
});

test('S-4d the tab stop survives a forgotten states set (WebKit forgets a collected CustomStateSet wrapper)', async () => {
  // WebKit keeps the members of `internals.states` in its JS wrapper. Once nothing holds that wrapper it can be collected,
  // and the next `internals.states` is a new, empty set: `has()` says false while `:state()` still matches. The view then
  // read "not overflowing" when its deferred tab stop ran, and set none (Shift+Tab in the Scrollbars story missed a view).
  // A real collection cannot be forced on time (CI did not collect in 8 s), so the test acts it out in every engine: only
  // the first read of `states` gives the real set, each later read a new, empty one. An element that holds the first set
  // does not notice.
  const result = await page.evaluate(async (markup) => {
    const descriptor = Object.getOwnPropertyDescriptor(ElementInternals.prototype, 'states')!;
    const read = new WeakSet<ElementInternals>();
    Object.defineProperty(ElementInternals.prototype, 'states', {
      configurable: true,
      get(this: ElementInternals) {
        if (read.has(this)) return new Set<string>();
        read.add(this);
        return descriptor.get!.call(this);
      },
    });
    try {
      window.glassScrollView.defineAll();
      document.body.innerHTML = markup;
      const el = document.querySelector('glass-scroll-view') as View;
      await el.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { overflowing: el.matches(':state(overflowing)'), tabindex: el.getAttribute('tabindex') };
    } finally {
      Object.defineProperty(ElementInternals.prototype, 'states', descriptor);
    }
  }, view(rows()));
  expect(result).toEqual({ overflowing: true, tabindex: '0' });
});

test('S-5 a view that stops overflowing while focused keeps tabindex and focus until blur', async () => {
  await mount(view(rows()));
  await hasTabindex(true);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.focus());
  await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    while (el.children.length > 2) el.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await frames(3);
  expect(await tabindex()).toBe('0');
  expect(await page.evaluate(() => document.activeElement!.localName)).toBe('glass-scroll-view');
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.blur());
  await hasTabindex(false);
});

test('S-6 a tabindex of the app is never changed: set at connect, or set after the component set one', async () => {
  await mount(view(rows(), 'tabindex="-1"'));
  await frames(5);
  expect(await tabindex()).toBe('-1');
  await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    while (el.children.length > 2) el.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await frames(3);
  expect(await tabindex()).toBe('-1');

  // Set by the component first, then taken over by the app.
  await mount(view(rows()));
  await hasTabindex(true);
  await page.evaluate(() => document.querySelector('glass-scroll-view')!.setAttribute('tabindex', '3'));
  await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    while (el.children.length > 2) el.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await frames(3);
  expect(await tabindex()).toBe('3');
});

test('S-6b an app that sets the same tabindex="0" while the component\'s own is there keeps it', async () => {
  await mount(view(rows()));
  await hasTabindex(true);
  expect(await tabindex()).toBe('0');
  // Same value as the component's own: the attribute does not change, but the app owns it from now on.
  await page.evaluate(() => document.querySelector('glass-scroll-view')!.setAttribute('tabindex', '0'));
  await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    while (el.children.length > 2) el.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await frames(5);
  expect(await tabindex()).toBe('0');
  // And while it is focused when the content stops overflowing: still kept at the blur.
  await mount(view(rows()));
  await hasTabindex(true);
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('glass-scroll-view')!;
    el.focus();
    el.setAttribute('tabindex', '0');
    while (el.children.length > 2) el.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.blur());
  await frames(5);
  expect(await tabindex()).toBe('0');
});

test('S-6d a copy of a view takes the copied tab stop as the component\'s own: it goes when the content of the copy fits', async () => {
  await mount(view(rows()));
  await hasTabindex(true);
  const copyTabindex = (): Promise<string | null> => page.evaluate(() => document.getElementById('copy')!.getAttribute('tabindex'));
  // cloneNode: the copy is made with tabindex="0" in its markup, and its content fits.
  await page.evaluate(() => {
    const copy = document.querySelector('glass-scroll-view')!.cloneNode(true) as HTMLElement;
    copy.id = 'copy';
    while (copy.children.length > 2) copy.lastElementChild!.remove();
    document.body.append(copy);
  });
  await page.waitForFunction(() => !document.getElementById('copy')!.hasAttribute('tabindex'));
  // Saved markup, parsed again, still overflowing: the tab stop stays, and goes once the content fits.
  await page.evaluate(() => {
    document.getElementById('copy')!.remove();
    const markup = document.querySelector('glass-scroll-view')!.outerHTML.replace('id="v"', 'id="copy"');
    document.body.insertAdjacentHTML('beforeend', markup);
  });
  await page.waitForFunction(() => document.getElementById('copy')!.matches(':state(overflowing)'));
  await frames(5);
  expect(await copyTabindex()).toBe('0');
  await page.evaluate(() => {
    const copy = document.getElementById('copy')!;
    while (copy.children.length > 2) copy.lastElementChild!.remove();
  });
  await page.waitForFunction(() => !document.getElementById('copy')!.hasAttribute('tabindex'));
  // The app's own tabindex="0" in the markup is still the app's.
  await mount(view(rows(2), 'tabindex="0"'));
  await frames(5);
  expect(await tabindex()).toBe('0');
});

test('S-6e a height that is not a whole pixel adds no scroll range when the content fits', async () => {
  for (const size of ['200.6px', '200.4px', '199.5px']) {
    await mount(view('Short'));
    await page.evaluate((blockSize) => {
      const el = document.querySelector<HTMLElement>('glass-scroll-view')!;
      el.style.blockSize = blockSize;
      el.style.inlineSize = '300.6px';
    }, size);
    await frames(5);
    const result = await page.evaluate(() => {
      const el = document.querySelector('glass-scroll-view')!;
      el.scrollTo(50, 50);
      return { top: el.scrollTop, left: el.scrollLeft, overflowing: el.matches(':state(overflowing)'), tabindex: el.getAttribute('tabindex') };
    });
    expect({ size, ...result }).toEqual({ size, top: 0, left: 0, overflowing: false, tabindex: null });
  }
});

/** Waits until the first view has stopped moving (a focus scroll can be animated): the position is the same for 6 ticks of 30 ms (timers, not frames: WebKit runs no frame in a page that is not focused). */
function scrollSettled(): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const view = document.querySelector('glass-scroll-view')!;
        let last = '';
        let same = 0;
        const step = () => {
          const now = `${view.scrollLeft},${view.scrollTop}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 4) resolve();
          else setTimeout(step, 25);
        };
        step();
      }),
  );
}

/** Fits the view: a row of text. */
const SHORT = 'Short';
const LINES = 'line<br>'.repeat(30);

test('S-6c text that grows in place and a display: contents child update the overflow states and the tab stop, also after a reconnect', async () => {
  // A child with no box: nothing in the content has a size to watch except the wrapper in the shadow tree.
  await mount(view(`<div id="c" style="display:contents">${SHORT}</div>`));
  await frames(5);
  expect(await states()).toEqual([]);
  expect(await tabindex()).toBe(null);
  await page.evaluate((lines) => (document.getElementById('c')!.innerHTML = lines), LINES);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-bottom)'));
  await hasTabindex(true);
  await page.evaluate((short) => (document.getElementById('c')!.textContent = short), SHORT);
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await hasTabindex(false);

  // Disconnected and connected again: the observer is back.
  await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    el.remove();
    document.body.append(el);
  });
  await page.evaluate((lines) => (document.getElementById('c')!.innerHTML = lines), LINES);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-bottom)'));
  await hasTabindex(true);

  // Growth while it is out of the document is picked up when it comes back.
  await page.evaluate((short) => {
    document.getElementById('c')!.textContent = short;
  }, SHORT);
  await page.waitForFunction(() => !document.querySelector('glass-scroll-view')!.matches(':state(overflowing)'));
  await page.evaluate((lines) => {
    const el = document.querySelector('glass-scroll-view')!;
    el.remove();
    el.querySelector('#c')!.innerHTML = lines;
    document.body.append(el);
  }, LINES);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-bottom)'));

  // Plain text straight in the view, no element at all.
  await mount(view(SHORT));
  await page.evaluate(() => (document.querySelector<HTMLElement>('glass-scroll-view')!.style.whiteSpace = 'pre-line'));
  await frames(5);
  expect(await states()).toEqual([]);
  await page.evaluate(() => (document.querySelector('glass-scroll-view')!.firstChild!.nodeValue = 'line\n'.repeat(30)));
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-bottom)'));
});

test('S-7 keyboard: the focused view scrolls with arrows, page keys, Home, End and Space', async () => {
  await mount(view(rows()));
  await hasTabindex(true);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.focus());
  const press = async (key: string): Promise<number> => {
    const before = await scrollTop();
    await page.keyboard.press(key);
    await page.waitForFunction((from) => document.querySelector('glass-scroll-view')!.scrollTop !== from, before);
    // Keyboard scrolling can animate: wait for the position to hold still.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const el = document.querySelector('glass-scroll-view')!;
          let last = -1;
          let same = 0;
          const step = () => {
            same = el.scrollTop === last ? same + 1 : 0;
            last = el.scrollTop;
            if (same >= 5) resolve();
            else requestAnimationFrame(step);
          };
          step();
        }),
    );
    return scrollTop();
  };
  expect(await press('ArrowDown')).toBeGreaterThan(0);
  const afterArrow = await scrollTop();
  expect(await press('PageDown')).toBeGreaterThan(afterArrow);
  expect(await press('End')).toBe(1000);
  expect(await press('Home')).toBe(0);
  expect(await press('Space')).toBeGreaterThan(0);
});

test('S-7b keyboard: ArrowRight scrolls wide content, and a focused link inside scrolls the view', async () => {
  await mount(view(`<div style="inline-size:900px;block-size:900px"><a id="l" href="#x">link</a></div>`));
  await hasTabindex(true);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.focus());
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollLeft > 0);
  await page.evaluate(() => document.getElementById('l')!.focus());
  const before = await scrollTop();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction((from) => document.querySelector('glass-scroll-view')!.scrollTop > from, before);
});

// ---------------------------------------------------------------------------------------------------------------------
// The edge bands

test('S-8 the bands follow the hidden content: top, middle, bottom, and wide content', async () => {
  await mount(view(rows()));
  expect(await states()).toEqual(['overflowing', 'overflow-bottom']);
  await bandAt('bottom', 1);
  expect(await bandOpacity('top')).toBe(0);
  await scrollTo(400);
  await bandAt('top', 1);
  expect(await states()).toEqual(['overflowing', 'overflow-top', 'overflow-bottom']);
  await bandAt('bottom', 1);
  await scrollTo(1000);
  await bandAt('bottom', 0);
  expect(await states()).toEqual(['overflowing', 'overflow-top']);
  expect(await bandOpacity('top')).toBe(1);

  // Wide content in the middle: all four states; the side bands exist only with `edges`.
  await mount(view(WIDE, 'edges="all"'));
  await scrollTo(300, 300);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-end)'));
  expect(await states()).toEqual(['overflowing', 'overflow-top', 'overflow-bottom', 'overflow-start', 'overflow-end']);
  for (const edge of ['top', 'bottom', 'leading', 'trailing']) await bandAt(edge, 1);
});

test('S-9 right to left: the start band sits on the right once the content is scrolled to the inline end', async () => {
  await mount(view(WIDE, 'dir="rtl" edges="all" scrollbar="hidden"')); // hidden: the bands are measured against the host
  // In right-to-left the view starts at the inline start (the right); nothing is hidden past it.
  expect(await states()).toContain('overflow-end');
  expect(await states()).not.toContain('overflow-start');
  await scrollTo(0, -400);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start)'));
  await bandAt('leading', 1);
  const boxes = await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    const rect = el.getBoundingClientRect();
    const leading = el.shadowRoot!.querySelector('.edge.leading')!.getBoundingClientRect();
    const trailing = el.shadowRoot!.querySelector('.edge.trailing')!.getBoundingClientRect();
    return { hostRight: rect.right, hostLeft: rect.left, leadingRight: leading.right, trailingLeft: trailing.left };
  });
  expect(Math.abs(boxes.leadingRight - boxes.hostRight)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxes.trailingLeft - boxes.hostLeft)).toBeLessThanOrEqual(1);
});

test('S-12 the overlay holds still after scrolling far on both axes', async () => {
  await mount(view('<div style="inline-size:4000px;block-size:4000px;background:linear-gradient(90deg,#fa0,#08f)">Huge</div>', 'edges="all" scrollbar="hidden"')); // hidden: measured against the host
  const measure = () =>
    page.evaluate(() => {
      const el = document.querySelector('glass-scroll-view')!;
      const host = el.getBoundingClientRect();
      const out: Record<string, number> = {};
      for (const name of ['top', 'bottom', 'leading', 'trailing']) {
        const r = el.shadowRoot!.querySelector(`.edge.${name}`)!.getBoundingClientRect();
        out[`${name}Left`] = r.left - host.left;
        out[`${name}Top`] = r.top - host.top;
        out[`${name}Right`] = host.right - r.right;
        out[`${name}Bottom`] = host.bottom - r.bottom;
      }
      out.scrollHeight = el.scrollHeight;
      out.scrollWidth = el.scrollWidth;
      return out;
    });
  const start = await measure();
  await scrollTo(2000, 2000);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-top)'));
  const far = await measure();
  // The overlay never adds scrollable size, and the bands stay where they were, relative to the host.
  expect(far.scrollHeight).toBe(start.scrollHeight);
  expect(far.scrollWidth).toBe(start.scrollWidth);
  for (const key of Object.keys(start)) expect(Math.abs(far[key]! - start[key]!)).toBeLessThanOrEqual(1);
  // The top band touches the top, left and right edges; the bottom band the bottom; the leading band the left.
  expect(Math.abs(far.topTop!)).toBeLessThanOrEqual(1);
  expect(Math.abs(far.bottomBottom!)).toBeLessThanOrEqual(1);
  expect(Math.abs(far.leadingLeft!)).toBeLessThanOrEqual(1);
  expect(Math.abs(far.trailingRight!)).toBeLessThanOrEqual(1);
  await scrollTo(3800, 3700);
  const end = await measure();
  for (const key of Object.keys(start)) expect(Math.abs(end[key]! - start[key]!)).toBeLessThanOrEqual(1);
});

/** A 300x200 view with padding on every side, different on each, in the given direction. */
const padded = (content: string, dir: 'ltr' | 'rtl', attributes = ''): string =>
  `<glass-scroll-view id="v" aria-label="List" platform="ios" dir="${dir}" ${attributes} style="block-size:200px;inline-size:300px;padding:10px 20px 30px 40px">${content}</glass-scroll-view>`;

for (const dir of ['ltr', 'rtl'] as const) {
  test(`S-30 padding on the host (${dir}): fitting content makes no overflow, no tab stop, and the content gets the width inside the padding`, async () => {
    await mount(padded('<div id="c" style="block-size:100px">Fits</div>', dir, 'edges="all"'));
    await frames(8);
    const metrics = await page.evaluate(() => {
      const el = document.querySelector('glass-scroll-view')!;
      return {
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        content: document.getElementById('c')!.getBoundingClientRect().width,
        tabindex: el.getAttribute('tabindex'),
      };
    });
    expect(metrics.scrollWidth).toBe(metrics.clientWidth);
    expect(metrics.scrollHeight).toBe(metrics.clientHeight);
    expect(metrics.content).toBe(300 - 20 - 40);
    expect(metrics.tabindex).toBe(null);
    expect(await states()).toEqual([]);
  });

  test(`S-31 padding on the host (${dir}): the bands sit on the outer edges at the start, in the middle and at the end`, async () => {
    // Hidden scrollbars: the bands are compared with the host rectangle, and a bar would take room inside it.
    await mount(padded('<div style="inline-size:4000px;block-size:4000px;background:linear-gradient(90deg,#fa0,#08f)">Huge</div>', dir, 'edges="all" scrollbar="hidden"'));
    const sign = dir === 'rtl' ? -1 : 1;
    const measure = () =>
      page.evaluate(() => {
        const el = document.querySelector('glass-scroll-view')!;
        const host = el.getBoundingClientRect();
        const out: Record<string, number> = {};
        for (const name of ['top', 'bottom', 'leading', 'trailing']) {
          const r = el.shadowRoot!.querySelector(`.edge.${name}`)!.getBoundingClientRect();
          out[`${name}Left`] = r.left - host.left;
          out[`${name}Top`] = r.top - host.top;
          out[`${name}Right`] = host.right - r.right;
          out[`${name}Bottom`] = host.bottom - r.bottom;
        }
        out.scrollHeight = el.scrollHeight;
        out.scrollWidth = el.scrollWidth;
        return out;
      });
    const onTheEdges = (m: Record<string, number>): void => {
      const near = (value: number | undefined) => expect(Math.abs(value!)).toBeLessThanOrEqual(1);
      // The top band spans the whole width and touches the top; the bottom band the same at the bottom.
      near(m.topTop);
      near(m.topLeft);
      near(m.topRight);
      near(m.bottomBottom);
      near(m.bottomLeft);
      near(m.bottomRight);
      // The leading band is on the left in ltr and the right in rtl; the trailing band on the other side.
      near(dir === 'rtl' ? m.leadingRight : m.leadingLeft);
      near(dir === 'rtl' ? m.trailingLeft : m.trailingRight);
      near(m.leadingTop);
      near(m.leadingBottom);
      near(m.trailingTop);
      near(m.trailingBottom);
    };
    const start = await measure();
    onTheEdges(start);
    await scrollTo(2000, sign * 2000);
    await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-top)'));
    const middle = await measure();
    onTheEdges(middle);
    await scrollTo(100000, sign * 100000);
    await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-top):not(:state(overflow-end)):not(:state(overflow-bottom))'));
    const end = await measure();
    onTheEdges(end);
    // The overlay adds no scrollable size.
    expect(middle.scrollHeight).toBe(start.scrollHeight);
    expect(end.scrollWidth).toBe(start.scrollWidth);
  });
}

/**
 * Makes the scrollbars of the views take room (15px), also in headless Chromium, which hides them. `scrollbar="auto"` must be
 * set on the view: a custom `::-webkit-scrollbar` only counts when `scrollbar-width` is `auto`. Returns false where the engine
 * has overlay scrollbars that take no room (the test then has nothing to see).
 */
async function classicScrollbars(): Promise<boolean> {
  await page.addStyleTag({ content: 'glass-scroll-view::-webkit-scrollbar{width:15px;height:15px;display:block}glass-scroll-view::-webkit-scrollbar-thumb{background:#888}' });
  await mount(view('<div style="block-size:900px">Tall</div>', 'scrollbar="auto"'));
  return page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view') as HTMLElement;
    return el.offsetWidth - el.clientWidth > 0;
  });
}

for (const dir of ['ltr', 'rtl'] as const) {
  for (const padding of ['0', '10px 20px 30px 40px'] as const) {
    test(`S-34 a classic scrollbar that appears with new content makes no horizontal overflow and no ResizeObserver loop (${dir}, padding ${padding})`, async () => {
      if (!(await classicScrollbars())) return; // overlay scrollbars (some Firefox and WebKit setups): no bar takes room
      await mount(
        `<glass-scroll-view id="v" aria-label="List" platform="ios" dir="${dir}" scrollbar="auto" edges="all" style="block-size:200px;inline-size:300px;padding:${padding}"><div id="c" style="block-size:100px">Short</div></glass-scroll-view>`,
      );
      await frames(8);
      await page.evaluate(() => {
        const log = window as unknown as { __errors: string[] };
        log.__errors = [];
        window.addEventListener('error', (event) => log.__errors.push(event.message));
      });
      // Grow in one task and measure at once: no ResizeObserver report has run yet, so the overlay still has the old size.
      const right = await page.evaluate(() => {
        const el = document.querySelector('glass-scroll-view') as HTMLElement;
        const before = el.clientWidth;
        document.getElementById('c')!.style.blockSize = '900px';
        return { before, after: el.clientWidth, scrollWidth: el.scrollWidth, bar: el.offsetWidth - el.clientWidth };
      });
      expect(right.bar).toBeGreaterThan(0);
      expect(right.after).toBeLessThan(right.before); // the bar took room
      expect(right.scrollWidth).toBe(right.after);
      await frames(10);
      const later = await page.evaluate(() => {
        const el = document.querySelector('glass-scroll-view') as HTMLElement;
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, errors: (window as unknown as { __errors: string[] }).__errors };
      });
      expect(later.scrollWidth).toBe(later.clientWidth);
      expect(later.errors.filter((message) => message.includes('ResizeObserver'))).toEqual([]);
      expect(await states()).toEqual(['overflowing', 'overflow-bottom']);
    });
  }
}

test('S-35 a change of the padding that leaves the content box as it is moves the overlay (the border box is watched)', async () => {
  await mount(
    '<glass-scroll-view id="v" aria-label="List" platform="ios" edges="all" style="box-sizing:content-box;max-block-size:200px;inline-size:300px;padding:8px"><div style="block-size:100px">Short</div></glass-scroll-view>',
  );
  const padding = () =>
    page.evaluate(() => {
      const overlay = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector<HTMLElement>('.edges')!;
      return { top: overlay.style.getPropertyValue('--_pt'), height: overlay.style.getPropertyValue('--_vh') };
    });
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector<HTMLElement>('.edges')!.style.getPropertyValue('--_pt') === '8px');
  expect(await padding()).toEqual({ top: '8px', height: '116px' }); // 100 + 2 x 8
  // content-box sizing and a height below the maximum: the content box stays 300 x 100, only the border box grows.
  await page.evaluate(() => (document.querySelector('glass-scroll-view') as HTMLElement).style.setProperty('padding', '16px'));
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector<HTMLElement>('.edges')!.style.getPropertyValue('--_pt') === '16px', undefined, { timeout: 3000 });
  expect(await padding()).toEqual({ top: '16px', height: '132px' });
});

/** The padding box (the scrollport) of the first view and the rectangle of a band, in page pixels. */
function bandsAndPort(): Promise<{ port: { left: number; right: number; top: number; bottom: number }; bands: Record<string, { left: number; right: number; top: number; bottom: number }> }> {
  return page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view') as HTMLElement;
    const host = el.getBoundingClientRect();
    const port = { left: host.left + el.clientLeft, top: host.top + el.clientTop, right: host.left + el.clientLeft + el.clientWidth, bottom: host.top + el.clientTop + el.clientHeight };
    const bands: Record<string, { left: number; right: number; top: number; bottom: number }> = {};
    for (const name of ['top', 'bottom', 'leading', 'trailing']) {
      const r = el.shadowRoot!.querySelector(`.edge.${name}`)!.getBoundingClientRect();
      bands[name] = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }
    return { port, bands };
  });
}

const HUGE = '<div style="inline-size:4000px;block-size:4000px;background:linear-gradient(90deg,#fa0,#08f)">Huge</div>';

for (const [name, style] of [
  ['borders', 'border:6px solid #08f;padding:10px 20px 30px 40px'],
  ['percent padding', 'padding:1% 2% 1.5% 3%'],
  ['borders and percent padding', 'border:4px solid #08f;padding:1% 2% 1.5% 3%'],
  ['a stable scrollbar gutter on both edges', 'scrollbar-gutter:stable both-edges;padding:10px 20px 30px 40px'],
] as const) {
  for (const dir of ['ltr', 'rtl'] as const) {
    test(`S-36 padding with ${name} (${dir}): the bands sit on the edges of the scrollport, and the overlay adds no overflow`, async () => {
      await classicScrollbars();
      await mount(
        `<glass-scroll-view id="v" aria-label="List" platform="ios" dir="${dir}" scrollbar="auto" edges="all" style="block-size:200px;inline-size:300px;${style}">${HUGE}</glass-scroll-view>`,
      );
      const sign = dir === 'rtl' ? -1 : 1;
      await scrollTo(1000, sign * 1000);
      await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-top)'));
      await frames(5);
      const { port, bands } = await bandsAndPort();
      const near = (value: number, expected: number) => expect(Math.abs(value - expected)).toBeLessThanOrEqual(1);
      // Everywhere: the bands are as wide as the scrollport and sit on its top and bottom.
      near(bands.top!.right - bands.top!.left, port.right - port.left);
      near(bands.bottom!.right - bands.bottom!.left, port.right - port.left);
      near(bands.top!.top, port.top);
      near(bands.bottom!.bottom, port.bottom);
      near(bands.leading!.top, port.top);
      near(bands.trailing!.bottom, port.bottom);
      // Known engine differences, not asserted (reported with the task): the sticky box is placed from a different edge when
      // a scrollbar gutter sits on the start side (Chromium: 15px off at the inline start; WebKit: half a gutter off), and
      // in WebKit right-to-left with a classic bar on the right (the box ignores the bar: 15px off).
      if (!name.includes('gutter') && !(engineName === 'webkit' && dir === 'rtl')) {
        near(bands.top!.left, port.left);
        near(bands.top!.right, port.right);
        near(bands.bottom!.left, port.left);
        near(bands.bottom!.right, port.right);
        near(dir === 'rtl' ? bands.leading!.right : bands.leading!.left, dir === 'rtl' ? port.right : port.left);
        near(dir === 'rtl' ? bands.trailing!.left : bands.trailing!.right, dir === 'rtl' ? port.left : port.right);
      }
      // The overlay adds no scrollable size: a view with fitting content has none.
      await mount(
        `<glass-scroll-view id="v" aria-label="List" platform="ios" dir="${dir}" scrollbar="auto" edges="all" style="block-size:200px;inline-size:300px;${style}"><div style="block-size:40px"></div></glass-scroll-view>`,
      );
      await frames(8);
      const fit = await page.evaluate(() => {
        const el = document.querySelector('glass-scroll-view') as HTMLElement;
        return { sw: el.scrollWidth - el.clientWidth, sh: el.scrollHeight - el.clientHeight };
      });
      expect(fit).toEqual({ sw: 0, sh: 0 });
    });
  }
}

test('S-32 scroll padding keeps one band depth clear on the edges that can show a band; the app\'s own scroll-padding wins', async () => {
  const padding = async (attributes: string, style = ''): Promise<number[]> => {
    await mount(
      `<glass-scroll-view id="v" aria-label="List" platform="ios" ${attributes} style="block-size:200px;inline-size:300px;${style}">${WIDE}</glass-scroll-view>`,
    );
    return page.evaluate(() => {
      const css = getComputedStyle(document.querySelector('glass-scroll-view')!);
      return [css.scrollPaddingTop, css.scrollPaddingRight, css.scrollPaddingBottom, css.scrollPaddingLeft].map((value) => (value === 'auto' ? 0 : parseFloat(value)));
    });
  };
  // top, right, bottom, left
  expect(await padding('')).toEqual([48, 0, 48, 0]);
  expect(await padding('edges="top"')).toEqual([48, 0, 0, 0]);
  expect(await padding('edges="all"')).toEqual([48, 48, 48, 48]);
  expect(await padding('edges="all" edge-effect="none"')).toEqual([0, 0, 0, 0]);
  // Right to left: leading is the right side, trailing the left.
  expect(await padding('edges="leading" dir="rtl"')).toEqual([0, 48, 0, 0]);
  expect(await padding('edges="trailing" dir="rtl"')).toEqual([0, 0, 0, 48]);
  expect(await padding('edges="leading"')).toEqual([0, 0, 0, 48]);
  // The depth follows the setting of the band.
  expect(await padding('', '--glass-scroll-view-edge-size:20px')).toEqual([20, 0, 20, 0]);
  // The app's own scroll-padding wins, all of it or one side.
  expect(await padding('edges="all"', 'scroll-padding:5px')).toEqual([5, 5, 5, 5]);
  expect(await padding('', 'scroll-padding-bottom:0px')).toEqual([48, 0, 0, 0]);
  // The change is live.
  await page.evaluate(() => document.querySelector('glass-scroll-view')!.setAttribute('edge-effect', 'none'));
  await frames(3);
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('glass-scroll-view')!).scrollPaddingTop) || 0)).toBe(0);
});

test('S-33 real Tab: a focused link stops clear of the bands, going down and going up', async () => {
  const links = Array.from(
    { length: 40 },
    (_, index) => `<a href="#r${index}" id="a${index}" style="display:block;block-size:30px;inline-size:100px">Row ${index}</a>`,
  ).join('');
  await mount(`<button id="before">before</button>${view(links)}`);
  await hasTabindex(true);
  // Where the focused link is, and whether a band is there (content hidden past that edge).
  const where = () =>
    page.evaluate(() => {
      const view = document.querySelector('glass-scroll-view')!;
      const host = view.getBoundingClientRect();
      const link = document.activeElement!.getBoundingClientRect();
      return {
        id: document.activeElement!.id,
        above: link.top - host.top,
        below: host.bottom - link.bottom,
        // From the scroll position, not the states: those follow the next scroll event.
        topBand: view.scrollTop > 1,
        bottomBand: view.scrollTop < view.scrollHeight - view.clientHeight - 1,
      };
    });
  // Every stop, in both directions: a link next to an edge with a band is not under that band.
  const check = async (): Promise<void> => {
    await scrollSettled();
    const now = await where();
    if (now.bottomBand) expect(now.below).toBeGreaterThanOrEqual(47);
    if (now.topBand) expect(now.above).toBeGreaterThanOrEqual(47);
  };
  await page.evaluate(() => document.getElementById('before')!.focus());
  await page.keyboard.press('Tab'); // the view itself
  for (let index = 0; index <= 14; index++) {
    await page.keyboard.press('Tab');
    await check();
  }
  expect((await where()).id).toBe('a14');
  for (let index = 14; index > 0; index--) {
    await page.keyboard.press('Shift+Tab');
    await check();
  }
  expect((await where()).id).toBe('a0');
}, 30_000);

for (const dir of ['ltr', 'rtl'] as const) {
  test(`S-33c scrollIntoView of a child stops clear of the bands on all four sides (${dir}), in every engine`, async () => {
    const cells = Array.from(
      { length: 40 },
      (_, row) => `<div style="display:flex">${Array.from({ length: 40 }, (_, column) => `<a href="#" id="c${row}-${column}" style="flex:none;inline-size:60px;block-size:30px">${column}</a>`).join('')}</div>`,
    ).join('');
    await mount(view(cells, `dir="${dir}" edges="all"`));
    const gaps = (id: string) =>
      page.evaluate((target) => {
        const view = document.querySelector('glass-scroll-view')!;
        const host = view.getBoundingClientRect();
        const rtl = getComputedStyle(view).direction === 'rtl';
        const link = document.getElementById(target)!;
        link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = link.getBoundingClientRect();
        return { above: r.top - host.top, below: host.bottom - r.bottom, fromStart: rtl ? host.right - r.right : r.left - host.left, fromEnd: rtl ? r.left - host.left : host.right - r.right };
      }, id);
    // Far past the end on both axes, then far back past the start.
    const far = await gaps('c30-30');
    expect(far.below).toBeGreaterThanOrEqual(47);
    expect(far.fromEnd).toBeGreaterThanOrEqual(47);
    const back = await gaps('c3-3');
    expect(back.above).toBeGreaterThanOrEqual(47);
    expect(back.fromStart).toBeGreaterThanOrEqual(47);
  });
}

for (const dir of ['ltr', 'rtl'] as const) {
  test(`S-33b real Tab sideways (${dir}): a focused link stops clear of the bands on the inline sides (WebKit)`, async () => {
    // Chromium and Firefox ignore the inline scroll-padding when Tab moves focus: a link that is fully inside the scrollport
    // does not scroll, and one that does is moved to the edge or the centre (also on a plain div with `scroll-padding`).
    // WebKit honours it. S-33c covers the engines that do not, through `scrollIntoView`.
    if (engineName !== 'webkit') return;
    const links = Array.from(
      { length: 40 },
      (_, index) => `<a href="#r${index}" id="a${index}" style="display:inline-block;inline-size:60px;block-size:20px">${index}</a>`,
    ).join('');
    await mount(`<button id="before">before</button>${view(`<div style="white-space:nowrap">${links}</div>`, `dir="${dir}" edges="all"`)}`);
    await hasTabindex(true);
    const where = () =>
      page.evaluate(() => {
        const view = document.querySelector('glass-scroll-view')!;
        const host = view.getBoundingClientRect();
        const link = document.activeElement!.getBoundingClientRect();
        // Distance from the link to the inline-start and inline-end side of the view, and whether a band is there.
        const rtl = getComputedStyle(view).direction === 'rtl';
        return {
          id: document.activeElement!.id,
          fromStart: rtl ? host.right - link.right : link.left - host.left,
          fromEnd: rtl ? link.left - host.left : host.right - link.right,
          // From the scroll position, not the states: those follow the next scroll event.
          startBand: Math.abs(view.scrollLeft) > 1,
          endBand: Math.abs(view.scrollLeft) < view.scrollWidth - view.clientWidth - 1,
        };
      });
    const check = async (): Promise<void> => {
      await scrollSettled();
      const now = await where();
      if (now.endBand) expect(now.fromEnd).toBeGreaterThanOrEqual(47);
      if (now.startBand) expect(now.fromStart).toBeGreaterThanOrEqual(47);
    };
    await page.evaluate(() => document.getElementById('before')!.focus());
    await page.keyboard.press('Tab'); // the view itself
    for (let index = 0; index <= 14; index++) {
      await page.keyboard.press('Tab');
      await check();
    }
    expect((await where()).id).toBe('a14');
    for (let index = 14; index > 0; index--) {
      await page.keyboard.press('Shift+Tab');
      await check();
    }
    expect((await where()).id).toBe('a0');
  }, 30_000);
}

// ---------------------------------------------------------------------------------------------------------------------
// Looks: the styles, the modes, per renderer

interface Band {
  present: boolean;
  style: string | null;
  layers: { blur: string; mask: string; display: string }[];
  before: { display: string; blur: string; fill: string; mask: string; image: string };
  line: { width: string; colour: string };
  anyBackdrop: boolean;
}

/** What a band is drawn with, read from the computed styles. `side` is the border that carries the line. */
function describeBand(edge: string, side = edge === 'top' ? 'Bottom' : 'Top'): Promise<Band> {
  return page.evaluate(
    ([name, border]) => {
      const root = document.querySelector('glass-scroll-view')!.shadowRoot!;
      const band = root.querySelector(`.edge.${name}`);
      const overlay = root.querySelector('.edges');
      const everything = [...root.querySelectorAll('*')];
      const anyBackdrop =
        everything.some((node) => getComputedStyle(node).backdropFilter !== 'none') ||
        everything.some((node) => ['::before', '::after'].some((pseudo) => getComputedStyle(node, pseudo).backdropFilter !== 'none'));
      if (!band) {
        return {
          present: false,
          style: overlay?.getAttribute('data-style') ?? null,
          layers: [],
          before: { display: '', blur: '', fill: '', mask: '', image: '' },
          line: { width: '', colour: '' },
          anyBackdrop,
        };
      }
      const before = getComputedStyle(band, '::before');
      const after = getComputedStyle(band, '::after');
      return {
        present: true,
        style: overlay!.getAttribute('data-style'),
        layers: [...band.querySelectorAll('i')].map((layer) => {
          const style = getComputedStyle(layer);
          return { blur: style.backdropFilter, mask: style.maskImage, display: style.display };
        }),
        before: { display: before.display, blur: before.backdropFilter, fill: before.backgroundColor, mask: before.maskImage, image: before.backgroundImage },
        line: {
          width: after.getPropertyValue(`border-${border!.toLowerCase()}-width`),
          colour: after.getPropertyValue(`border-${border!.toLowerCase()}-color`),
        },
        anyBackdrop,
      };
    },
    [edge, side] as const,
  );
}

/** The numbers in a colour or length string: `rgba(0, 0, 0, 0.05)` is `[0, 0, 0, 0.05]`, `rgb(0 0 0)` is `[0, 0, 0, 1]`. */
function numbers(value: string): number[] {
  const found = (value.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  return value.startsWith('rgb') && found.length === 3 ? [...found, 1] : found;
}

function expectColour(value: string, expected: number[]): void {
  const actual = numbers(value);
  expect(actual.length).toBe(expected.length);
  expected.forEach((part, index) => expect(Math.abs(actual[index]! - part)).toBeLessThan(0.02));
}

const BLURS = ['blur(0.625px)', 'blur(1.25px)', 'blur(2.5px)', 'blur(5px)', 'blur(10px)'];

/** A view scrolled to the middle with glass content in it: both bands show. */
async function mountMiddle(attributes: string, renderer: string): Promise<void> {
  await prepare(renderer);
  await mount(
    view(
      `<glass-surface renderer="${renderer}" style="display:block;block-size:60px;margin:20px"></glass-surface>${rows()}`,
      `renderer="${renderer}" ${attributes}`,
    ),
  );
  await scrollTo(400);
  await bandAt('top', 1);
  await bandAt('bottom', 1);
}

for (const renderer of RENDERERS) {
  test(`S-10 soft: five blur layers with masks and no fill layer, in the ${renderer} tier`, async () => {
    await mountMiddle('edge-effect="soft"', renderer);
    for (const edge of ['top', 'bottom']) {
      const band = await describeBand(edge);
      expect(band.style).toBe('soft');
      expect(band.layers.map((layer) => layer.blur)).toEqual(BLURS);
      for (const layer of band.layers) expect(layer.mask).toContain('linear-gradient');
      // No fill layer (no wash). Only a browser with no backdrop-filter at all gets a fade layer, a gradient without blur.
      const supported = await page.evaluate(`(${SUPPORTS_BACKDROP.toString()})()`);
      expect(band.before.display).toBe(supported ? 'none' : 'block');
      if (!supported) {
        expect(band.before.blur).toBe('none');
        expectColour(band.before.fill, [0, 0, 0, 0]);
      }
      expect(band.line.width).toBe('0px');
    }
    // The layers fade out toward the inner side: the top band's mask runs the other way than the bottom band's.
    const [top, bottom] = [await describeBand('top'), await describeBand('bottom')];
    expect(top.layers[4]!.mask).not.toBe(bottom.layers[4]!.mask);
    // The glass content under the band is still a glass surface of the same renderer setting.
    expect(await page.evaluate(() => document.querySelector('glass-surface')!.getAttribute('renderer'))).toBe(renderer);
  });

  test(`S-10 hard: one blur of 6px, the fill and the 1px stroke, in the ${renderer} tier`, async () => {
    await mountMiddle('edge-effect="hard"', renderer);
    for (const edge of ['top', 'bottom']) {
      const band = await describeBand(edge);
      expect(band.style).toBe('hard');
      expect(band.layers).toEqual([]);
      expect(band.before.display).toBe('block');
      expect(band.before.blur).toBe('blur(6px)');
      expectColour(band.before.fill, [255, 255, 255, 0.85]);
      expect(band.line.width).toBe('1px');
      expectColour(band.line.colour, [0, 0, 0, 0.05]);
    }
  });

  test(`S-10 none: no band and no backdrop filter, in the ${renderer} tier`, async () => {
    await prepare(renderer);
    await mount(view(rows(), `renderer="${renderer}" edge-effect="none"`));
    await scrollTo(400);
    await frames(3);
    const band = await describeBand('top');
    expect(band.present).toBe(false);
    expect(band.style).toBe(null);
    expect(band.anyBackdrop).toBe(false);
    expect(await page.evaluate(() => document.querySelector('glass-scroll-view')!.shadowRoot!.querySelectorAll('.edge').length)).toBe(0);
    // The states still report the hidden content.
    expect(await states()).toEqual(['overflowing', 'overflow-top', 'overflow-bottom']);
  });
}

/** How different two PNG screenshots are: the share of pixels that differ clearly, over the whole picture. */
async function changedShare(a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(
    async ([x, y]) => {
      const load = async (data: string): Promise<Uint8ClampedArray> => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const [p, q] = await Promise.all([load(x!), load(y!)]);
      let changed = 0;
      for (let index = 0; index < p.length; index += 4) {
        const distance = Math.abs(p[index]! - q[index]!) + Math.abs(p[index + 1]! - q[index + 1]!) + Math.abs(p[index + 2]! - q[index + 2]!);
        if (distance > 12) changed++;
      }
      return changed / (p.length / 4);
    },
    [a.toString('base64'), b.toString('base64')] as const,
  );
}

/**
 * Whether this engine really draws backdrop-filter: a plain element with `backdrop-filter: invert(1)` over stripes must change
 * pixels. The headless WebKit and Firefox builds do not (0 pixels change, while `filter: invert(1)` does), so there the
 * soft band shows no blur and the pixel tests of it have to read computed styles instead. Replaces the page body.
 */
async function drawsBackdropFilter(): Promise<boolean> {
  const shoot = async (filter: string): Promise<Buffer> => {
    await page.evaluate((value) => {
      document.body.style.cssText = 'margin:0;background:repeating-linear-gradient(45deg,#5e5ce6 0 14px,#ffd60a 14px 28px)';
      document.body.innerHTML = `<div style="position:absolute;inset:0 auto auto 0;inline-size:100px;block-size:60px;backdrop-filter:${value}"></div>`;
    }, filter);
    await frames(3);
    return page.screenshot({ clip: { x: 0, y: 0, width: 100, height: 60 } });
  };
  return (await changedShare(await shoot('none'), await shoot('invert(1)'))) > 0.1;
}

/** Soft with no wash: where the browser draws backdrop-filter, the `::before` fade of the fallback must not exist. */
const SUPPORTS_BACKDROP = (): boolean => CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');

for (const renderer of RENDERERS) {
  test(`S-29b the soft band carries no wash: over a flat colour it equals none, in the ${renderer} tier`, async () => {
    const draws = await drawsBackdropFilter();
    await prepare(renderer);
    await page.evaluate(() => {
      document.body.style.cssText = 'margin:0;background:#5e5ce6';
    });
    const flat = '<div style="block-size:900px;background:#5e5ce6"></div>';
    const shoot = async (mode: string): Promise<{ top: Buffer; bottom: Buffer }> => {
      await mount(view(flat, `renderer="${renderer}" edge-effect="${mode}"`));
      await scrollTo(200);
      if (mode !== 'none') {
        await bandAt('top', 1);
        await bandAt('bottom', 1);
      }
      await frames(10);
      return {
        top: await page.screenshot({ clip: { x: 0, y: 0, width: 280, height: 40 } }),
        bottom: await page.screenshot({ clip: { x: 0, y: 160, width: 280, height: 40 } }),
      };
    };
    const none = await shoot('none');
    const soft = await shoot('soft');
    if (draws) {
      // Pixels: a blur of one flat colour is the same colour, so any difference is an added wash.
      expect(soft.top.equals(none.top)).toBe(true);
      expect(soft.bottom.equals(none.bottom)).toBe(true);
    }
    // Computed styles, in every engine (where backdrop-filter is not drawn this is all there is to read): the fade layer of
    // the fallback exists only in a browser that has no backdrop-filter at all.
    const supported = await page.evaluate(`(${SUPPORTS_BACKDROP.toString()})()`);
    for (const edge of ['top', 'bottom']) {
      const band = await describeBand(edge);
      expect(band.layers.length).toBe(5);
      if (supported) {
        expect(band.before.display).toBe('none');
        expect(band.before.image).toBe('none');
      }
    }
  });
}

for (const renderer of RENDERERS) {
  for (const effect of ['soft', 'hard'] as const) {
    test(`S-29 the ${effect} band changes the pixels of the band and nothing in the middle, in the ${renderer} tier`, async () => {
      // Row text on a striped page: a band that draws nothing leaves the pixels as they are. Where backdrop-filter is not drawn
      // (headless WebKit and Firefox) the soft band has no blur to show: only its middle is compared there (the computed
      // styles of its layers are in S-10).
      const draws = await drawsBackdropFilter();
      await prepare(renderer);
      await page.evaluate(() => {
        document.body.style.cssText = 'margin:0;background:repeating-linear-gradient(45deg,#5e5ce6 0 14px,#ffd60a 14px 28px,#ff375f 28px 42px)';
      });
      const shoot = async (mode: string): Promise<{ top: Buffer; middle: Buffer; bottom: Buffer }> => {
        await mount(view(rows(), `renderer="${renderer}" edge-effect="${mode}"`));
        await scrollTo(200);
        if (mode !== 'none') {
          await bandAt('top', 1);
          await bandAt('bottom', 1);
        }
        await frames(10);
        const clip = (y: number, height: number) => ({ x: 0, y, width: 280, height });
        return {
          top: await page.screenshot({ clip: clip(0, 40) }),
          middle: await page.screenshot({ clip: clip(70, 60) }),
          bottom: await page.screenshot({ clip: clip(160, 40) }),
        };
      };
      const none = await shoot('none');
      const shown = await shoot(effect);
      if (effect === 'hard' || draws) {
        expect(await changedShare(none.top, shown.top)).toBeGreaterThan(0.05);
        expect(await changedShare(none.bottom, shown.bottom)).toBeGreaterThan(0.05);
      }
      expect(shown.middle.equals(none.middle)).toBe(true);
    });
  }
}

test('S-10 automatic is soft on iOS and hard on macOS', async () => {
  for (const [platform, style] of [['ios', 'soft'], ['macos', 'hard']] as const) {
    await mount(view(rows(), `platform="${platform}" edge-effect="automatic"`));
    expect((await describeBand('bottom')).style).toBe(style);
  }
  // The default is automatic.
  await mount(view(rows(), 'platform="macos"'));
  expect((await describeBand('bottom')).style).toBe('hard');
  expect(await page.evaluate(() => document.querySelector('glass-scroll-view')!.getAttribute('edge-effect'))).toBe('automatic');
});

test('S-10 the band is 48px deep and --glass-scroll-view-edge-size changes it', async () => {
  await mount(view(rows()));
  const depth = () => page.evaluate(() => document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.edge.bottom')!.getBoundingClientRect().height);
  expect(await depth()).toBe(48);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.style.setProperty('--glass-scroll-view-edge-size', '20px'));
  expect(await depth()).toBe(20);
});

/** The modes S-11 sets: `transparency` and `contrast` are global settings. */
async function setModes(modes: { transparency?: 'reduced'; contrast?: 'more' }): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassScrollView.configure(m);
    await (document.querySelector('glass-scroll-view') as View).updateComplete;
  }, modes);
  if (modes.transparency) await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(reduced-transparency)'));
  if (modes.contrast) await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(more-contrast)'));
}

for (const renderer of RENDERERS) {
  for (const effect of ['soft', 'hard'] as const) {
    test(`S-11 Reduce Transparency: one near-solid band (${effect}, ${renderer})`, async () => {
      await mountMiddle(`edge-effect="${effect}"`, renderer);
      await setModes({ transparency: 'reduced' });
      const band = await describeBand('top');
      expect(band.before.display).toBe('block');
      expect(band.before.blur).toBe('blur(30px)');
      expectColour(band.before.fill, [255, 255, 255, 0.86]);
      // Soft fades the near-solid band out toward the content; hard stays solid. The blur steps are gone.
      if (effect === 'soft') {
        expect(band.before.mask).toContain('linear-gradient');
        expect(band.layers.every((layer) => layer.display === 'none')).toBe(true);
      } else {
        expect(band.before.mask).toBe('none');
        expect(band.line.width).toBe('1px');
      }
    });

    test(`S-11 Increase Contrast: a strong line on the inner side (${effect}, ${renderer})`, async () => {
      await mountMiddle(`edge-effect="${effect}"`, renderer);
      await setModes({ contrast: 'more' });
      for (const edge of ['top', 'bottom']) {
        const band = await describeBand(edge);
        expect(band.line.width).toBe('2px');
        expectColour(band.line.colour, [0, 0, 0, 1]);
      }
      // The blur layers of soft stay; the hard fill stays.
      expect((await describeBand('top')).layers.length).toBe(effect === 'soft' ? 5 : 0);
    });

    test(`S-11 both together: near-solid and a strong line (${effect}, ${renderer})`, async () => {
      await mountMiddle(`edge-effect="${effect}"`, renderer);
      await setModes({ transparency: 'reduced', contrast: 'more' });
      const band = await describeBand('top');
      expect(band.before.blur).toBe('blur(30px)');
      expect(band.line.width).toBe('2px');
      expectColour(band.line.colour, [0, 0, 0, 1]);
    });
  }
}

test('S-11 the preference media queries do the same as the settings', async () => {
  await mountMiddle('edge-effect="hard"', 'css');
  await page.emulateMedia({ contrast: 'more' });
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(more-contrast)'));
  expect((await describeBand('top')).line.width).toBe('2px');
});

test('S-13 forced colours: no blur layers, no fill, a CanvasText line (Chromium)', async () => {
  if (engineName !== 'chromium') return;
  for (const effect of ['soft', 'hard']) {
    await mountMiddle(`edge-effect="${effect}"`, 'css');
    await page.emulateMedia({ forcedColors: 'active' });
    const band = await describeBand('top');
    expect(band.layers.every((layer) => layer.display === 'none')).toBe(true);
    expect(band.before.display).toBe('none');
    expect(band.line.width).toBe('1px');
    const canvasText = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'CanvasText';
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    expect(band.line.colour).toBe(canvasText);
    await page.emulateMedia({ forcedColors: 'none' });
  }
});

test('S-14 light and dark: the hard fill and stroke follow the colour scheme', async () => {
  await mountMiddle('edge-effect="hard"', 'css');
  let band = await describeBand('top');
  expectColour(band.before.fill, [255, 255, 255, 0.85]);
  expectColour(band.line.colour, [0, 0, 0, 0.05]);
  await page.emulateMedia({ colorScheme: 'dark' });
  band = await describeBand('top');
  expectColour(band.before.fill, [0, 0, 0, 0.55]);
  expectColour(band.line.colour, [0, 0, 0, 0.1]);
  // Reduce Transparency in dark: the dark near-solid tint.
  await setModes({ transparency: 'reduced' });
  expectColour((await describeBand('top')).before.fill, [24, 24, 28, 0.88]);
});

test('S-15 a WebGL glass surface inside the view follows the content when it scrolls (Chromium)', async () => {
  if (engineName !== 'chromium') return;
  await page.evaluate(() => window.glassScrollView.useWebgl('rgb(255, 150, 20)'));
  await mount(view(`<div style="block-size:60px"></div><glass-surface renderer="webgl" style="display:block;block-size:80px"></glass-surface>${rows()}`));
  const sample = () =>
    page.evaluate(async () => {
      const surface = document.querySelector('glass-surface')!;
      const api = window.glassScrollView;
      // Drawn by WebGL, and a few frames after (at most 600 frames: a surface that never draws must fail, not hang).
      const mode = await new Promise<string>((resolve) => {
        let frames = 0;
        let waited = 0;
        const step = () => {
          waited++;
          if (api.getWebglSurfaceMode(surface) === 'gl' && ++frames > 5) resolve('gl');
          else if (waited > 600) resolve(String(api.getWebglSurfaceMode(surface)));
          else requestAnimationFrame(step);
        };
        step();
      });
      const canvas = api.getWebglSurfaceCanvas(surface)!;
      const a = canvas.getBoundingClientRect();
      const b = surface.getBoundingClientRect();
      return { mode, dTop: a.top - b.top, dLeft: a.left - b.left, top: b.top };
    });
  const before = await sample();
  expect(before.mode).toBe('gl');
  await scrollTo(40);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollTop === 40);
  const after = await sample();
  expect(after.mode).toBe('gl');
  expect(Math.round(before.top - after.top)).toBe(40);
  expect(Math.abs(after.dTop)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.dLeft)).toBeLessThanOrEqual(1);
});

// ---------------------------------------------------------------------------------------------------------------------
// The `edges` setting

test('S-26 edges: top and bottom by default; leading, trailing and all are opt-in; bad values fall back', async () => {
  const bands = () =>
    page.evaluate(() => [...document.querySelector('glass-scroll-view')!.shadowRoot!.querySelectorAll('.edge')].map((node) => node.getAttribute('part')));
  await mount(view(WIDE));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
  // A wide view scrolled to the middle: the side states are set, and still no side band.
  await scrollTo(100, 300);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start):state(overflow-end)'));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
  await bandAt('top', 1);

  await mount(view(WIDE, 'edges="all"'));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom', 'edge edge-leading', 'edge edge-trailing']);
  await mount(view(WIDE, 'edges="leading"'));
  expect(await bands()).toEqual(['edge edge-leading']);
  await mount(view(WIDE, 'edges="Trailing   TOP"'));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-trailing']);
  // Unknown tokens are ignored; nothing valid, or empty, is the default.
  await mount(view(WIDE, 'edges="diagonal sideways"'));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
  await mount(view(WIDE, 'edges=""'));
  expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
  await mount(view(WIDE, 'edges="diagonal bottom"'));
  expect(await bands()).toEqual(['edge edge-bottom']);
  // The property changes the bands at once, and reflects.
  await page.evaluate(async () => {
    const el = document.querySelector('glass-scroll-view') as View;
    el.edges = 'all';
    await el.updateComplete;
  });
  expect((await bands()).length).toBe(4);
  expect(await page.evaluate(() => document.querySelector('glass-scroll-view')!.getAttribute('edges'))).toBe('all');
});

test('S-26d edges removed (the attribute, or null or undefined from a framework binding) is the default, and the view keeps updating', async () => {
  const bands = () =>
    page.evaluate(() => [...document.querySelector('glass-scroll-view')!.shadowRoot!.querySelectorAll('.edge')].map((node) => node.getAttribute('part')));
  const errors: string[] = [];
  const onError = (error: Error): void => void errors.push(error.message);
  page.on('pageerror', onError);
  try {
    await mount(view(WIDE, 'edges="leading"'));
    await page.evaluate(async () => {
      const el = document.querySelector('glass-scroll-view') as View;
      el.removeAttribute('edges');
      await el.updateComplete.catch(() => {});
    });
    expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
    for (const value of [null, undefined]) {
      await page.evaluate(async (empty) => {
        const el = document.querySelector('glass-scroll-view') as View;
        el.edges = 'leading';
        await el.updateComplete;
        (el as unknown as { edges: unknown }).edges = empty === 'null' ? null : undefined;
        await el.updateComplete.catch(() => {});
      }, String(value));
      expect(await bands()).toEqual(['edge edge-top', 'edge edge-bottom']);
    }
    // Not stuck on its last render.
    await page.evaluate(async () => {
      const el = document.querySelector('glass-scroll-view') as View;
      el.edges = 'all';
      await el.updateComplete;
    });
    expect((await bands()).length).toBe(4);
    expect(errors).toEqual([]);
  } finally {
    page.off('pageerror', onError);
  }
});

test('S-26b edges in right-to-left text: leading is the right side', async () => {
  await mount(view(WIDE, 'dir="rtl" edges="leading"'));
  await scrollTo(0, -300);
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.matches(':state(overflow-start)'));
  await bandAt('leading', 1);
  const placement = await page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    const band = el.shadowRoot!.querySelector('.edge.leading')!.getBoundingClientRect();
    const host = el.getBoundingClientRect();
    return { right: Math.round(host.right - band.right), left: Math.round(band.left - host.left) };
  });
  expect(placement.right).toBe(0);
  expect(placement.left).toBeGreaterThan(200);
  // The same view in left-to-right text puts it on the left.
  await mount(view(WIDE, 'edges="leading"'));
  await scrollTo(0, 300);
  await bandAt('leading', 1);
  expect(
    await page.evaluate(() => {
      const el = document.querySelector('glass-scroll-view')!;
      return Math.round(el.shadowRoot!.querySelector('.edge.leading')!.getBoundingClientRect().left - el.getBoundingClientRect().left);
    }),
  ).toBe(0);
});

test('S-26c settings set as properties before the element is defined are kept', async () => {
  const result = await page.evaluate(async (markup) => {
    document.body.innerHTML = markup;
    const el = document.querySelector('glass-scroll-view') as View;
    // Not defined yet: these are plain own properties.
    el.edgeEffect = 'hard';
    el.edges = 'all';
    el.scrollbar = 'hidden';
    window.glassScrollView.defineAll();
    await el.updateComplete;
    return {
      attributes: [el.getAttribute('edge-effect'), el.getAttribute('edges'), el.getAttribute('scrollbar')],
      bands: el.shadowRoot!.querySelectorAll('.edge').length,
      style: el.shadowRoot!.querySelector('.edges')!.getAttribute('data-style'),
    };
  }, view(rows()));
  expect(result).toEqual({ attributes: ['hard', 'all', 'hidden'], bands: 4, style: 'hard' });
});

// ---------------------------------------------------------------------------------------------------------------------
// The scrollbar setting

for (const renderer of RENDERERS) {
  test(`S-27 scrollbar: auto, thin and hidden in the ${renderer} tier`, async () => {
    await prepare(renderer);
    const read = (setting: string) =>
      page.evaluate((s) => {
        const el = document.querySelector('glass-scroll-view')!;
        const style = getComputedStyle(el);
        const pseudo = getComputedStyle(el, '::-webkit-scrollbar');
        // Firefox in headless Linux has overlay bars and reports `none` for every element, also a plain one set to `auto`.
        const plain = document.createElement('div');
        plain.style.cssText = 'overflow:auto;scrollbar-width:auto';
        document.body.append(plain);
        const baseline = getComputedStyle(plain).getPropertyValue('scrollbar-width');
        plain.remove();
        return {
          baseline,
          attribute: el.getAttribute('scrollbar'),
          setting: s,
          width: style.getPropertyValue('scrollbar-width'),
          colour: style.getPropertyValue('scrollbar-color'),
          supportsColour: CSS.supports('scrollbar-color', 'red blue'),
          supportsWidth: CSS.supports('scrollbar-width', 'thin'),
          webkitWidth: pseudo.width,
          webkitDisplay: pseudo.display,
        };
      }, setting);
    const results: Record<string, Awaited<ReturnType<typeof read>>> = {};
    for (const setting of ['auto', 'thin', 'hidden']) {
      await mount(view(rows(), `renderer="${renderer}" scrollbar="${setting}"`));
      results[setting] = await read(setting);
    }
    const sample = results.thin!;
    if (sample.supportsColour) {
      expect(results.auto!.colour).toBe('auto');
      expect(results.thin!.colour).not.toBe('auto');
      expect(numbers(results.thin!.colour).length).toBeGreaterThanOrEqual(8); // two colours: thumb and a transparent track
      if (sample.baseline === 'auto') {
        expect(results.auto!.width).toBe('auto');
        expect(results.thin!.width).toBe('thin');
        expect(results.hidden!.width).toBe('none');
      }
    } else {
      // No scrollbar-color (older Safari): the WebKit scrollbar is styled: 8px wide, hidden gone, auto untouched.
      expect(results.thin!.webkitWidth).toBe('8px');
      expect(results.hidden!.webkitDisplay).toBe('none');
      expect(results.auto!.webkitWidth).not.toBe('8px');
    }
    // The default is thin.
    await mount(view(rows()));
    expect(await page.evaluate(() => document.querySelector('glass-scroll-view')!.getAttribute('scrollbar'))).toBe('thin');
  });
}

test('S-27b a hidden scrollbar still scrolls by keyboard and wheel, and is still a tab stop', async () => {
  await mount(`<button id="a">before</button>${view(rows(), 'scrollbar="hidden"')}`);
  await hasTabindex(true);
  await page.evaluate(() => document.getElementById('a')!.focus());
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.localName)).toBe('glass-scroll-view');
  await page.keyboard.press('PageDown');
  await page.waitForFunction(() => document.querySelector('glass-scroll-view')!.scrollTop > 0);
  const before = await scrollTop();
  await page.locator('glass-scroll-view').hover();
  await page.mouse.wheel(0, 90);
  await page.waitForFunction((from) => document.querySelector('glass-scroll-view')!.scrollTop > from, before);
  // No bar is taking space: the content box is the whole width.
  expect(await page.evaluate(() => document.querySelector('glass-scroll-view')!.clientWidth)).toBe(300);
});

// The `scrollbar-color: auto` rule in forced colours is not tested: Chromium computes `auto` there whatever the author
// sets (the system colours win), so no assertion on it can fail. The rule stays in the styles as the intent.
test('S-27c forced colours: the thin bar stays thin and a hidden bar stays hidden (Chromium)', async () => {
  if (engineName !== 'chromium') return;
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(view(rows(), 'scrollbar="thin"'));
  const width = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-scroll-view')!).getPropertyValue('scrollbar-width'));
  expect(await width()).toBe('thin');
  await mount(view(rows(), 'scrollbar="hidden"'));
  expect(await width()).toBe('none');
});

// ---------------------------------------------------------------------------------------------------------------------
// The iOS bounce

/** Starts a recorder of the largest displacement of the content on both axes, in px, in the direction of the bounce. */
function recordBounce(): Promise<void> {
  return page.evaluate(() => {
    const el = document.querySelector('glass-scroll-view')!;
    const content = el.shadowRoot!.querySelector('.content') as HTMLElement;
    const record = { maxX: 0, maxY: 0, minX: 0, minY: 0, scrolls: 0 };
    (window as unknown as { bounce: typeof record }).bounce = record;
    el.addEventListener('scroll', () => record.scrolls++);
    const step = () => {
      const parts = getComputedStyle(content).translate.split(' ');
      const x = parts[0] === 'none' ? 0 : parseFloat(parts[0]!);
      const y = parts[1] ? parseFloat(parts[1]) : 0;
      record.maxX = Math.max(record.maxX, x);
      record.minX = Math.min(record.minX, x);
      record.maxY = Math.max(record.maxY, y);
      record.minY = Math.min(record.minY, y);
      requestAnimationFrame(step);
    };
    step();
  });
}

const bounce = () =>
  page.evaluate(() => (window as unknown as { bounce: { maxX: number; maxY: number; minX: number; minY: number; scrolls: number } }).bounce);

const contentOffset = (): Promise<[number, number]> =>
  page.evaluate(() => {
    const content = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content') as HTMLElement;
    const parts = getComputedStyle(content).translate.split(' ');
    return [parts[0] === 'none' ? 0 : parseFloat(parts[0]!), parts[1] ? parseFloat(parts[1]) : 0] as [number, number];
  });

/** Waits until the content is back at rest. */
const atRest = () =>
  page.waitForFunction(() => {
    const content = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.content') as HTMLElement;
    const translate = getComputedStyle(content).translate;
    return translate === 'none' || /^0(px)?( 0(px)?)?$/.test(translate);
  });

/** The wheel at the middle of the view. */
async function wheelOver(dx: number, dy: number): Promise<void> {
  await page.locator('glass-scroll-view').hover();
  await page.mouse.wheel(dx, dy);
}

test('S-16 scrolling="ios": a wheel past the top rubber-bands the content and it springs back; browser mode does not', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  await recordBounce();
  await wheelOver(0, -120);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxY: number } }).bounce.maxY > 0);
  await atRest();
  expect((await bounce()).maxY).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.style.overscrollBehavior)).toBe('none');

  await mount(view(rows()));
  await recordBounce();
  await wheelOver(0, -120);
  await frames(30);
  expect((await bounce()).maxY).toBe(0);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-scroll-view')!).overscrollBehaviorY)).toBe('auto');
});

test('S-16b the bounce also runs on the sides, and follows the setting from configure() and from a glass-config area', async () => {
  // The side axis: a wheel to the left at the start edge of wide content.
  await mount(view(WIDE, 'scrolling="ios"'));
  await recordBounce();
  await wheelOver(-120, 0);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxX: number } }).bounce.maxX > 0);
  await atRest();
  expect((await bounce()).maxX).toBeGreaterThan(0);

  // configure(): global.
  await mount(view(rows()));
  await page.evaluate(() => window.glassScrollView.configure({ scrolling: 'ios' }));
  await recordBounce();
  await wheelOver(0, -120);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxY: number } }).bounce.maxY > 0);
  await atRest();
  await page.evaluate(() => window.glassScrollView.resetConfig());

  // The area: a glass-config around the view.
  await mount(`<glass-config scrolling="ios">${view(rows())}</glass-config>`);
  await recordBounce();
  await wheelOver(0, -120);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxY: number } }).bounce.maxY > 0);
  await atRest();
});

test('S-16c going back to browser mode puts the old overscroll-behavior back', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.style.overscrollBehavior)).toBe('none');
  await page.evaluate(async () => {
    const el = document.querySelector('glass-scroll-view') as View;
    el.setAttribute('scrolling', 'browser');
    await el.updateComplete;
  });
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('glass-scroll-view')!.style.overscrollBehavior)).toBe('');
});

test('S-17 the bounce fires no extra scroll events and leaves scrollTop at 0', async () => {
  await mount(view(rows(), 'scrolling="ios"'));
  await recordBounce();
  await wheelOver(0, -120);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxY: number } }).bounce.maxY > 0);
  await atRest();
  await frames(5);
  expect((await bounce()).scrolls).toBe(0);
  expect(await scrollTop()).toBe(0);
});

test('S-18 an axis the app set to overflow hidden never bounces', async () => {
  await mount(view(WIDE, 'scrolling="ios"').replace('style="', 'style="overflow-x:hidden;'));
  await recordBounce();
  await wheelOver(-120, 0);
  await frames(30);
  expect((await bounce()).maxX).toBe(0);
  // The other axis still bounces.
  await wheelOver(0, -120);
  await page.waitForFunction(() => (window as unknown as { bounce: { maxY: number } }).bounce.maxY > 0);
});

for (const where of ['child', 'capture ancestor', 'bubble ancestor']) {
  test(`S-19 preventDefault in a ${where} stops the bounce`, async () => {
    await mount(view(`<div id="c">${rows()}</div>`, 'scrolling="ios"'));
    await page.evaluate((who) => {
      const stop = (event: Event) => event.preventDefault();
      if (who === 'child') document.getElementById('c')!.addEventListener('wheel', stop, { passive: false });
      else if (who === 'capture ancestor') document.body.addEventListener('wheel', stop, { passive: false, capture: true });
      else document.body.addEventListener('wheel', stop, { passive: false });
    }, where);
    await recordBounce();
    await wheelOver(0, -120);
    await frames(30);
    expect((await bounce()).maxY).toBe(0);
    expect(await contentOffset()).toEqual([0, 0]);
  });
}

test('S-21 Reduce Motion: no wheel bounce, and the band change is a fade of the opacity only', async () => {
  const fade = () =>
    page.evaluate(() => {
      const layer = document.querySelector('glass-scroll-view')!.shadowRoot!.querySelector('.edge.bottom i')!;
      const style = getComputedStyle(layer);
      return { property: style.transitionProperty, duration: style.transitionDuration };
    });
  await mount(view(rows(), 'scrolling="ios"'));
  const full = await fade();
  expect(full.property).toBe('opacity');
  await mount(view(rows(), 'scrolling="ios" motion="reduced"'));
  await recordBounce();
  await wheelOver(0, -120);
  await frames(30);
  expect((await bounce()).maxY).toBe(0);
  const reduced = await fade();
  expect(reduced.property).toBe('opacity');
  expect(reduced.duration).not.toBe(full.duration);
  expect(parseFloat(reduced.duration)).toBeGreaterThan(0);
  // The OS preference does the same as the attribute.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(view(rows(), 'scrolling="ios"'));
  await recordBounce();
  await wheelOver(0, -120);
  await frames(30);
  expect((await bounce()).maxY).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // None: the band changes at once.
  await mount(view(rows(), 'motion="none"'));
  expect(parseFloat((await fade()).duration)).toBe(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Same task, live changes

test('S-20 scrollTop, scrollIntoView and edgeEffect = none in the task of append() work like on a div', async () => {
  const result = await page.evaluate(async (markup) => {
    window.glassScrollView.defineAll();
    const holder = document.createElement('div');
    holder.innerHTML = markup;
    const el = holder.firstElementChild as View;
    el.edgeEffect = 'none';
    document.body.append(el);
    el.scrollTop = 500;
    const afterTop = el.scrollTop;
    (el.children[39] as HTMLElement).scrollIntoView({ block: 'end' });
    const afterInto = el.scrollTop;
    // The first frame after append: no band was ever drawn.
    const bandsInFirstFrame = await new Promise<number>((resolve) =>
      requestAnimationFrame(() => resolve(el.shadowRoot!.querySelectorAll('.edge').length)),
    );
    await el.updateComplete;
    return { afterTop, afterInto, bandsInFirstFrame, later: el.scrollTop, edgeEffect: el.getAttribute('edge-effect') };
  }, view(rows()));
  expect(result.afterTop).toBe(500);
  expect(result.afterInto).toBe(1000);
  expect(result.bandsInFirstFrame).toBe(0);
  expect(result.later).toBe(1000);
  expect(result.edgeEffect).toBe('none');
});

test('S-22 switching the renderer and the effect while scrolled keeps the position and the bands', async () => {
  await prepare('webgl');
  await mount(view(rows()));
  await scrollTo(400);
  await bandAt('top', 1);
  await bandAt('bottom', 1);
  const set = (name: string, value: string) =>
    page.evaluate(
      async ([n, v]) => {
        const el = document.querySelector('glass-scroll-view') as View;
        el.setAttribute(n!, v!);
        await el.updateComplete;
      },
      [name, value] as const,
    );
  for (const [name, value] of [['renderer', 'webgl'], ['renderer', 'css'], ['edge-effect', 'hard'], ['edge-effect', 'soft'], ['renderer', 'svg']] as const) {
    await set(name, value);
    expect(await scrollTop()).toBe(400);
    await bandAt('top', 1);
    await bandAt('bottom', 1);
  }
  await set('edge-effect', 'hard');
  expect((await describeBand('top')).style).toBe('hard');
});

// ---------------------------------------------------------------------------------------------------------------------
// Accessibility, naming, role

test('S-23 axe: an overflowing named view, and a view that fits, have no violations', async () => {
  const violations = async () => {
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'scroll view test';
    });
    const results = await new AxeBuilder({ page }).analyze();
    return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  };
  await mount(`<main><h1>Inbox</h1>${view(rows())}</main>`);
  await hasTabindex(true);
  expect(await violations()).toEqual([]);
  await mount(`<main><h1>Inbox</h1>${view(rows(2))}</main>`);
  await frames(3);
  expect(await violations()).toEqual([]);
});

test('S-23b a view that becomes focusable without a name warns once', async () => {
  await mount(`<glass-scroll-view id="v" platform="ios" style="block-size:200px;inline-size:300px">${rows()}</glass-scroll-view>`);
  await hasTabindex(true);
  const mine = () => warnings.filter((text) => text.includes('<glass-scroll-view>'));
  expect(mine().length).toBe(1);
  // Shrinks and grows again: still one warning for this element.
  await page.evaluate((markup) => {
    document.querySelector('glass-scroll-view')!.innerHTML = markup;
  }, rows(2));
  await hasTabindex(false);
  await page.evaluate((markup) => {
    document.querySelector('glass-scroll-view')!.innerHTML = markup;
  }, rows());
  await hasTabindex(true);
  expect(mine().length).toBe(1);
  // A named view does not warn.
  warnings.length = 0;
  await mount(view(rows()));
  await hasTabindex(true);
  expect(mine().length).toBe(0);
});

test('S-24 the role is group while the view has a name, and the app role wins', async () => {
  const role = (selector: string) => page.evaluate((s) => (document.querySelector(s) as unknown as { internals: ElementInternals }).internals.role, selector);
  await mount(
    `<glass-scroll-view id="named" aria-label="Inbox" style="block-size:100px">${rows(2)}</glass-scroll-view>` +
      `<glass-scroll-view id="by" aria-labelledby="h" style="block-size:100px">${rows(2)}</glass-scroll-view><h2 id="h">Heading</h2>` +
      `<glass-scroll-view id="plain" style="block-size:100px">${rows(2)}</glass-scroll-view>` +
      `<glass-scroll-view id="own" role="region" aria-label="Own" style="block-size:100px">${rows(2)}</glass-scroll-view>`,
  );
  expect(await role('#named')).toBe('group');
  expect(await role('#by')).toBe('group');
  expect(await role('#plain')).toBe(null);
  // The name arriving later gives the role, and removing it takes the role away.
  await page.evaluate(async () => {
    const el = document.getElementById('plain') as View;
    el.setAttribute('aria-label', 'Later');
    await el.updateComplete;
  });
  expect(await role('#plain')).toBe('group');
  await page.evaluate(async () => {
    const el = document.getElementById('plain') as View;
    el.removeAttribute('aria-label');
    await el.updateComplete;
  });
  expect(await role('#plain')).toBe(null);
  // The attribute of the app is the role the browser uses.
  expect(await page.getByRole('region', { name: 'Own' }).count()).toBe(1);
  if (engineName === 'chromium') {
    const session = await context.newCDPSession(page);
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string } }[] };
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Inbox').length).toBe(1);
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Heading').length).toBe(1);
  }
});

test('S-25 importing defines nothing; a new element has no attribute, no role and no tabindex', async () => {
  // The fixture is loaded, nothing is defined yet.
  expect(await page.evaluate(() => customElements.get('glass-scroll-view'))).toBeUndefined();
  expect(await page.evaluate(() => document.body.children.length + document.querySelectorAll('style, link').length)).toBe(0);
  const fresh = await page.evaluate(() => {
    window.glassScrollView.defineAll();
    const el = document.createElement('glass-scroll-view') as unknown as View & { internals: ElementInternals };
    return { attributes: el.getAttributeNames(), role: el.internals.role, hasShadow: el.shadowRoot !== null, scroll: el.scroll === Element.prototype.scroll };
  });
  expect(fresh).toEqual({ attributes: [], role: null, hasShadow: false, scroll: true });
});

// ---------------------------------------------------------------------------------------------------------------------
// scrollend where the browser has none

test('S-28 a browser without scrollend gets one event 100 ms after the scrolling went quiet', async () => {
  const result = await page.evaluate(async (markup) => {
    // The window has no `onscrollend`, and the real events never reach the element: what a browser without scrollend does.
    for (let target: object | null = window; target; target = Object.getPrototypeOf(target)) {
      if (Object.getOwnPropertyDescriptor(target, 'onscrollend')) delete (target as Record<string, unknown>).onscrollend;
    }
    window.addEventListener('scrollend', (event) => event.isTrusted && event.stopImmediatePropagation(), true);
    window.glassScrollView.defineAll();
    document.body.innerHTML = markup;
    const el = document.querySelector('glass-scroll-view') as View;
    await el.updateComplete;
    const log: { trusted: boolean; since: number }[] = [];
    let lastScroll = 0;
    el.addEventListener('scroll', () => (lastScroll = performance.now()));
    el.addEventListener('scrollend', (event) => log.push({ trusted: event.isTrusted, since: performance.now() - lastScroll }));
    // Three scroll events in one task are one scrolling (a loaded machine can space real ones further apart than 100 ms).
    for (let i = 0; i < 3; i++) el.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => setTimeout(resolve, 600));
    const burst = [...log];
    // A real scroll gets its event too.
    el.scrollTop = 150;
    const deadline = performance.now() + 5000;
    while (log.length < 2 && performance.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
    return { hasHandler: 'onscrollend' in window, burst, log };
  }, view(rows()));
  expect(result.hasHandler).toBe(false);
  expect(result.burst.length).toBe(1);
  expect(result.burst[0]!.trusted).toBe(false);
  expect(result.burst[0]!.since).toBeGreaterThanOrEqual(90);
  expect(result.log.length).toBe(2);
  expect(result.log[1]!.trusted).toBe(false);
});

test('S-28b with native scrollend there is exactly one event and it is the browser', async () => {
  await mount(view(rows()));
  const result = await page.evaluate(async () => {
    const el = document.querySelector('glass-scroll-view') as View;
    const log: boolean[] = [];
    el.addEventListener('scrollend', (event) => log.push(event.isTrusted));
    el.scrollTop = 100;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { native: 'onscrollend' in window, log };
  });
  // WebKit builds that have no scrollend get the fill-in (untrusted); the others never do.
  expect(result.log.length).toBe(1);
  expect(result.log[0]).toBe(result.native);
});
