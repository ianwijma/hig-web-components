// glass-keyboard-accessory (S26): shows with the on-screen keyboard, follows it, hides without one, keeps the focus, looks, a11y.
// No engine opens an on-screen keyboard in a test, so `visualViewport` is a fake one, as in sheet.test.ts.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassKeyboardAccessory } from '../../packages/core/src/index';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

const WIDTH = 390;
const HEIGHT = 844;

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./keyboard-accessory-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context.
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, hasTouch: true });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await page.addInitScript((height) => {
    const viewport = Object.assign(new EventTarget(), { height, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  }, HEIGHT);
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

/** Opens a keyboard of this height (0 closes it), with an optional scroll of the visual viewport and a pinch zoom. */
const keyboard = (height: number, { offsetTop = 0, scale = 1 } = {}): Promise<void> =>
  page.evaluate(
    ([full, height, offsetTop, scale]) => {
      const viewport = window.visualViewport as unknown as EventTarget & { height: number; offsetTop: number; scale: number };
      Object.assign(viewport, { height: (full! - height!) / scale!, offsetTop, scale });
      viewport.dispatchEvent(new Event('resize'));
    },
    [HEIGHT, height, offsetTop, scale],
  );

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassKeyboardAccessory.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<GlassKeyboardAccessory>('glass-keyboard-accessory, glass-button, glass-text-field, glass-sheet')].map((el) => el.updateComplete));
  }, markup);
}

const BAR =
  '<glass-keyboard-accessory id="bar" label="Tools"><glass-button id="next" type="button" variant="borderless">Next</glass-button>' +
  '<glass-button id="done" slot="trailing" type="button" variant="borderless" commandfor="bar" command="--dismiss">Done</glass-button></glass-keyboard-accessory>';
const PLAIN = `<input id="field" aria-label="Field">${BAR}`;

