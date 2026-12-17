// glass-inline-tip (S09): shown by default, the close button (click, real tap, a cancelled click), the native
// beforetoggle and toggle events, show / hide / toggle, an author `hidden`, focus after dismissal, empty slots,
// the opaque grey fill, forced colours, RTL and axe.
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
      lib: { entry: fileURLToPath(new URL('./inline-tip-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

const test = runTest;

type Tip = HTMLElement & { open: boolean; closeLabel: string | null; show(): void; hide(): void; toggle(): void; updateComplete: Promise<unknown> };

/** Defines the elements and puts markup on the page. Waits for every tip to render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassInlineTip.defineAll();
    // Page-level rules of axe: a title and a language.
    document.title = 'Tip';
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;
    await Promise.all([...document.querySelectorAll('glass-inline-tip, glass-button')].map((element) => (element as Tip).updateComplete));
    // The slotchange that collapses an empty slot comes after the first render.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, markup);
}

interface TipOptions {
  attributes?: string;
  icon?: boolean;
  title?: boolean;
  actions?: boolean;
  /** Markup before and after the tip. */
  before?: string;
  after?: string;
}

/** A tip with an icon, a title, a message and an action, between two buttons. */
function tipMarkup(options: TipOptions = {}): string {
  const { attributes = '', icon = true, title = true, actions = true, before = '<button id="before">Before</button>', after = '<button id="after">After</button>' } = options;
  return `<div id="ancestor" style="inline-size:420px">
    ${before}
    <glass-inline-tip id="t" ${attributes}>
      ${icon ? '<span slot="icon" id="ic" style="display:block;inline-size:24px;block-size:24px">i</span>' : ''}
      ${title ? '<span slot="title" id="ti">Try the new search</span>' : ''}
      Search all your albums at once.
      ${actions ? '<glass-button slot="actions" id="act" variant="borderless">Learn more</glass-button>' : ''}
    </glass-inline-tip>
    ${after}
  </div>`;
}

const isShown = (): Promise<boolean> => page.evaluate(() => !document.getElementById('t')!.hasAttribute('hidden') && document.getElementById('t')!.getBoundingClientRect().height > 0);

/** Records every beforetoggle and toggle event of `#t`, with the `hidden` state at that moment. */
async function record(): Promise<void> {
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const tip = document.getElementById('t')!;
    for (const type of ['beforetoggle', 'toggle']) {
      tip.addEventListener(type, (event) => {
        const toggle = event as ToggleEvent;
        log.push(`${type}:${toggle.oldState}>${toggle.newState}:${event.cancelable}:hidden=${tip.hasAttribute('hidden')}:${event.constructor.name}`);
      });
    }
  });
}

const log = (): Promise<string[]> => page.evaluate(() => (window as unknown as { log: string[] }).log);

/** The box of an element in the shadow root of `#t` (`#t .dismiss`). */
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

// Shown by default, layout

test('a tip is shown by default and `open` says so', async () => {
  await mount(tipMarkup());
  expect(await isShown()).toBe(true);
  expect(await page.evaluate(() => (document.getElementById('t') as Tip).open)).toBe(true);
});

test('layout: icon at the inline start, title over the message, small close button at the inline end, actions below a separator', async () => {
  await mount(tipMarkup());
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
});

