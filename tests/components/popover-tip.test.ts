// glass-popover-tip (S09): the TipKit layout, the close button (click, real tap, a cancelled click), the native toggle
// events, empty slots, staying a popover in compact width, the dialog name, forced colours, RTL and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
// Each test gets a fresh page and context.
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
      lib: { entry: fileURLToPath(new URL('./popover-tip-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
const runTest = (name: string, run: () => Promise<void>, options: BrowserContextOptions = {}): void => {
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

const test = Object.assign(runTest, {
  /** Like `test`, but the test is skipped when `skip` is true. */
  skipIf:
    (skip: boolean) =>
    (name: string, run: () => Promise<void>, options: BrowserContextOptions = {}): void => {
      if (skip) bunTest.skip(name, () => {});
      else runTest(name, run, options);
    },
});

type Tip = HTMLElement & { placement: string; closeLabel: string | null; presentation: string; updateComplete: Promise<unknown> };

/** Defines the elements and puts markup on the page. Waits for every tip to render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassPopoverTip.defineAll();
    // Page-level rules of axe: a title and a language.
    document.title = 'Tip';
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;
    await Promise.all([...document.querySelectorAll('glass-popover-tip, glass-button')].map((element) => (element as Tip).updateComplete));
  }, markup);
}

interface TipOptions {
  /** Attributes of the tip. */
  attributes?: string;
  icon?: boolean;
  title?: boolean;
  actions?: boolean;
  invoker?: string;
}

/** An invoker at a place, and a tip with an icon, a title, a message and an action. */
function tipMarkup(options: TipOptions = {}): string {
  const { attributes = '', icon = true, title = true, actions = true, invoker = 'left: 400px; top: 300px' } = options;
  return `<div id="ancestor" style="position:relative;block-size:900px;inline-size:1000px">
    <button id="inv" style="position:absolute;${invoker}" commandfor="t" command="toggle-popover">Open</button>
    <glass-popover-tip id="t" ${attributes}>
      ${icon ? '<span slot="icon" id="ic" style="display:block;inline-size:24px;block-size:24px">i</span>' : ''}
      ${title ? '<span slot="title" id="ti">Try the new search</span>' : ''}
      Search all your albums at once.
      ${actions ? '<glass-button slot="actions" id="act" variant="borderless">Learn more</glass-button>' : ''}
    </glass-popover-tip>
    <button id="outside" style="position:absolute;left:10px;top:10px">Outside</button>
  </div>`;
}

/** Waits until the tip is open and finished its entry motion and its arrow stopped changing. */
async function settled(): Promise<void> {
  await page.waitForFunction(() => document.getElementById('t')!.matches(':popover-open'));
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const tip = document.getElementById('t') as Tip;
        const read = () => JSON.stringify((tip.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: unknown })?.tail ?? null);
        let last = '';
        let stable = 0;
        const step = () => {
          const now = read();
          stable = now === last && tip.getAnimations().length === 0 ? stable + 1 : 0;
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

const isOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('t')!.matches(':popover-open'));

/** The box of an element in the shadow root of `#t` (`#t .dismiss`), or of an element of the page (`#ic`). */
function box(selector: string): Promise<{ left: number; top: number; right: number; bottom: number; width: number; height: number }> {
  return page.evaluate((s) => {
    const [hostSelector, ...rest] = s.split(' ');
    const host = document.querySelector(hostSelector!)!;
    const r = (rest.length ? host.shadowRoot!.querySelector(rest.join(' '))! : host).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, selector);
}

const display = (selector: string): Promise<string> =>
  page.evaluate((s) => getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector(s)!).display, selector);

// Layout

test('layout: icon at the inline start, title over the message, small close button at the inline end, actions below a separator', async () => {
  await mount(tipMarkup());
  await openByClick();
  const icon = await box('#t .icon');
  const text = await box('#t .text');
  const close = await box('#t .dismiss');
  const separator = await box('#t .separator');
  const actions = await box('#t .actions');
  expect(icon.right).toBeLessThanOrEqual(text.left);
  expect(text.right).toBeLessThanOrEqual(close.left + 1);
  expect(close.top).toBeLessThan(text.bottom);
  expect(separator.top).toBeGreaterThanOrEqual(text.bottom);
  expect(separator.height).toBeGreaterThan(0);
  expect(actions.top).toBeGreaterThanOrEqual(separator.bottom);
  const style = await page.evaluate(() => {
    const root = document.getElementById('t')!.shadowRoot!;
    const title = getComputedStyle(root.querySelector('.title')!);
    const message = getComputedStyle(root.querySelector('.message')!);
    const icon = getComputedStyle(root.querySelector('.icon')!);
    return { weight: Number(title.fontWeight), titleColor: title.color, messageColor: message.color, iconColor: icon.color };
  });
  expect(style.weight).toBeGreaterThanOrEqual(590);
  // The message is grey (the secondary label colour), the title is not.
  expect(style.messageColor).not.toBe(style.titleColor);
  expect(style.iconColor).not.toBe(style.titleColor);
});

test('the tip has an arrow, a thick glass surface and is a popover (not a sheet)', async () => {
  await mount(tipMarkup());
  await openByClick();
  const facts = await page.evaluate(() => {
    const tip = document.getElementById('t') as Tip;
    const surface = tip.shadowRoot!.querySelector('glass-surface') as HTMLElement & { tail?: { side: string } | null; glassLevel?: string };
    return { side: surface.tail?.side ?? null, level: surface.glassLevel, presentation: tip.presentation };
  });
  expect(facts).toEqual({ side: 'top', level: 'thick', presentation: 'popover' });
});

test('a tip stays a popover in compact width: no sheet, no grabber, the arrow stays', async () => {
  await mount(tipMarkup({ invoker: 'left: 100px; top: 300px' }));
  await openByClick();
  const facts = await page.evaluate(() => {
    const tip = document.getElementById('t') as Tip;
    return {
      presentation: tip.presentation,
      attribute: tip.getAttribute('data-glass-presentation'),
      grabber: tip.shadowRoot!.querySelector('.grabber'),
      sheetClose: tip.shadowRoot!.querySelector('.close'),
      side: (tip.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: { side: string } | null }).tail?.side ?? null,
    };
  });
  expect(facts).toEqual({ presentation: 'popover', attribute: 'popover', grabber: null, sheetClose: null, side: 'top' });
}, { viewport: { width: 400, height: 700 } });

// Empty slots

test('empty icon and actions slots collapse: no icon box, no separator, no actions row', async () => {
  await mount(tipMarkup({ icon: false, actions: false }));
  await openByClick();
  expect(await display('.icon')).toBe('none');
  expect(await display('.separator')).toBe('none');
  expect(await display('.actions')).toBe('none');
  // The text starts at the padding edge, as if there were no icon.
  const body = await box('#t .tip');
  const text = await box('#t .text');
  const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.tip')!).paddingLeft));
  expect(Math.abs(text.left - body.left - padding)).toBeLessThan(1);
});

test('filled icon and actions slots are shown', async () => {
  await mount(tipMarkup());
  await openByClick();
  expect(await display('.icon')).not.toBe('none');
  expect(await display('.separator')).not.toBe('none');
  expect(await display('.actions')).not.toBe('none');
});

test('a title only tip (no message, no icon, no actions) renders the title and the close button', async () => {
  await mount(`<button id="inv" commandfor="t" command="toggle-popover">Open</button><glass-popover-tip id="t"><span slot="title">Only a title</span></glass-popover-tip>`);
  await openByClick();
  expect((await box('#t .title')).height).toBeGreaterThan(0);
  expect((await box('#t .dismiss')).height).toBeGreaterThan(0);
  expect(await display('.icon')).toBe('none');
  expect(await display('.actions')).toBe('none');
});

// The close button

test('the X closes the tip by click', async () => {
  await mount(tipMarkup());
  await openByClick();
  await page.click('#t .dismiss');
  await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
});

test('the X closes the tip by a real touch tap', async () => {
  await mount(tipMarkup());
  await openByClick();
  const rect = await box('#t .dismiss');
  await page.touchscreen.tap(rect.left + rect.width / 2, rect.top + rect.height / 2);
  await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
}, { hasTouch: true });

test('the X still closes the tip when an ancestor cancels the click', async () => {
  for (const how of ['click', 'tap']) {
    await mount(tipMarkup());
    await openByClick();
    // After the open: a cancelled click would also cancel the invoker's own command.
    await page.evaluate(() => {
      const ancestor = document.getElementById('ancestor')!;
      ancestor.addEventListener('click', (event) => event.preventDefault(), true);
      ancestor.addEventListener('click', (event) => event.preventDefault());
    });
    if (how === 'click') await page.click('#t .dismiss');
    else {
      const rect = await box('#t .dismiss');
      await page.touchscreen.tap(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
  }
}, { hasTouch: true });

test('the X has the close label as its name, and `close-label` changes it', async () => {
  await mount(tipMarkup());
  const name = () => page.evaluate(() => (document.getElementById('t')!.shadowRoot!.querySelector('.dismiss') as HTMLElement).getAttribute('aria-label'));
  expect(await name()).toBe('Close');
  await page.evaluate(() => document.getElementById('t')!.setAttribute('close-label', 'Sluiten'));
  await page.evaluate(() => (document.getElementById('t') as Tip).updateComplete);
  expect(await name()).toBe('Sluiten');
});

// Events

test('opening and closing send the native beforetoggle (cancelable) and toggle events, in that order', async () => {
  await mount(tipMarkup());
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const tip = document.getElementById('t')!;
    for (const type of ['beforetoggle', 'toggle']) {
      tip.addEventListener(type, (event) => {
        const toggle = event as ToggleEvent;
        log.push(`${type}:${toggle.oldState}>${toggle.newState}:${event.cancelable}`);
      });
    }
  });
  await openByClick();
  await page.click('#t .dismiss');
  await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
  await page.waitForFunction(() => (window as unknown as { log: string[] }).log.length >= 4);
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([
    'beforetoggle:closed>open:true',
    'toggle:closed>open:false',
    'beforetoggle:open>closed:false',
    'toggle:open>closed:false',
  ]);
});

test('a cancelled beforetoggle keeps the tip closed', async () => {
  await mount(tipMarkup());
  await page.evaluate(() => document.getElementById('t')!.addEventListener('beforetoggle', (event) => event.preventDefault()));
  await page.click('#inv');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await isOpen()).toBe(false);
});

test('Esc and a click outside close the tip (light dismiss)', async () => {
  await mount(tipMarkup());
  await openByClick();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
  await openByClick();
  await page.mouse.click(700, 600);
  await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
});

// Accessibility

/** The names of the dialogs in the accessibility tree of the browser. Playwright's role queries read attributes, not ElementInternals. */
async function dialogNames(): Promise<string[]> {
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
    nodes: { role?: { value: string }; name?: { value: string }; ignored?: boolean }[];
  };
  return nodes.filter((node) => node.role?.value === 'dialog' && !node.ignored).map((node) => node.name?.value ?? '');
}