/** Whether the bar shows, and its box once it stands still. */
const bar = (id = 'bar') =>
  page.evaluate(async (id) => {
    const host = document.getElementById(id) as GlassKeyboardAccessory;
    const box = host.shadowRoot!.querySelector<HTMLElement>('.bar')!;
    // Past the zero timeout after a focusout, then the motion.
    await new Promise((resolve) => setTimeout(resolve, 30));
    await Promise.all(box.getAnimations().map((animation) => animation.finished.catch(() => {})));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const rect = box.getBoundingClientRect();
    return { open: host.open, state: host.matches(':state(open)'), shown: box.matches(':popover-open'), top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  }, id);

const HIDDEN = { open: false, state: false, shown: false };
const SHOWN = { open: true, state: true, shown: true };
const focus = (selector: string) => page.locator(selector).focus();

test('it is hidden without a keyboard: not with a focused field only, and not with a keyboard but no field', async () => {
  await mount(PLAIN);
  expect(await bar()).toMatchObject(HIDDEN);
  await focus('#field');
  expect(await bar()).toMatchObject(HIDDEN);
  await page.locator('#field').blur();
  await keyboard(300);
  expect(await bar()).toMatchObject(HIDDEN);
});

test('it follows the keyboard: shows above it, moves with its height and the scroll of the viewport, and hides when it closes', async () => {
  await mount(PLAIN);
  await focus('#field');
  await keyboard(300);
  const shown = await bar();
  expect(shown).toMatchObject(SHOWN);
  // 8 px free on every side.
  expect(shown.bottom).toBeCloseTo(HEIGHT - 300 - 8, 0);
  expect(shown.left).toBeCloseTo(8, 0);
  expect(shown.right).toBeCloseTo(WIDTH - 8, 0);
  // A higher keyboard (emoji), then iOS Safari scrolls the visual viewport.
  await keyboard(400);
  expect((await bar()).bottom).toBeCloseTo(HEIGHT - 400 - 8, 0);
  await keyboard(400, { offsetTop: 50 });
  expect((await bar()).bottom).toBeCloseTo(HEIGHT - 350 - 8, 0);
  await keyboard(0);
  expect(await bar()).toMatchObject(HIDDEN);
});

test('a pinch zoom, a shortcut strip of 60 px and a field that opens no keyboard do not show it', async () => {
  await mount(`${PLAIN}<input id="check" type="checkbox" aria-label="C"><input id="fixed" readonly aria-label="R">`);
  await focus('#field');
  await keyboard(0, { scale: 2 });
  expect(await bar()).toMatchObject(HIDDEN);
  await keyboard(60);
  expect(await bar()).toMatchObject(HIDDEN);
  await keyboard(300, { scale: 1.2 });
  expect(await bar()).toMatchObject(SHOWN);
  await keyboard(300);
  for (const id of ['#check', '#fixed']) {
    await focus(id);
    expect(await bar()).toMatchObject(HIDDEN);
  }
});

test('it stays while the focus goes from field to field, also a glass field, a text area and editable text, and hides on blur', async () => {
  await mount(`${PLAIN}<glass-text-field id="glass" aria-label="G"></glass-text-field><textarea id="area" aria-label="A"></textarea><div id="edit" contenteditable role="textbox" aria-label="E">x</div>`);
  await focus('#field');
  await keyboard(300);
  expect(await bar()).toMatchObject(SHOWN);
  await page.evaluate(() => {
    const box = document.getElementById('bar')!.shadowRoot!.querySelector('.bar')!;
    (window as unknown as { toggles: number }).toggles = 0;
    box.addEventListener('toggle', () => (window as unknown as { toggles: number }).toggles++);
  });
  for (const id of ['#glass input', '#area', '#edit', '#field']) {
    await focus(id);
    expect(await bar()).toMatchObject(SHOWN);
  }
  expect(await page.evaluate(() => (window as unknown as { toggles: number }).toggles)).toBe(0);
  await page.locator('#field').blur();
  expect(await bar()).toMatchObject(HIDDEN);
});

test('for: only its own field, or the fields inside its element; a change of for counts at once', async () => {
  await mount(
    '<input id="one" aria-label="1"><form id="form"><glass-text-field id="two" aria-label="2"></glass-text-field></form>' +
      '<glass-keyboard-accessory id="a" for="one" label="A">A</glass-keyboard-accessory><glass-keyboard-accessory id="b" for="form" label="B">B</glass-keyboard-accessory>',
  );
  await keyboard(300);
  await focus('#one');
  expect([(await bar('a')).open, (await bar('b')).open]).toEqual([true, false]);
  await focus('#two input');
  expect([(await bar('a')).open, (await bar('b')).open]).toEqual([false, true]);
  await page.evaluate(() => document.getElementById('a')!.setAttribute('for', 'two'));
  expect((await bar('a')).open).toBe(true);
});

test('a press on the bar keeps the focus in the field and still clicks; --dismiss closes the keyboard', async () => {
  await mount(PLAIN);
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.getElementById('next')!.addEventListener('click', () => (window as unknown as { clicks: number }).clicks++);
  });
  await focus('#field');
  await keyboard(300);
  await bar();
  await page.locator('#next').click();
  // Playwright's Firefox sends no touch events and no click for a tap on slotted text, also without any glass element (see tooltip.test.ts).
  const taps = engineName === 'firefox' ? 0 : 1;
  if (taps) await page.locator('#next').tap();
  await page.waitForFunction((clicks) => (window as unknown as { clicks: number }).clicks === clicks, 1 + taps);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
  await page.locator('#done').click();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  expect(await bar()).toMatchObject(HIDDEN);
});

test('a text field in the bar gets the focus, and the bar stays', async () => {
  await mount('<input id="field" aria-label="Field"><glass-keyboard-accessory id="bar" for="field" label="Find"><input id="find" aria-label="Find"></glass-keyboard-accessory>');
  await focus('#field');
  await keyboard(300);
  await bar();
  await page.locator('#find').click();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('find');
  expect(await bar()).toMatchObject(SHOWN);
});

test('it scrolls a field that it would cover into view, in the page and in a scroller', async () => {
  const covered = () =>
    page.evaluate(() => {
      const field = document.getElementById('field')!.getBoundingClientRect();
      return field.bottom > document.getElementById('bar')!.shadowRoot!.querySelector('.bar')!.getBoundingClientRect().top;
    });
  for (const wrap of ['', 'block-size: 700px; overflow: auto']) {
    await mount(`<div style="${wrap}"><div style="block-size: 500px"></div><input id="field" aria-label="Field"><div style="block-size: 1500px"></div></div>${BAR}`);
    await keyboard(0);
    await focus('#field');
    await keyboard(300);
    await bar();
    expect(await covered()).toBe(false);
  }
});