test('the close button is a small circle with a grey fill (kit look); hover and press darken it; the touch hit area stays', async () => {
  await mount(tipMarkup());
  const facts = await page.evaluate(() => {
    const close = document.getElementById('t')!.shadowRoot!.querySelector('.dismiss') as HTMLElement;
    const style = getComputedStyle(close);
    const rect = close.getBoundingClientRect();
    const after = getComputedStyle(close, '::after');
    return { width: rect.width, height: rect.height, radius: style.borderTopLeftRadius, background: style.backgroundColor, afterWidth: parseFloat(after.width), hit: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--glass-size-hit-target')) };
  });
  expect(facts.width).toBe(facts.height);
  expect(facts.width).toBeGreaterThan(0);
  expect(facts.width).toBeLessThanOrEqual(32);
  expect(parseFloat(facts.radius)).toBeGreaterThanOrEqual(facts.width / 2);
  expect(facts.background).not.toBe('rgba(0, 0, 0, 0)');
  // The invisible hit area is at least the hit target (28px with a fine pointer, 44px with a coarse one).
  expect(facts.afterWidth).toBeGreaterThanOrEqual(28);
  const rect = await box('#t .dismiss');
  const rest = await page.evaluate(() => getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.dismiss')!).backgroundColor);
  await page.mouse.move(rect.left + rect.width / 2, rect.top + rect.height / 2);
  const hover = await page.evaluate(() => getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.dismiss')!).backgroundColor);
  expect(hover).not.toBe(rest);
});

test('the card is an opaque grey fill, not glass: a solid background and no glass surface', async () => {
  await mount(tipMarkup());
  const facts = await page.evaluate(() => {
    const root = document.getElementById('t')!.shadowRoot!;
    const base = root.querySelector('aside[part="base"]') as HTMLElement;
    const style = getComputedStyle(base);
    return { background: style.backgroundColor, radius: style.borderTopLeftRadius, surface: root.querySelector('glass-surface'), tag: base.localName };
  });
  // Solid: rgb(), no alpha (the secondary background colour in the light scheme).
  expect(facts.background).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  expect(facts.background).not.toBe('rgba(0, 0, 0, 0)');
  expect(facts.surface).toBeNull();
  expect(facts.tag).toBe('aside');
  expect(parseFloat(facts.radius)).toBeGreaterThan(0);
});

test('empty icon and actions slots collapse: no icon box, no separator, no actions row', async () => {
  await mount(tipMarkup({ icon: false, actions: false }));
  expect(await display('.icon')).toBe('none');
  expect(await display('.separator')).toBe('none');
  expect(await display('.actions')).toBe('none');
  const body = await box('#t .tip');
  const text = await box('#t .text');
  const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.tip')!).paddingLeft));
  expect(Math.abs(text.left - body.left - padding)).toBeLessThan(1);
});

test('filled icon and actions slots are shown', async () => {
  await mount(tipMarkup());
  expect(await display('.icon')).not.toBe('none');
  expect(await display('.separator')).not.toBe('none');
  expect(await display('.actions')).not.toBe('none');
});

test('a slot that is filled later is shown when it gets content', async () => {
  await mount(tipMarkup({ actions: false }));
  expect(await display('.actions')).toBe('none');
  await page.evaluate(async () => {
    const button = document.createElement('button');
    button.slot = 'actions';
    button.textContent = 'Later';
    document.getElementById('t')!.append(button);
    await (document.getElementById('t') as Tip).updateComplete;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(await display('.actions')).not.toBe('none');
});

// The close button

test('the X hides the tip by click', async () => {
  await mount(tipMarkup());
  await page.click('#t .dismiss');
  expect(await isShown()).toBe(false);
  expect(await page.evaluate(() => (document.getElementById('t') as Tip).open)).toBe(false);
});

test('the X hides the tip by a real touch tap', async () => {
  await mount(tipMarkup());
  const rect = await box('#t .dismiss');
  await page.touchscreen.tap(rect.left + rect.width / 2, rect.top + rect.height / 2);
  await page.waitForFunction(() => document.getElementById('t')!.hasAttribute('hidden'));
  expect(await isShown()).toBe(false);
}, { hasTouch: true });

test('the X still hides the tip when an ancestor cancels the click', async () => {
  for (const how of ['click', 'tap']) {
    await mount(tipMarkup());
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
    await page.waitForFunction(() => document.getElementById('t')!.hasAttribute('hidden'));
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

test('the X sends beforetoggle (cancelable, tip still shown) and then toggle (tip hidden)', async () => {
  await mount(tipMarkup());
  await record();
  await page.click('#t .dismiss');
  expect(await log()).toEqual([
    'beforetoggle:open>closed:true:hidden=false:ToggleEvent',
    'toggle:open>closed:false:hidden=true:ToggleEvent',
  ]);
});

test('a cancelled beforetoggle keeps the tip, and no toggle follows', async () => {
  await mount(tipMarkup());
  await record();
  await page.evaluate(() => document.getElementById('t')!.addEventListener('beforetoggle', (event) => event.preventDefault()));
  await page.click('#t .dismiss');
  expect(await isShown()).toBe(true);
  expect(await log()).toEqual(['beforetoggle:open>closed:true:hidden=false:ToggleEvent']);
});

test('show(), hide() and toggle() change the tip and send the events; a no-op sends none', async () => {
  await mount(tipMarkup());
  await record();
  await page.evaluate(() => (document.getElementById('t') as Tip).show());
  expect(await log()).toEqual([]);
  await page.evaluate(() => (document.getElementById('t') as Tip).hide());
  expect(await isShown()).toBe(false);
  await page.evaluate(() => (document.getElementById('t') as Tip).hide());
  await page.evaluate(() => (document.getElementById('t') as Tip).show());
  expect(await isShown()).toBe(true);
  await page.evaluate(() => (document.getElementById('t') as Tip).toggle());
  expect(await isShown()).toBe(false);
  await page.evaluate(() => (document.getElementById('t') as Tip).toggle());
  expect(await isShown()).toBe(true);
  expect(await log()).toEqual([
    'beforetoggle:open>closed:true:hidden=false:ToggleEvent',
    'toggle:open>closed:false:hidden=true:ToggleEvent',
    'beforetoggle:closed>open:true:hidden=true:ToggleEvent',
    'toggle:closed>open:false:hidden=false:ToggleEvent',
    'beforetoggle:open>closed:true:hidden=false:ToggleEvent',
    'toggle:open>closed:false:hidden=true:ToggleEvent',
    'beforetoggle:closed>open:true:hidden=true:ToggleEvent',
    'toggle:closed>open:false:hidden=false:ToggleEvent',
  ]);
});

test('a cancelled show() keeps the tip hidden', async () => {
  await mount(tipMarkup({ attributes: 'hidden' }));
  await page.evaluate(() => document.getElementById('t')!.addEventListener('beforetoggle', (event) => event.preventDefault()));
  await page.evaluate(() => (document.getElementById('t') as Tip).show());
  expect(await isShown()).toBe(false);
});

test('an author `hidden` attribute hides the tip and dispatches nothing', async () => {
  await mount(tipMarkup());
  await record();
  await page.evaluate(async () => {
    document.getElementById('t')!.setAttribute('hidden', '');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(await isShown()).toBe(false);
  expect(await page.evaluate(() => (document.getElementById('t') as Tip).open)).toBe(false);
  expect(await log()).toEqual([]);
});

test('a tip with the `hidden` attribute from the start is not shown, and show() shows it', async () => {
  await mount(tipMarkup({ attributes: 'hidden' }));
  expect(await isShown()).toBe(false);
  await page.evaluate(() => (document.getElementById('t') as Tip).show());
  expect(await isShown()).toBe(true);
});

// Focus

test('after the X the focus goes to the next focusable element after the tip', async () => {
  await mount(tipMarkup());
  await page.focus('#t .dismiss');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('t')!.hasAttribute('hidden'));
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
});

test('with nothing focusable after the tip, the focus goes to the one before it', async () => {
  await mount(tipMarkup({ after: '' }));
  await page.focus('#t .dismiss');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('t')!.hasAttribute('hidden'));
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

test('the focus goes past a disabled button after the tip', async () => {
  await mount(tipMarkup({ after: '<button id="off" disabled>Off</button><button id="after">After</button>' }));
  await page.focus('#t .dismiss');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('t')!.hasAttribute('hidden'));
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
});

test('hide() from a script does not move the focus when the tip did not have it', async () => {
  await mount(tipMarkup());
  await page.focus('#before');
  await page.evaluate(() => (document.getElementById('t') as Tip).hide());
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

// Accessibility

test('the card is a complementary landmark named by the title', async () => {
  await mount(tipMarkup());
  const facts = await page.evaluate(() => {
    const aside = document.getElementById('t')!.shadowRoot!.querySelector('aside') as HTMLElement & { ariaLabelledByElements?: Element[] | null };
    return { part: aside.getAttribute('part'), labelledBy: aside.ariaLabelledByElements?.map((element) => element.textContent) ?? aside.getAttribute('aria-label') };
  });
  expect(facts.part).toBe('base');
  expect(facts.labelledBy).toEqual(['Try the new search']);
});

test('axe: a shown tip has no violations', async () => {
  await mount(tipMarkup());
  // The page rules (a main landmark, a heading, regions) are about the test page, not about the tip.
  const result = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region']).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
});

test('axe: a shown tip in the dark scheme has no violations', async () => {
  await mount(tipMarkup());
  // Only the tip: the native buttons of the test page are not themed for the dark scheme in every engine.
  const result = await new AxeBuilder({ page }).include('#t').disableRules(['landmark-one-main', 'page-has-heading-one', 'region']).analyze();
  expect(result.violations.map((violation) => violation.id)).toEqual([]);
}, { colorScheme: 'dark' });

// Forced colours, contrast, RTL

test('forced colours: a Canvas card with a CanvasText border', async () => {
  await mount(tipMarkup());
  const facts = await page.evaluate(() => {
    const base = document.getElementById('t')!.shadowRoot!.querySelector('.base') as HTMLElement;
    const style = getComputedStyle(base);
    // What the system colours Canvas and CanvasText are in this emulation.
    const probe = document.createElement('div');
    probe.style.cssText = 'background: Canvas; color: CanvasText';
    document.body.append(probe);
    const system = getComputedStyle(probe);
    const found = { canvas: system.backgroundColor, text: system.color };
    probe.remove();
    return { width: style.borderTopWidth, style: style.borderTopStyle, border: style.borderTopColor, background: style.backgroundColor, ...found };
  });
  expect(facts).toMatchObject({ width: '1px', style: 'solid' });
  expect(facts.border).toBe(facts.text);
  expect(facts.background).toBe(facts.canvas);
}, { forcedColors: 'active' });

test('without forced colours or more contrast the border is invisible', async () => {
  await mount(tipMarkup());
  const color = await page.evaluate(() => getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.base')!).borderTopColor);
  expect(color).toBe('rgba(0, 0, 0, 0)');
});

test('increase contrast draws a visible border', async () => {
  await mount(tipMarkup());
  const color = await page.evaluate(() => getComputedStyle(document.getElementById('t')!.shadowRoot!.querySelector('.base')!).borderTopColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
}, { contrast: 'more' });

test('RTL: the icon is at the right, the X at the left', async () => {
  await mount(`<div dir="rtl">${tipMarkup()}</div>`);
  const icon = await box('#t .icon');
  const text = await box('#t .text');
  const close = await box('#t .dismiss');
  expect(icon.left).toBeGreaterThanOrEqual(text.right - 1);
  expect(close.right).toBeLessThanOrEqual(text.left + 1);
});