test.skipIf(engineName !== 'chromium')('the dialog is named by the title', async () => {
  await mount(tipMarkup());
  await openByClick();
  expect(await dialogNames()).toEqual(['Try the new search']);
});

test.skipIf(engineName !== 'chromium')('the dialog name follows a title that is replaced', async () => {
  await mount(tipMarkup());
  await openByClick();
  await page.evaluate(async () => {
    const tip = document.getElementById('t')!;
    tip.querySelector('#ti')!.remove();
    const title = document.createElement('span');
    title.slot = 'title';
    title.textContent = 'A new title';
    tip.append(title);
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  expect(await dialogNames()).toEqual(['A new title']);
});

test('axe: an open tip has no violations', async () => {
  await mount(tipMarkup());
  await openByClick();
  // The page rules (a main landmark, a heading, regions) are about the test page, not about the tip.
  const result = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region']).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});

// Forced colours, RTL

test('forced colours: no arrow, a CanvasText border on the panel', async () => {
  await mount(tipMarkup());
  await openByClick();
  const facts = await page.evaluate(() => {
    const surface = document.getElementById('t')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { tail?: unknown };
    const style = getComputedStyle(surface);
    return { tail: surface.tail ?? null, width: style.borderTopWidth, style: style.borderTopStyle };
  });
  expect(facts).toEqual({ tail: null, width: '1px', style: 'solid' });
}, { forcedColors: 'active' });

test('RTL: the icon is at the right, the X at the left, and the arrow is still on the side that faces the anchor', async () => {
  await mount(`<div dir="rtl">${tipMarkup()}</div>`);
  await openByClick();
  const icon = await box('#t .icon');
  const text = await box('#t .text');
  const close = await box('#t .dismiss');
  expect(icon.left).toBeGreaterThanOrEqual(text.right - 1);
  expect(close.right).toBeLessThanOrEqual(text.left + 1);
  const side = await page.evaluate(() => (document.getElementById('t')!.shadowRoot!.querySelector('glass-surface') as unknown as { tail?: { side: string } | null }).tail?.side ?? null);
  expect(side).toBe('top');
});

test('right-to-left: with placement start and end the surface grows out of the side of the arrow (physical, not logical)', async () => {
  for (const dir of ['ltr', 'rtl']) {
    for (const placement of ['start', 'end']) {
      await mount(`<div dir="${dir}">${tipMarkup({ attributes: `placement="${placement}"` })}</div>`);
      await openByClick();
      const { side, host, surface, arrow } = await page.evaluate(() => {
        const tip = document.getElementById('t')!;
        const element = tip.shadowRoot!.querySelector('glass-surface') as HTMLElement & { tail?: { side: string } | null };
        const rect = (target: Element) => {
          const r = target.getBoundingClientRect();
          return { left: r.left, right: r.right };
        };
        return { side: element.tail?.side, host: rect(tip), surface: rect(element), arrow: parseFloat(getComputedStyle(tip).getPropertyValue('--glass-popover-arrow-height')) };
      });
      const label = `${dir} ${placement}`;
      if (side === 'left') {
        expect(Math.round(host.left - surface.left), label).toBe(Math.round(arrow));
        expect(Math.round(surface.right - host.right), label).toBe(0);
      } else {
        expect(side, label).toBe('right');
        expect(Math.round(surface.right - host.right), label).toBe(Math.round(arrow));
        expect(Math.round(host.left - surface.left), label).toBe(0);
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('t')!.matches(':popover-open'));
    }
  }
});