test('in a sheet it is drawn over the sheet, above the keyboard, and can be pressed', async () => {
  await mount(`<glass-sheet id="sheet" aria-label="Sheet" detents="medium"><input id="field" aria-label="Field">${BAR}</glass-sheet>`);
  await page.evaluate(() => (document.getElementById('sheet') as HTMLElement & { show(): Promise<boolean> }).show());
  await focus('#field');
  await keyboard(300);
  const shown = await bar();
  expect(shown).toMatchObject(SHOWN);
  expect(shown.bottom).toBeCloseTo(HEIGHT - 300 - 8, 0);
  await page.locator('#done').click();
  expect(await bar()).toMatchObject(HIDDEN);
});

test('added while the user types it shows; removed while open it leaves nothing behind, and it can come back', async () => {
  await mount('<input id="field" aria-label="Field">');
  await focus('#field');
  await keyboard(300);
  await page.evaluate((m) => document.body.insertAdjacentHTML('beforeend', m), BAR);
  expect(await bar()).toMatchObject(SHOWN);
  const result = await page.evaluate(() => {
    const host = document.getElementById('bar') as GlassKeyboardAccessory;
    host.remove();
    const gone = [host.open, host.style.getPropertyValue('--glass-env-keyboard-inset')];
    window.visualViewport!.dispatchEvent(new Event('resize'));
    const still = host.open;
    document.body.append(host);
    return { gone, still };
  });
  expect(result).toEqual({ gone: [false, ''], still: false });
  expect(await bar()).toMatchObject(SHOWN);
});

test('it fires no events and takes no part in a form', async () => {
  await mount(`<form><input id="field" name="f" value="1" aria-label="Field">${BAR}</form>`);
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    for (const type of ['toggle', 'beforetoggle', 'input', 'change', 'open', 'close']) document.getElementById('bar')!.addEventListener(type, () => seen.push(type));
  });
  await focus('#field');
  await keyboard(300);
  await bar();
  await keyboard(0);
  await bar();
  expect(await page.evaluate(() => [(window as unknown as { seen: string[] }).seen, [...new FormData(document.querySelector('form')!).keys()]])).toEqual([[], ['f']]);
});

// Settings and looks

test('motion: it slides and fades in; Reduce Motion only fades, motion="none" shows it at once', async () => {
  const running = async (motion: string) => {
    await mount(PLAIN.replace('id="bar"', `id="bar" motion="${motion}"`));
    await keyboard(0);
    await focus('#field');
    return page.evaluate(async (height) => {
      const viewport = window.visualViewport as unknown as EventTarget & { height: number };
      viewport.height = height;
      viewport.dispatchEvent(new Event('resize'));
      return document
        .getElementById('bar')!
        .shadowRoot!.querySelector('.bar')!
        .getAnimations()
        .flatMap((a) => Object.keys((a.effect as KeyframeEffect).getKeyframes()[0]!))
        .filter((key) => key === 'opacity' || key.startsWith('--'))
        .sort();
    }, HEIGHT - 300);
  };
  expect(await running('full')).toEqual(['--glass-motion-y', 'opacity']);
  expect(await running('reduced')).toEqual(['opacity']);
  expect(await running('none')).toEqual([]);
  expect(await bar()).toMatchObject(SHOWN);
  await keyboard(0);
  expect(await bar()).toMatchObject(HIDDEN);
});

test('the keyboard that opens again while the bar leaves brings it back', async () => {
  await mount(PLAIN);
  await focus('#field');
  await keyboard(300);
  await bar();
  await keyboard(0);
  await keyboard(300);
  expect(await bar()).toMatchObject(SHOWN);
  expect((await bar()).bottom).toBeCloseTo(HEIGHT - 300 - 8, 0);
});

test('platform and glass level: component, then area, then global, then the default', async () => {
  const read = (id: string) =>
    page.evaluate(async (id) => {
      const host = document.getElementById(id) as GlassKeyboardAccessory;
      await host.updateComplete;
      const surface = host.shadowRoot!.querySelector('glass-surface') as HTMLElement & { updateComplete: Promise<unknown> };
      await surface.updateComplete;
      const level = ['frosted', 'thick', 'regular', 'thin', 'clear'].find((name) => surface.matches(`:state(glass-level-${name})`));
      return [getComputedStyle(host.shadowRoot!.querySelector('.items')!).minHeight, level];
    }, id);
  await mount(
    '<glass-keyboard-accessory id="d" platform="ios" label="D">d</glass-keyboard-accessory><glass-config platform="macos" glass-level="thick"><glass-keyboard-accessory id="a" label="A">a</glass-keyboard-accessory>' +
      '<glass-keyboard-accessory id="c" platform="ios" glass-level="clear" label="C">c</glass-keyboard-accessory></glass-config>',
  );
  expect(await read('d')).toEqual(['48px', 'regular']);
  expect(await read('a')).toEqual(['36px', 'thick']);
  expect(await read('c')).toEqual(['48px', 'clear']);
  await page.evaluate(() => window.glassKeyboardAccessory.configure({ glassLevel: 'thin' }));
  expect(await read('d')).toEqual(['48px', 'thin']);
  expect(await read('a')).toEqual(['36px', 'thick']);
});

test('renderers: css, svg and webgl draw the bar, and a switch while it is open keeps it open', async () => {
  // The svg and webgl renderers are checked in Chromium, as for every glass component.
  if (engineName !== 'chromium') return;
  await mount(PLAIN);
  await page.evaluate(() => window.glassKeyboardAccessory.setGlassBackdrop({ type: 'linear', angle: 90, stops: [[0, '#ffd60a'], [1, '#5e5ce6']] }));
  await focus('#field');
  await keyboard(300);
  const before = await bar();
  for (const renderer of ['svg', 'webgl', 'css']) {
    await page.evaluate((r) => document.getElementById('bar')!.setAttribute('renderer', r), renderer);
    await page.waitForFunction(
      (r) => (document.getElementById('bar')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string }).activeRenderer === r,
      renderer,
    );
    if (renderer === 'webgl') {
      await page.waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('glass-surface')!.shadowRoot!.querySelector('.layer canvas'));
    }
    expect(await bar()).toEqual(before);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('field');
  }
});

test('right-to-left: the first control is at the right, the trailing one at the left', async () => {
  await mount(`<div dir="rtl">${PLAIN}</div>`);
  await focus('#field');
  await keyboard(300);
  await bar();
  const [next, done] = await Promise.all([page.locator('#next').boundingBox(), page.locator('#done').boundingBox()]);
  expect(next!.x).toBeGreaterThan(done!.x + done!.width);
});

// Accessibility

test('it is a group with a name: label, and aria-label wins', async () => {
  await mount(PLAIN);
  const name = () =>
    page.evaluate(async () => {
      const host = document.getElementById('bar') as GlassKeyboardAccessory;
      await host.updateComplete;
      const box = host.shadowRoot!.querySelector('.bar')!;
      return [box.role, box.ariaLabel];
    });
  expect(await name()).toEqual(['group', 'Tools']);
  await page.evaluate(() => document.getElementById('bar')!.setAttribute('aria-label', 'Other'));
  await page.waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.bar')!.ariaLabel === 'Other');
});

test('axe finds nothing while it shows, in light and dark', async () => {
  for (const scheme of ['light', 'dark'] as const) {
    await mount(`<main><h1>Form</h1>${PLAIN}</main>`);
    await page.evaluate((colorScheme) => {
      document.documentElement.lang = 'en';
      document.title = 'keyboard accessory test';
      document.documentElement.style.colorScheme = colorScheme;
      document.body.style.background = 'Canvas';
      document.body.style.color = 'CanvasText';
      window.glassKeyboardAccessory.configure({ colorScheme });
    }, scheme);
    await focus('#field');
    await keyboard(300);
    expect(await bar()).toMatchObject(SHOWN);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${scheme} ${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    await keyboard(0);
  }
});
