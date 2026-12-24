// The React wrappers (G25) in a real browser with real React 19: property or attribute for each kind of prop,
// native events, form submit, controlled and uncontrolled values, StrictMode, refs, custom events, slots, and
// hydration of server HTML. BROWSER=webkit or BROWSER=firefox runs the same tests in that engine.
// Default: chromium. Needs `bun scripts/wrappers/build.ts --only react` first (postinstall and the package build do that).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { plugin } from 'bun';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { build, type Plugin, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { tablerHome } from '../../packages/core/src/icons/tabler';
import { ELEMENT_SOURCE, wrapperSource } from './react-synthetic';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The test-only element and its generated wrapper, for the browser bundle and (below) for the server render.
const WRAPPER = await wrapperSource();
function virtualModules(): Plugin {
  return {
    name: 'react-test-virtual-modules',
    enforce: 'pre',
    // The `.ts` makes the bundler read the generated wrapper as TypeScript.
    resolveId: (id) => (id === 'virtual:test-element' || id === 'virtual:test-wrapper' ? `\0${id}.ts` : undefined),
    load: (id) => (id === '\0virtual:test-element.ts' ? ELEMENT_SOURCE : id === '\0virtual:test-wrapper.ts' ? WRAPPER : undefined),
  };
}
plugin({
  name: 'react-test-virtual-modules',
  setup(b) {
    b.module('virtual:test-element', () => ({ contents: ELEMENT_SOURCE, loader: 'js' }));
    b.module('virtual:test-wrapper', () => ({ contents: WRAPPER, loader: 'ts' }));
  },
});

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
/** console.error, console.warn and uncaught errors of the page. React reports hydration mismatches this way. */
let problems: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [virtualModules(), babelDecorators()],
    resolve: { alias: { '@hig-design/core': here('../../packages/core/src/index.ts') } },
    // React reads NODE_ENV; the development build is the one that warns about hydration mismatches.
    define: { 'process.env.NODE_ENV': '"development"' },
    build: {
      write: false,
      minify: false,
      lib: { entry: here('./react-fixture.tsx'), formats: ['iife'], name: 'reactFixtureBundle' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext();
  page = await context.newPage();
  problems = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await page.goto('about:blank');
  await page.setContent('<div id="root"></div><div id="under-target"></div>');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Options = Record<string, unknown>;

/** Mounts a scenario of react-fixture.tsx and waits for the glass elements to render. */
async function mount(scenario: string, options: Options = {}) {
  await page.evaluate(
    async ([s, o]) => {
      window.reactFixture.mount(s as string, o as Options);
      await settle();
      async function settle() {
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      }
    },
    [scenario, options] as const,
  );
}
const counts = () => page.evaluate(() => ({ ...window.reactFixture.counts }));

/** Lets the page run: a timer tick covers microtasks, React commits and the wrapper's enforcement. */
const wait = (ms = 60) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
/** The console problems of the page, without Lit's note about its development build. */
const reported = () => problems.filter((p) => !p.includes('Lit is in dev mode'));

describe('registration (D: G25-f)', () => {
  const defined = () =>
    page.evaluate(() =>
      Object.fromEntries(['glass-switch', 'glass-button', 'glass-spinner', 'glass-surface'].map((t) => [t, customElements.get(t) !== undefined])),
    );
  test('importing the wrappers registers nothing; rendering one registers its element and the parts it is made of, no more', async () => {
    // The page has loaded the bundle, which imports every wrapper of packages/react.
    expect(await defined()).toEqual({ 'glass-switch': false, 'glass-button': false, 'glass-spinner': false, 'glass-surface': false });
    await mount('events'); // renders only GlassSwitch, which draws a glass-surface lens
    expect(await defined()).toEqual({ 'glass-switch': true, 'glass-button': false, 'glass-spinner': false, 'glass-surface': true });
  });

  test('a glass button has its glass: glass-surface is defined and the surface inside the button is upgraded', async () => {
    await mount('button', { variant: 'glass' });
    expect(await defined()).toMatchObject({ 'glass-button': true, 'glass-surface': true });
    const upgraded = await page.evaluate(() => {
      const surface = document.getElementById('btn')!.shadowRoot!.querySelector('glass-surface');
      return !!surface && surface instanceof (customElements.get('glass-surface') as CustomElementConstructor);
    });
    expect(upgraded).toBe(true);
  });

  test('a loading button has its spinner: glass-spinner is defined and the spinner inside the button is upgraded', async () => {
    await mount('button', { loading: true });
    expect((await defined())['glass-spinner']).toBe(true);
    const upgraded = await page.evaluate(() => {
      const spinner = document.getElementById('btn')!.shadowRoot!.querySelector('glass-spinner');
      return !!spinner && spinner instanceof (customElements.get('glass-spinner') as CustomElementConstructor);
    });
    expect(upgraded).toBe(true);
  });

  test('a switch has its lens: glass-surface is defined and the lens that shows while the thumb is pressed is upgraded', async () => {
    await mount('events');
    expect((await defined())['glass-surface']).toBe(true);
    const box = (await page.locator('#sw').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await wait(100);
    const upgraded = await page.evaluate(() => {
      const lens = document.getElementById('sw')!.shadowRoot!.querySelector('glass-surface');
      return !!lens && lens instanceof (customElements.get('glass-surface') as CustomElementConstructor);
    });
    await page.mouse.up();
    expect(upgraded).toBe(true);
  });
});

test('S33: a navigation stack with its path in state: a new name slides in, the back button gives the path back, and the popped screen goes', async () => {
  // A real URL: the stack writes history entries, which about:blank cannot take.
  await context.route('https://glass.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body><div id="root"></div></body>' }));
  await page.goto('https://glass.test/');
  await page.addScriptTag({ content: code });
  await mount('navigation');
  await wait();
  const look = () =>
    page.evaluate(() => {
      const nav = document.getElementById('nav') as HTMLElement & { path: readonly string[] };
      return { state: window.reactFixture.seen.state, path: nav.path.join(' '), screens: [...nav.children].map((child) => child.id), moving: nav.matches(':state(moving)') };
    });
  const atRest = () => page.waitForFunction(() => !document.getElementById('nav')!.matches(':state(moving)'));
  expect(await look()).toEqual({ state: 'home', path: 'home', screens: ['s-home'], moving: false });
  await page.locator('#s-home button[slot]').click();
  await page.waitForFunction(() => document.getElementById('nav')!.matches(':state(moving)'));
  await atRest();
  await wait();
  expect(await look()).toEqual({ state: 'home mail', path: 'home mail', screens: ['s-home', 's-mail'], moving: false });
  expect((await counts()).change ?? 0).toBe(0);
  await page.locator('#s-mail .back').click();
  await page.waitForFunction(() => document.getElementById('nav')!.matches(':state(popping)'));
  // The screen that leaves is still there while it slides out.
  expect((await look()).screens).toEqual(['s-home', 's-mail']);
  await page.waitForFunction(() => document.getElementById('s-mail') === null);
  await wait();
  expect(await look()).toEqual({ state: 'home', path: 'home', screens: ['s-home'], moving: false });
  expect((await counts()).change).toBe(1);
  expect(reported()).toEqual([]);
});

test('S30: a colour well and picker share one controlled value, a refused colour goes back, and the image well gives its file', async () => {
  await mount('colorImage');
  await wait();
  const values = () =>
    page.evaluate(() => {
      const of = (id: string) => (document.getElementById(id) as unknown as { value: string }).value;
      return { state: window.reactFixture.seen.state, well: of('well'), picker: of('picker'), fixed: of('fixed') };
    });
  expect(await values()).toEqual({ state: '#0088ff', well: '#0088ff', picker: '#0088ff', fixed: '#112233' });
  expect(await page.getByRole('grid', { name: 'Raster' }).count()).toBe(1);
  await page.locator('#picker .cell').first().click();
  await wait();
  expect(await values()).toEqual({ state: '#ffffff', well: '#ffffff', picker: '#ffffff', fixed: '#112233' });
  await page.locator('#fixed .cell').first().click();
  await wait();
  expect((await values()).fixed).toBe('#112233');
  // A pick in the open well goes back to the app, and from there to the picker.
  await page.locator('#well').click();
  await wait(700);
  await page.locator('#well .cell').nth(11).click();
  await wait();
  expect(await values()).toMatchObject({ state: '#000000', well: '#000000', picker: '#000000' });
  await page.keyboard.press('Escape');
  await wait(700);
  await page.locator('#photo input').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await wait();
  expect(await page.evaluate(() => window.reactFixture.seen.photo)).toBe('cat.png');
  expect(await counts()).toEqual({ picker: 1, fixed: 1, well: 1, photo: 1 });
  expect(reported()).toEqual([]);
});

test('S17: a tree and a column view share one controlled value; items is a property, and each choice fires onChange once', async () => {
  await mount('hierarchy');
  await wait();
  const values = () =>
    page.evaluate(() => {
      const of = (id: string) => document.getElementById(id) as unknown as { value: string; selectedPath?: string[] };
      return { state: window.reactFixture.seen.state, tree: of('tree').value, columns: of('columns').selectedPath };
    });
  expect(await values()).toEqual({ state: 'notes', tree: 'notes', columns: ['docs', 'notes'] });
  await page.locator('#columns glass-list-row[value="readme"]').click();
  await wait();
  expect(await values()).toEqual({ state: 'readme', tree: 'readme', columns: ['readme'] });
  await page.locator('#tree-notes').click();
  await wait();
  expect(await values()).toEqual({ state: 'notes', tree: 'notes', columns: ['docs', 'notes'] });
  expect(await counts()).toEqual({ columns: 1, tree: 1 });
  expect(reported()).toEqual([]);
});

test('S27: wheel pickers share one controlled value, a refused change goes back, and a default value lets the picker keep its own', async () => {
  await mount('wheels');
  await wait();
  const press = async (id: string, key: string) => {
    await page.locator(`#${id} .wheel`).first().focus();
    await page.keyboard.press(key);
    await wait();
  };
  const values = () =>
    page.evaluate(() => {
      const of = (id: string) => (document.getElementById(id) as unknown as { value: string }).value;
      return { state: window.reactFixture.seen.state, time: of('time'), timer: of('timer'), refused: of('refused'), own: of('own') };
    });
  expect(await values()).toEqual({ state: '10:30', time: '10:30', timer: '10:30', refused: 'b', own: 'b' });
  await press('time', 'ArrowDown');
  expect(await values()).toMatchObject({ state: '11:30', time: '11:30', timer: '11:30' });
  await press('timer', 'ArrowUp');
  expect(await values()).toMatchObject({ state: '10:30', time: '10:30', timer: '10:30' });
  await press('refused', 'ArrowUp');
  await press('own', 'ArrowUp');
  expect(await values()).toMatchObject({ refused: 'b', own: 'a' });
  expect(await counts()).toEqual({ time: 1, timer: 1, refused: 1, own: 1 });
  expect(reported()).toEqual([]);
});

test('S26: a controlled digit entry takes what the app accepts and goes back when it does not; the accessory gets its props and ref', async () => {
  const value = () => page.evaluate(() => (document.getElementById('code') as HTMLInputElement).value);
  await mount('code', { mode: 'accept' });
  await wait();
  await page.locator('#code input').focus();
  await page.keyboard.type('34');
  await page.waitForFunction(() => window.reactFixture.counts.change === 1);
  await wait();
  expect([await value(), await page.evaluate(() => window.reactFixture.seen.state)]).toEqual(['1234', '1234']);
  expect(await counts()).toEqual({ input: 2, change: 1 });
  const props = await page.evaluate(() => {
    const [code, bar] = ['code', 'bar'].map((id) => document.getElementById(id) as unknown as Record<string, unknown> & HTMLElement);
    return [code!.length, code!.secure, bar!.htmlFor, bar!.shadowRoot!.querySelector('.bar')!.ariaLabel];
  });
  expect(props).toEqual([4, true, 'code', 'PIN tools']);
  // The bar is hidden (no on-screen keyboard), so its button is clicked from code. `dismiss()` takes the focus from the field.
  await page.evaluate(() => document.getElementById('done')!.click());
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await mount('code', { mode: 'revert' });
  await wait();
  await page.locator('#code input').focus();
  await page.keyboard.type('3');
  await wait();
  expect(await value()).toBe('12');
  expect(reported()).toEqual([]);
});

describe('props: property or attribute', () => {
  test('a property with an attribute and a primitive value is set as that attribute (and so reaches the property)', async () => {
    await mount('props');
    const r = await page.evaluate(() => {
      const btn = document.getElementById('btn') as HTMLElement & Record<string, unknown>;
      return {
        variantAttr: btn.getAttribute('variant'),
        variant: btn.variant,
        controlSizeAttr: btn.getAttribute('control-size'),
        controlSize: btn.controlSize,
        wrongCase: btn.hasAttribute('controlsize'),
      };
    });
    expect(r).toEqual({ variantAttr: 'glass', variant: 'glass', controlSizeAttr: 'small', controlSize: 'small', wrongCase: false });
  });

  test('an attribute-only setting is its kebab-case attribute, not a property and not a lower-cased camelCase attribute', async () => {
    await mount('props');
    const r = await page.evaluate(() => {
      const btn = document.getElementById('btn')!;
      return {
        colorScheme: btn.getAttribute('color-scheme'),
        motionPress: btn.getAttribute('motion-press'),
        lower: btn.hasAttribute('colorscheme') || btn.hasAttribute('motionpress'),
        junk: 'colorScheme' in btn || 'motionPress' in btn,
      };
    });
    expect(r).toEqual({ colorScheme: 'dark', motionPress: 'snappy', lower: false, junk: false });
  });

  test('an attribute-only boolean that is on by default (gestures): "" when true, "off" when false (gone would mean inherit, which is on), gone when null', async () => {
    await mount('props', { gestures: true });
    const has = () => page.evaluate(() => [document.getElementById('btn')!.getAttribute('gestures'), document.getElementById('btn')!.hasAttribute('gestures')]);
    expect(await has()).toEqual(['', true]);
    await page.evaluate(() => window.reactFixture.update({ gestures: false }));
    expect(await has()).toEqual(['off', true]);
    await page.evaluate(() => window.reactFixture.update({ gestures: true }));
    expect(await has()).toEqual(['', true]);
    await page.evaluate(() => window.reactFixture.update({ gestures: null }));
    expect(await has()).toEqual([null, false]);
  });

  test('an attribute named like a different property (form on the button) stays an attribute: the readonly getter is not assigned', async () => {
    await mount('props');
    const r = await page.evaluate(() => {
      const btn = document.getElementById('btn') as HTMLElement & { form: unknown };
      return { attr: btn.getAttribute('form'), property: btn.form };
    });
    expect(r).toEqual({ attr: 'f1', property: null });
    expect(reported()).toEqual([]);
  });

  test('defaultChecked and defaultValue are the checked and value attributes, not the live properties', async () => {
    await mount('props', { defaultChecked: true });
    const read = () =>
      page.evaluate(() => {
        const sw = document.getElementById('sw') as HTMLElement & { checked: boolean; defaultChecked: boolean; defaultValue: string };
        return { checkedAttr: sw.getAttribute('checked'), valueAttr: sw.getAttribute('value'), checked: sw.checked, defaultChecked: sw.defaultChecked, defaultValue: sw.defaultValue };
      });
    expect(await read()).toEqual({ checkedAttr: '', valueAttr: 'v', checked: true, defaultChecked: true, defaultValue: 'v' });
    await page.evaluate(() => window.reactFixture.update({ defaultChecked: false }));
    expect((await read()).checkedAttr).toBeNull();
    expect(reported()).toEqual([]);
  });

  test('a property without an attribute, or with an object value, is assigned as a property', async () => {
    await mount('props');
    const r = await page.evaluate(() => {
      const icon = document.getElementById('icon') as HTMLElement & { icon: unknown };
      const surface = document.getElementById('surface') as HTMLElement & { pressOrigin: unknown; under: unknown };
      return {
        icon: icon.icon === window.reactFixture.tablerHome,
        iconAttr: icon.hasAttribute('icon'),
        pressOrigin: surface.pressOrigin,
        pressOriginAttr: surface.hasAttribute('pressorigin') || surface.hasAttribute('press-origin'),
        under: surface.under === document.getElementById('under-target'),
        underAttr: surface.hasAttribute('under'),
      };
    });
    expect(r).toEqual({ icon: true, iconAttr: false, pressOrigin: { x: 1, y: 2 }, pressOriginAttr: false, under: true, underAttr: false });
  });

  test('removing a property prop restores its default, without a warning', async () => {
    await mount('button', { variant: 'glass' });
    const read = () =>
      page.evaluate(() => {
        const btn = document.getElementById('btn') as HTMLElement & { variant: string };
        return { variant: btn.variant, attr: btn.getAttribute('variant') };
      });
    expect(await read()).toEqual({ variant: 'glass', attr: 'glass' });
    await page.evaluate(() => window.reactFixture.update({ variant: undefined }));
    expect(await read()).toEqual({ variant: 'bordered', attr: 'bordered' });
    await page.evaluate(() => window.reactFixture.update({ variant: 'glass' }));
    expect((await read()).variant).toBe('glass');
    expect(reported()).toEqual([]);
  });

  test("removing defaultValue gives the element's real default ('on', set by its constructor), not the empty text of the CEM", async () => {
    await mount('defaults', { defaultValue: 'x' });
    const data = () => page.evaluate(() => [...new FormData(document.getElementById('f') as HTMLFormElement).entries()]);
    expect(await data()).toEqual([['n', 'x']]);
    await page.evaluate(() => window.reactFixture.update({ defaultValue: undefined }));
    expect(await data()).toEqual([['n', 'on']]);
    await page.evaluate(() => window.reactFixture.update({ defaultValue: 'y' }));
    expect(await data()).toEqual([['n', 'y']]);
    expect(reported()).toEqual([]);
  });

  test('a boolean property (disabled) is a property: true sets it, false clears it', async () => {
    await mount('props', { disabled: true });
    const read = () => page.evaluate(() => (document.getElementById('btn') as HTMLElement & { disabled: boolean }).disabled);
    expect(await read()).toBe(true);
    await page.evaluate(() => window.reactFixture.update({ disabled: false }));
    expect(await read()).toBe(false);
  });
});

describe.each([false, true])('events, StrictMode %p', (strict) => {
  test('a toggle by click fires onClick, onInput and onChange once each', async () => {
    await mount('events', { strict });
    await page.click('#sw');
    await wait();
    expect(await counts()).toEqual({ click: 1, input: 1, change: 1 });
  });

  test('a toggle by the Space key fires onClick, onInput and onChange once each', async () => {
    await mount('events', { strict });
    await page.focus('#sw');
    await page.keyboard.press('Space');
    await wait();
    expect(await counts()).toEqual({ click: 1, input: 1, change: 1 });
  });

  test('onChange is the change event: an input event alone does not fire it', async () => {
    await mount('events', { strict });
    await page.evaluate(() => document.getElementById('sw')!.dispatchEvent(new Event('input', { bubbles: true, composed: true })));
    await wait();
    expect(await counts()).toEqual({ input: 1 });
    await page.evaluate(() => document.getElementById('sw')!.dispatchEvent(new Event('change', { bubbles: true })));
    await wait();
    expect(await counts()).toEqual({ input: 1, change: 1 });
  });
});

describe.each([false, true])('form, StrictMode %p', (strict) => {
  test('a button click submits once; preventDefault in onSubmit stops the navigation; the button name and value are submitted', async () => {
    await page.evaluate(() => ((window as unknown as { alive: boolean }).alive = true));
    await mount('form', { strict, prevent: true });
    await page.click('#btn');
    await page.waitForFunction(() => window.reactFixture.counts.submit);
    await wait(150);
    expect(await counts()).toEqual({ click: 1, submit: 1 });
    expect(await page.evaluate(() => (window as unknown as { alive?: boolean }).alive)).toBe(true);
    // The button requests the submit itself, so `event.submitter` is null; its name and value are in the form data anyway.
    const seen = await page.evaluate(() => window.reactFixture.seen);
    expect(seen.formData).toEqual([
      ['a', '1'],
      ['go', 'v1'],
    ]);
  });

  test('an ancestor onClick that calls preventDefault stops the submit', async () => {
    await mount('form', { strict, prevent: true, stopAncestor: true });
    await page.click('#btn');
    await wait(150);
    expect(await counts()).toEqual({ click: 1, ancestor: 1 });
  });
});

describe.each([false, true])('controlled and uncontrolled value, StrictMode %p', (strict) => {
  const checked = () => page.evaluate(() => (document.getElementById('sw') as HTMLElement & { checked: boolean }).checked);

  test('controlled, onChange ignores the change: the element goes back to the prop', async () => {
    await mount('controlled', { strict, mode: 'revert' });
    expect(await checked()).toBe(false);
    await page.click('#sw');
    await wait();
    expect(await counts()).toEqual({ change: 1 });
    expect(await checked()).toBe(false);
    await page.click('#sw');
    await wait();
    expect(await counts()).toEqual({ change: 2 });
    expect(await checked()).toBe(false);
  });

  /** Starts sampling `el.checked` in every animation frame; the returned stop() gives the distinct values in order. */
  const startSampling = () =>
    page.evaluate(() => {
      const sw = document.getElementById('sw') as HTMLElement & { checked: boolean };
      const w = window as unknown as { __run: boolean; __frames: number; __samples: boolean[] };
      w.__run = true;
      w.__frames = 0;
      w.__samples = [];
      const tick = () => {
        w.__frames++;
        const last = w.__samples[w.__samples.length - 1];
        if (last !== sw.checked) w.__samples.push(sw.checked);
        if (w.__run) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  const stopSampling = () =>
    page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const w = window as unknown as { __run: boolean; __frames: number; __samples: boolean[] };
      w.__run = false;
      return { frames: w.__frames, samples: w.__samples };
    });

  test('controlled, onChange ignores the change: no frame ever shows the refused state', async () => {
    await mount('controlled', { strict, mode: 'revert' });
    await startSampling();
    for (let i = 0; i < 12; i++) await page.click('#sw');
    const { frames, samples } = await stopSampling();
    expect(frames).toBeGreaterThan(12);
    expect(samples).toEqual([false]); // never true in a frame
    expect(await counts()).toEqual({ change: 12 });
    expect(await checked()).toBe(false);
  });

  test('controlled, onChange accepts in a transition: the end state follows (it may flicker on, off, on, like an <input checked> does)', async () => {
    await mount('controlled', { strict, mode: 'transition' });
    await startSampling();
    await page.click('#sw');
    await wait(100);
    const { samples } = await stopSampling();
    expect(await checked()).toBe(true);
    expect(samples[samples.length - 1]).toBe(true);
    await page.click('#sw');
    await wait(100);
    expect(await checked()).toBe(false);
    expect(await counts()).toEqual({ change: 2 });
  });

  test('controlled, onChange sets the state: the element stays changed, onChange fires once', async () => {
    await mount('controlled', { strict, mode: 'accept' });
    await page.click('#sw');
    await wait();
    expect(await checked()).toBe(true);
    expect(await page.evaluate(() => window.reactFixture.seen.state)).toBe(true);
    expect(await counts()).toEqual({ change: 1 });
    await page.click('#sw');
    await wait();
    expect(await checked()).toBe(false);
    expect(await counts()).toEqual({ change: 2 });
  });

  test('controlled, onChange accepts later: the element goes back, then follows the prop', async () => {
    await mount('controlled', { strict, mode: 'async' });
    await page.click('#sw');
    await wait(40);
    expect(await checked()).toBe(false);
    expect(await page.evaluate(() => window.reactFixture.seen.state)).toBe(false);
    await wait(250);
    expect(await checked()).toBe(true);
    expect(await counts()).toEqual({ change: 1 });
  });

  test('uncontrolled (defaultChecked) toggles freely', async () => {
    await mount('controlled', { strict, mode: 'uncontrolled' });
    expect(await checked()).toBe(true);
    await page.click('#sw');
    await wait();
    expect(await checked()).toBe(false);
    await page.click('#sw');
    await wait();
    expect(await checked()).toBe(true);
    expect(await counts()).toEqual({ change: 2 });
  });
});

describe.each([false, true])('a controlled text field (value, input), StrictMode %p', (strict) => {
  // The browser fires the native `input` of the field's inner <input> itself, so the listener of the wrapper
  // on the host runs with no script on the stack: a microtask it queues runs before React's own listener.
  const read = () =>
    page.evaluate(() => {
      const el = document.getElementById('tf') as HTMLElement & { value: string; writes: string[] };
      return { value: el.value, writes: [...el.writes], seen: window.reactFixture.seen.inputValue };
    });

  test('accepting a typed character never puts the old value back: the handler reads the typed value and the element is written only by React', async () => {
    await mount('field', { strict, mode: 'accept' });
    const mounted = (await read()).writes.length; // React's own first assignment, of ''
    await page.locator('#tf input').pressSequentially('abc');
    await wait();
    const r = await read();
    expect(r.seen).toBe('abc');
    expect(r.value).toBe('abc');
    // every write after the mount is a typed prefix that React sets after the commit; none is the old value
    expect(r.writes.slice(mounted).filter((w) => w === '' || !'abc'.startsWith(w))).toEqual([]);
    expect(await counts()).toEqual({ input: 3 });
    expect(reported()).toEqual([]);
  });

  test('ignoring a typed character puts the old value back', async () => {
    await mount('field', { strict, mode: 'revert' });
    await page.locator('#tf input').pressSequentially('ab');
    await wait();
    expect((await read()).value).toBe('');
    expect(await counts()).toEqual({ input: 2 });
  });
});

describe.each([false, true])('refs, StrictMode %p', (strict) => {
  test('the ref is the element: its class from the registry, a method call works', async () => {
    await mount('refs', { strict });
    const r = await page.evaluate(() => {
      const el = window.reactFixture.objectRef.current!;
      return {
        same: el === document.getElementById('sw'),
        instance: el instanceof (customElements.get('glass-switch') as CustomElementConstructor),
        valid: el.checkValidity(),
      };
    });
    expect(r).toEqual({ same: true, instance: true, valid: true });
  });

  test('a callback ref gets the element, its cleanup runs on unmount, and a callback without cleanup gets null', async () => {
    await mount('refs', { strict });
    const before = await page.evaluate(() => ({
      callback: window.reactFixture.seen.callbackEl === document.getElementById('btn'),
      legacy: window.reactFixture.seen.legacyEl === document.getElementById('surface'),
      counts: { ...window.reactFixture.counts },
    }));
    expect(before.callback).toBe(true);
    expect(before.legacy).toBe(true);
    // StrictMode runs a ref callback twice (attach, detach, attach): the cleanups are one fewer than the calls
    expect((before.counts['callback-ref'] ?? 0) - (before.counts['callback-cleanup'] ?? 0)).toBe(1);
    await page.evaluate(() => window.reactFixture.unmount());
    const after = await page.evaluate(() => ({
      legacy: window.reactFixture.seen.legacyEl,
      object: window.reactFixture.objectRef.current,
      counts: { ...window.reactFixture.counts },
    }));
    expect(after.legacy).toBeNull();
    expect(after.object).toBeNull();
    expect(after.counts['callback-ref']).toBe(after.counts['callback-cleanup']);
  });
});

describe.each([false, true])('custom events from a generated wrapper, StrictMode %p', (strict) => {
  const fire = (name: string, detail: unknown) => page.evaluate(([n, d]) => (document.getElementById('te') as HTMLElement & { fire(n: string, d: unknown): void }).fire(n as string, d), [name, detail] as const);

  test('onGlassFoo gets the CustomEvent with its detail, once', async () => {
    await mount('custom', { strict, level: 3 });
    await fire('glass-foo', 42);
    await wait();
    expect(await counts()).toEqual({ 'glass-foo': 1 });
    expect(await page.evaluate(() => ({ custom: window.reactFixture.seen.foo instanceof CustomEvent, detail: (window.reactFixture.seen.foo as CustomEvent).detail }))).toEqual({ custom: true, detail: 42 });
  });

  test('a camelCase prop (onGlassBarBaz) listens to the kebab-case event; no prop name is left as a stray attribute', async () => {
    await mount('custom', { strict });
    await fire('glass-bar-baz', { a: 7 });
    expect(await counts()).toEqual({ 'glass-bar-baz:7': 1 });
    expect(await page.evaluate(() => [...document.getElementById('te')!.getAttributeNames()])).toEqual(['id']);
  });

  test('removing the prop removes the listener; native onClick still works; a property is set', async () => {
    await mount('custom', { strict, level: 3 });
    // `level` has the name of its attribute, so React assigns the property (the element has it)
    expect(await page.evaluate(() => (document.getElementById('te') as HTMLElement & { level: number }).level)).toBe(3);
    await page.evaluate(() => window.reactFixture.update({ noBarBaz: true }));
    await fire('glass-bar-baz', { a: 1 });
    await page.evaluate(() => document.getElementById('te')!.click()); // it has no box for a mouse click
    await wait();
    expect(await counts()).toEqual({ click: 1 });
  });
});

// React 19 listens to its non-delegated events (they do not bubble) only on built-in tags (react-dom
// `setInitialProperties`): on a custom element `onInvalid`, `onToggle`, `onLoad`... are dead, and the wrapper listens itself.
// The list is React's `nonDelegatedEvents` and `mediaEventTypes`. `scroll` and `scrollend` are the exception: React
// does attach those on a custom element (`setPropOnCustomElement`), so the wrapper leaves them to React.
const NON_DELEGATED: [prop: string, event: string][] = [
  ['onInvalid', 'invalid'],
  ['onToggle', 'toggle'],
  ['onBeforeToggle', 'beforetoggle'],
  ['onClose', 'close'],
  ['onCancel', 'cancel'],
  ['onLoad', 'load'],
  ['onError', 'error'],
  ['onAbort', 'abort'],
  ['onCanPlay', 'canplay'],
  ['onCanPlayThrough', 'canplaythrough'],
  ['onDurationChange', 'durationchange'],
  ['onEmptied', 'emptied'],
  ['onEncrypted', 'encrypted'],
  ['onEnded', 'ended'],
  ['onLoadedData', 'loadeddata'],
  ['onLoadedMetadata', 'loadedmetadata'],
  ['onLoadStart', 'loadstart'],
  ['onPause', 'pause'],
  ['onPlay', 'play'],
  ['onPlaying', 'playing'],
  ['onProgress', 'progress'],
  ['onRateChange', 'ratechange'],
  ['onResize', 'resize'],
  ['onSeeked', 'seeked'],
  ['onSeeking', 'seeking'],
  ['onStalled', 'stalled'],
  ['onSuspend', 'suspend'],
  ['onTimeUpdate', 'timeupdate'],
  ['onVolumeChange', 'volumechange'],
  ['onWaiting', 'waiting'],
  ['onScroll', 'scroll'],
  ['onScrollEnd', 'scrollend'],
];

describe('non-delegated events (invalid, toggle, load, media...) on a wrapper', () => {
  const dispatch = (name: string, id = 'sw') =>
    page.evaluate(
      ([n, i]) => {
        const toggle = n === 'toggle' || n === 'beforetoggle';
        document.getElementById(i!)!.dispatchEvent(toggle ? new ToggleEvent(n!, { oldState: 'closed', newState: 'open' }) : new Event(n!));
      },
      [name, id],
    );

  test.each(NON_DELEGATED)('%s fires once, its Capture variant once, a new handler replaces the old one, removing it stops it', async (prop, event) => {
    await mount('nd', { on: [prop], capture: [prop] });
    await dispatch(event);
    await wait(10);
    expect(await counts()).toEqual({ [`${prop}:0`]: 1, [`${prop}Capture`]: 1 });
    await page.evaluate(() => window.reactFixture.update({ gen: 1 }));
    await dispatch(event);
    await wait(10);
    expect(await counts()).toEqual({ [`${prop}:0`]: 1, [`${prop}:1`]: 1, [`${prop}Capture`]: 2 });
    await page.evaluate(() => window.reactFixture.update({ on: [] }));
    await dispatch(event);
    await wait(10);
    expect(await counts()).toEqual({ [`${prop}:0`]: 1, [`${prop}:1`]: 1, [`${prop}Capture`]: 3 });
    expect(reported()).toEqual([]);
  });

  test('a handler added after the first render works', async () => {
    await mount('nd', { on: [] });
    await page.evaluate(() => window.reactFixture.update({ on: ['onToggle'] }));
    await dispatch('toggle');
    expect(await counts()).toEqual({ 'onToggle:0': 1 });
  });

  test('the handler gets the native event: a ToggleEvent for toggle, the target is the element, not a React synthetic event', async () => {
    await mount('nd', { on: ['onToggle', 'onBeforeToggle', 'onLoad'] });
    await dispatch('toggle');
    await dispatch('beforetoggle');
    await dispatch('load');
    const r = await page.evaluate(() => {
      const seen = window.reactFixture.seen as Record<string, { event: Event & { newState?: string; nativeEvent?: unknown }; target: EventTarget }>;
      const sw = document.getElementById('sw');
      return ['onToggle:0', 'onBeforeToggle:0', 'onLoad:0'].map((k) => ({
        k,
        toggle: seen[k]!.event instanceof ToggleEvent,
        newState: seen[k]!.event.newState ?? null,
        target: seen[k]!.target === sw,
        synthetic: 'nativeEvent' in seen[k]!.event,
      }));
    });
    expect(r).toEqual([
      { k: 'onToggle:0', toggle: true, newState: 'open', target: true, synthetic: false },
      { k: 'onBeforeToggle:0', toggle: true, newState: 'open', target: true, synthetic: false },
      { k: 'onLoad:0', toggle: false, newState: null, target: true, synthetic: false },
    ]);
  });

  test('onInvalid: checkValidity of a required switch fires it once (and onInvalidCapture once); a valid switch fires nothing', async () => {
    await mount('nd', { on: ['onInvalid'], capture: ['onInvalid'], required: true });
    expect(await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).checkValidity())).toBe(false);
    expect(await counts()).toEqual({ 'onInvalid:0': 1, onInvalidCapture: 1 });
    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).requestSubmit());
    expect(await counts()).toEqual({ 'onInvalid:0': 2, onInvalidCapture: 2 });
    await page.click('#sw'); // now valid
    await wait();
    expect(await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).checkValidity())).toBe(true);
    expect(await counts()).toEqual({ 'onInvalid:0': 2, onInvalidCapture: 2 });
  });

  test('onToggle and onBeforeToggle: a real popover fires each once', async () => {
    await mount('nd', { on: ['onToggle', 'onBeforeToggle'], capture: ['onToggle'] });
    await page.evaluate(() => {
      const sw = document.getElementById('sw') as HTMLElement;
      sw.setAttribute('popover', 'manual');
      sw.showPopover();
    });
    await wait(60);
    expect(await counts()).toEqual({ 'onToggle:0': 1, 'onBeforeToggle:0': 1, onToggleCapture: 1 });
  });

  describe.each([false, true])('StrictMode %p', (strict) => {
    test('each handler is called once', async () => {
      await mount('nd', { strict, on: ['onInvalid', 'onLoad', 'onPlay'], capture: ['onInvalid'] });
      await dispatch('invalid');
      await dispatch('load');
      await dispatch('play');
      expect(await counts()).toEqual({ 'onInvalid:0': 1, onInvalidCapture: 1, 'onLoad:0': 1, 'onPlay:0': 1 });
    });
  });

  test('after hydration of server HTML every one of them works, once, with its Capture variant', async () => {
    const { NonDelegatedApp } = await import('./react-app');
    const on = NON_DELEGATED.map(([prop]) => prop);
    const html = renderToString(createElement(NonDelegatedApp, { on, capture: on, bump: () => {} }));
    expect(html).not.toContain('onload');
    await page.evaluate(
      async ([h, list]) => {
        document.getElementById('root')!.innerHTML = h as string;
        window.reactFixture.hydrateApp('nd', { on: list as string[], capture: list as string[] });
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      [html, on] as const,
    );
    await wait(100);
    for (const [, event] of NON_DELEGATED) await dispatch(event);
    const want: Record<string, number> = {};
    for (const [prop] of NON_DELEGATED) {
      want[`${prop}:0`] = 1;
      want[`${prop}Capture`] = 1;
    }
    expect(await counts()).toEqual(want);
    expect(reported()).toEqual([]);
  });

  describe('events of children: the handler on the wrapper fires exactly as often as the one on a native <div> in the same place', () => {
    const KIDS: [id: string, event: string][] = [
      ['img', 'error'],
      ['details', 'toggle'],
      ['dialog', 'close'],
      ['dialog', 'cancel'],
      ['video', 'play'],
    ];

    test('a real image load, and events dispatched on an <img>, <details>, <dialog> and <video> child', async () => {
      await mount('children');
      await page.waitForFunction(() => window.reactFixture.counts['nat:load'] && window.reactFixture.counts['host:load']);
      for (const [kid, event] of KIDS) {
        await page.evaluate(([k, e]) => {
          for (const id of ['nat', 'host']) document.getElementById(`${id}-${k}`)!.dispatchEvent(new Event(e!));
        }, [kid, event]);
      }
      await wait();
      const all = await counts();
      const pick = (id: string) => Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(`${id}:`)).map(([k, v]) => [k.slice(id.length + 1), v]));
      expect(pick('nat')).toEqual({ load: 1, error: 1, toggle: 1, close: 1, cancel: 1, play: 1 });
      expect(pick('host')).toEqual(pick('nat'));
    });

    test('a wrapper inside a wrapper: both onLoad handlers see the image load, once each', async () => {
      await mount('nested');
      await page.waitForFunction(() => window.reactFixture.counts['inner:load']);
      await wait();
      expect(await counts()).toEqual({ 'inner:load': 1, 'outer:load': 1 });
    });
  });
});

// form.reset() on a controlled control: the element resets itself (formResetCallback) to its default, a native
// `<input checked={on}>` does not, because React keeps its `checked` attribute equal to the prop. The wrapper does the same.
describe('form.reset()', () => {
  const read = () =>
    page.evaluate(() => ({
      sw: (document.getElementById('sw') as HTMLElement & { checked: boolean }).checked,
      nat: (document.getElementById('nat') as HTMLInputElement | null)?.checked ?? null,
    }));
  const reset = async () => {
    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
    await wait();
  };

  describe.each([false, true])('StrictMode %p', (strict) => {
    test('controlled: the native checkbox keeps the app value, and so does the switch', async () => {
      await mount('reset', { strict, controlled: true });
      expect(await read()).toEqual({ sw: true, nat: true });
      await reset();
      expect(await read()).toEqual({ sw: true, nat: true });
      expect(await counts()).toEqual({ reset: 1 });
    });

    test('controlled, the app value is off: reset keeps it off (a native checkbox goes back to the value it was mounted with, which is worse)', async () => {
      await mount('reset', { strict, controlled: true });
      await page.click('#sw'); // accepted by the app: state off
      await wait();
      expect(await read()).toEqual({ sw: false, nat: false });
      await reset();
      expect((await read()).sw).toBe(false);
    });

    test('uncontrolled (defaultChecked): reset gives the default back, whatever the user did', async () => {
      await mount('reset', { strict, controlled: false });
      await page.click('#sw');
      await wait();
      expect((await read()).sw).toBe(false);
      await reset();
      expect((await read()).sw).toBe(true);
    });

    test('the reset button: at the next frame (before it is painted) the switch has the app value', async () => {
      await mount('reset', { strict, controlled: true });
      // A listener on the window runs after the one of the wrapper (document, capture), so the frame callback it asks
      // for runs after the one of the wrapper: it sees what the frame would paint.
      await page.evaluate(() => {
        const sw = document.getElementById('sw') as HTMLElement & { checked: boolean };
        const w = window as unknown as { __samples: boolean[] };
        w.__samples = [];
        window.addEventListener('reset', () => requestAnimationFrame(() => w.__samples.push(sw.checked)));
      });
      for (let i = 0; i < 6; i++) await page.click('#rs');
      await wait();
      const samples = await page.evaluate(() => (window as unknown as { __samples: boolean[] }).__samples);
      expect(samples).toEqual([true, true, true, true, true, true]);
      expect(await read()).toEqual({ sw: true, nat: true });
      expect(await counts()).toEqual({ reset: 6 });
    });
  });

  test('a reset that is prevented changes nothing, and nothing is enforced either', async () => {
    await mount('reset', { controlled: true, prevent: true });
    await page.evaluate(() => ((document.getElementById('sw') as HTMLElement & { checked: boolean }).checked = false)); // not through the app
    await reset();
    expect(await counts()).toEqual({ reset: 1 });
    expect((await read()).sw).toBe(false); // no reset happened, so the wrapper has nothing to put back
  });

  test('the element follows its form: moved to another form it ignores the reset of the first, and obeys the second', async () => {
    await mount('reset', { controlled: true });
    await page.evaluate(() => document.getElementById('f2')!.append(document.getElementById('sw')!));
    await page.evaluate(() => ((document.getElementById('sw') as HTMLElement & { checked: boolean }).checked = false));
    await reset(); // the first form no longer has the switch
    expect((await read()).sw).toBe(false);
    await page.evaluate(() => (document.getElementById('f2') as HTMLFormElement).reset());
    await wait();
    expect((await read()).sw).toBe(true); // the second form resets it, and the wrapper puts the prop back
  });

  test('server HTML hydrated: a controlled switch behaves as on the client', async () => {
    const { ResetApp } = await import('./react-app');
    const html = renderToString(createElement(ResetApp, { controlled: true, prevent: false, bump: () => {} }));
    await page.evaluate(
      async (h) => {
        document.getElementById('root')!.innerHTML = h;
        window.reactFixture.hydrateApp('reset', { controlled: true });
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      html,
    );
    await wait(100);
    expect(await read()).toEqual({ sw: true, nat: true });
    await reset();
    expect(await read()).toEqual({ sw: true, nat: true });
    // The server printed `checked` (what `checked={true}` can say), so the element's default is on: only the wrapper
    // keeps a later app value of off across a reset.
    await page.click('#sw');
    await wait();
    expect((await read()).sw).toBe(false);
    await reset();
    expect((await read()).sw).toBe(false);
    expect(reported()).toEqual([]);
  });
});

describe('React features around a wrapper', () => {
  const checked = () => page.evaluate(() => (document.getElementById('sw') as HTMLElement & { checked: boolean }).checked);

  test('createPortal: the element is registered, its events fire once, a controlled value that is refused goes back', async () => {
    await mount('portal');
    expect(await page.evaluate(() => customElements.get('glass-switch') !== undefined && document.getElementById('sw')!.parentElement === document.getElementById('under-target'))).toBe(true);
    await page.click('#sw');
    await wait();
    await page.evaluate(() => {
      const sw = document.getElementById('sw')!;
      sw.dispatchEvent(new ToggleEvent('toggle', { oldState: 'closed', newState: 'open' }));
      sw.dispatchEvent(new Event('load'));
    });
    expect(await counts()).toEqual({ change: 1, toggle: 1, load: 1 });
    expect(await checked()).toBe(false);
    expect(reported()).toEqual([]);
  });

  test('a form action: React resets the form when it is done, the controlled switch keeps the app value; useFormStatus still works', async () => {
    await mount('action');
    expect(await checked()).toBe(true);
    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).requestSubmit());
    await page.waitForFunction(() => window.reactFixture.counts.action);
    await wait(250); // the action takes 30 ms; React resets the form after it
    expect(await page.evaluate(() => window.reactFixture.seen.submitted)).toEqual([['n', 'on']]);
    expect((await counts()).pending).toBeGreaterThan(0);
    expect(await checked()).toBe(true);
    expect(reported()).toEqual([]);
  });

  test('Activity: hidden and shown again, the state is kept, the listeners are back, nothing fires twice', async () => {
    await mount('activity');
    await page.click('#sw');
    await wait();
    expect(await checked()).toBe(true);
    await page.evaluate(() => window.reactFixture.update({ hidden: true }));
    await wait();
    await page.evaluate(() => window.reactFixture.update({ hidden: false }));
    await wait();
    expect(await checked()).toBe(true); // the app state was kept
    await page.evaluate(() => document.getElementById('sw')!.dispatchEvent(new ToggleEvent('toggle', { oldState: 'closed', newState: 'open' })));
    expect(await counts()).toEqual({ toggle: 1 });
    await page.click('#sw'); // the change handler works again: the app state follows
    await wait();
    expect(await checked()).toBe(false);
    expect(reported()).toEqual([]);
  });
});

describe('alert buttons', () => {
  test('a `value` prop (set as a property) is what the alert closes with, for a click and for Esc on the cancel button', async () => {
    await mount('alert-value');
    const result = await page.evaluate(async () => {
      const alert = document.getElementById('alert') as HTMLElement & { show(): Promise<boolean>; returnValue: string; open: boolean };
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await alert.show();
      for (let i = 0; i < 10; i++) await frame();
      const closed = new Promise((resolve) => alert.addEventListener('close', resolve, { once: true }));
      document.getElementById('delete')!.click();
      await closed;
      const clicked = alert.returnValue;
      await alert.show();
      for (let i = 0; i < 10; i++) await frame();
      return { clicked, attribute: document.getElementById('delete')!.getAttribute('value') };
    });
    // React 19 sets `value` as a property, so there is no attribute.
    expect(result).toEqual({ clicked: 'delete', attribute: null });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !(document.getElementById('alert') as HTMLElement & { open: boolean }).open);
    expect(await page.evaluate(() => (document.getElementById('alert') as HTMLElement & { returnValue: string }).returnValue)).toBe('keep');
  });
});

describe('action sheet and activity view (S21)', () => {
  test('the action sheet closes with the value of a wrapped button and calls onClose once', async () => {
    await mount('action-sheet');
    const value = await page.evaluate(async () => {
      const sheet = document.getElementById('sheet') as HTMLElement & { show(): Promise<boolean>; returnValue: string };
      await sheet.show();
      const closed = new Promise((resolve) => sheet.addEventListener('close', resolve, { once: true }));
      document.getElementById('save')!.click();
      await closed;
      return sheet.returnValue;
    });
    expect(value).toBe('save');
    expect(await page.evaluate(() => window.reactFixture.counts.close)).toBe(1);
  });

  test('the activity view gets `files` as a property and shares it with its own sheet', async () => {
    await mount('activity-view');
    const activities = await page.evaluate(async () => {
      const view = document.getElementById('view') as HTMLElement & { show(): Promise<boolean>; close(value: string): Promise<boolean> };
      await view.show();
      const labels = [...view.shadowRoot!.querySelectorAll('glass-collection-item')].map((item) => item.textContent!.trim());
      await view.close('x');
      return labels;
    });
    expect(activities).toEqual(['Save']);
    expect(await page.evaluate(() => window.reactFixture.counts.close)).toBe(1);
  });
});

test.each([false, true])('S31: a command palette whose app filters on onInput: one onClick, onClose has the value, StrictMode %p', async (strict) => {
  await mount('palette', { strict });
  const rows = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement & { value: string; keywords: string }>('glass-list-row')].map((row) => [row.value, row.keywords]));
  expect(await rows()).toHaveLength(3);
  await page.evaluate(() => (document.getElementById('palette') as HTMLElement & { show(): Promise<boolean> }).show());
  await page.keyboard.type('zo');
  await page.waitForFunction(() => document.querySelectorAll('glass-list-row').length === 1);
  await wait();
  expect(await rows()).toEqual([['zoom', 'k-zoom']]);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.reactFixture.counts.close === 1);
  await wait();
  expect(await page.evaluate(() => [window.reactFixture.seen.command, window.reactFixture.counts['click-zoom']])).toEqual(['zoom', 1]);
  expect(await rows()).toHaveLength(3);
  expect(reported()).toEqual([]);
});

describe('panel (S22)', () => {
  test('opens at the place and size of its props, leaves the page usable and calls onClose once', async () => {
    await mount('panel');
    const box = await page.evaluate(async () => {
      const panel = document.getElementById('panel') as HTMLElement & { show(): Promise<boolean> };
      await panel.show();
      const dialog = panel.shadowRoot!.querySelector('dialog')!;
      return [dialog.style.getPropertyValue('--_x'), dialog.style.getPropertyValue('--_y'), dialog.offsetWidth, dialog.matches(':modal'), document.activeElement!.id];
    });
    expect(box).toEqual(['40', '30', 300, false, 'field']);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.reactFixture.counts.close === 1);
  });
});

describe.each([false, true])('pop-up button value, StrictMode %p', (strict) => {
  const value = () => page.evaluate(() => (document.getElementById('pop') as HTMLElement & { value: string }).value);
  const choose = async (item: string) => {
    await page.click('#pop');
    await page.waitForFunction(() => document.getElementById('m')!.matches(':popover-open'));
    await page.click(item);
    await wait();
  };

  test('the value prop is the value of the element, its label and its form data', async () => {
    await mount('pop-up', { strict, mode: 'accept' });
    expect(await value()).toBe('p');
    expect(await page.evaluate(() => document.getElementById('pop')!.shadowRoot!.querySelector('.label')!.textContent!.trim())).toBe('Pear');
    expect(await page.evaluate(() => new URLSearchParams(new FormData(document.getElementById('f') as HTMLFormElement) as never).toString())).toBe('fruit=p');
    expect(reported()).toEqual([]);
  });

  test('onChange fires once with the new value (and onInput once); a controlled value that is accepted stays', async () => {
    await mount('pop-up', { strict, mode: 'accept' });
    await choose('#ia');
    expect(await counts()).toEqual({ input: 1, change: 1 });
    expect(await page.evaluate(() => window.reactFixture.seen.value)).toBe('a');
    expect(await value()).toBe('a');
    expect(await page.evaluate(() => document.getElementById('pop')!.shadowRoot!.querySelector('.label')!.textContent!.trim())).toBe('Apple');
    expect(reported()).toEqual([]);
  });

  test('controlled, onChange ignores the change: the element goes back to the prop', async () => {
    await mount('pop-up', { strict, mode: 'revert' });
    await choose('#iz');
    expect(await counts()).toEqual({ input: 1, change: 1 });
    expect(await value()).toBe('p');
    expect(await page.evaluate(() => document.getElementById('pop')!.shadowRoot!.querySelector('.label')!.textContent!.trim())).toBe('Pear');
  });
});

describe('slots', () => {
  test('a child with slot="icon" lands in the icon slot, other children in the default slot', async () => {
    await mount('slots');
    const r = await page.evaluate(() => {
      const icon = document.getElementById('icon')!;
      const btn = document.getElementById('btn')!;
      const label = btn.shadowRoot!.querySelector('slot:not([name])') as HTMLSlotElement;
      return { slot: icon.assignedSlot?.name, label: label.assignedNodes().map((n) => n.textContent) };
    });
    expect(r).toEqual({ slot: 'icon', label: ['Label'] });
  });
});

describe('hydration: values only a property can carry', () => {
  test('a controlled `checked={false}` beats the server `checked` attribute that `defaultChecked` printed', async () => {
    const { ConflictApp } = await import('./react-app');
    const html = renderToString(createElement(ConflictApp));
    expect(html).toContain('CHECKED=""'); // what the server can say: the switch is on
    await page.evaluate(
      async (h) => {
        document.getElementById('root')!.innerHTML = h;
        window.reactFixture.hydrateApp('conflict');
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      html,
    );
    await wait(100);
    expect(await page.evaluate(() => (document.getElementById('sw') as HTMLElement & { checked: boolean }).checked)).toBe(false);
    // Both `defaultChecked` and `checked` is a mix React warns about for an <input> too. Here it is the dev-only
    // attribute warning (the `checked` attribute the server printed for `defaultChecked`); the value is still right.
    const warnings = reported();
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toContain('hydrated but some attributes of the server rendered HTML didn');
    expect(warnings[0]).toContain('<glass-switch');
  });
});

describe('an object value of a property that also has an attribute (GlassBackdrop gradient)', () => {
  const read = () =>
    page.evaluate(() => {
      const el = document.getElementById('bd') as HTMLElement & { gradient: unknown };
      return { same: el.gradient === window.reactFixture.gradient, attr: el.getAttribute('gradient'), html: document.getElementById('root')!.innerHTML };
    });

  test('client render: the property is the very object, the attribute is never "[object Object]"', async () => {
    await mount('backdrop');
    const r = await read();
    expect(r.same).toBe(true);
    expect(r.attr ?? '').not.toContain('[object');
    expect(r.html).not.toContain('[object');
    expect(reported()).toEqual([]);
  });

  test('hydration of the server HTML: the property is the object, no "[object Object]", no warning', async () => {
    const { GradientApp } = await import('./react-app');
    const html = renderToString(createElement(GradientApp));
    expect(html).not.toContain('[object');
    await page.evaluate(
      async (h) => {
        document.getElementById('root')!.innerHTML = h;
        window.reactFixture.hydrateApp('gradient');
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      html,
    );
    await wait(100);
    const r = await read();
    expect(r.same).toBe(true);
    expect(r.attr ?? '').not.toContain('[object');
    expect(r.html).not.toContain('[object');
    expect(reported()).toEqual([]);
  });
});

describe('hydration: a Suspense boundary that hydrates after the shell', () => {
  test('a still dehydrated button upgraded for the shell logs a dev-only attribute warning, and the page ends correct: same elements, no recovery, events work', async () => {
    const { SuspenseApp } = await import('./react-app');
    const html = renderToString(createElement(SuspenseApp));
    expect(html).toContain('id="late"');
    await page.evaluate(
      async (h) => {
        document.getElementById('root')!.innerHTML = h;
        window.reactFixture.hydrateApp('suspense');
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      html,
    );
    await wait(100);
    // The shell is hydrated and its wrapper defined glass-button: the late one is upgraded and writes to its own host.
    expect(await page.evaluate(() => customElements.get('glass-button') !== undefined)).toBe(true);
    expect(reported()).toEqual([]);
    // Keep the host that is in the page before its boundary hydrates: React must adopt it, not replace it.
    await page.evaluate(() => {
      (window as unknown as { __late: Element }).__late = document.getElementById('late')!;
      (window as unknown as { __icon: Element }).__icon = document.getElementById('late-icon')!;
    });
    await page.evaluate(() => window.reactFixture.openGate());
    await wait(150);

    // What React says: only attribute mismatch warnings, about the glass hosts (dev only, the page is not affected).
    const warnings = reported();
    expect(warnings.length).toBeGreaterThan(0);
    for (const w of warnings) {
      expect(w).toContain('hydrated but some attributes of the server rendered HTML didn');
      expect(w).toContain('<glass-');
    }
    const r = await page.evaluate(() => {
      const late = document.getElementById('late') as HTMLElement & { variant: string; controlSize: string };
      const icon = document.getElementById('late-icon') as HTMLElement & { icon: unknown };
      const w = window as unknown as { __late: Element; __icon: Element };
      return {
        sameButton: late === w.__late,
        sameIcon: icon === w.__icon,
        text: late.textContent,
        variant: late.variant,
        variantAttr: late.getAttribute('variant'),
        controlSize: late.controlSize,
        icon: icon.icon === window.reactFixture.tablerHome,
        recoverable: window.reactFixture.seen.recoverable,
      };
    });
    expect(r).toEqual({ sameButton: true, sameIcon: true, text: 'Late', variant: 'glass', variantAttr: 'glass', controlSize: 'small', icon: true, recoverable: [] });
    await page.click('#late');
    await wait();
    expect(await counts()).toEqual({ 'late-click': 1 });
  });
});

describe('hydration: a real mismatch is not hidden', () => {
  test('a text that differs between server and client is recovered by React: the client text wins', async () => {
    const { TextApp } = await import('./react-app');
    const html = renderToString(createElement(TextApp, { label: 'Server' }));
    expect(html).toContain('>Server</glass-button>');
    await page.evaluate(
      async (h) => {
        document.getElementById('root')!.innerHTML = h;
        window.reactFixture.hydrateApp('text', { label: 'Client' });
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      html,
    );
    await wait(150);
    expect(await page.evaluate(() => document.getElementById('btn')!.textContent)).toBe('Client');
    // React saw the mismatch (reported to onRecoverableError of hydrateRoot) and recovered on the client.
    const recoverable = await page.evaluate(() => window.reactFixture.seen.recoverable as string[]);
    expect(recoverable.length).toBeGreaterThan(0);
    expect(recoverable.every((m) => m.includes('Hydration failed') || m.includes("didn't match"))).toBe(true);
  });
});

describe.each([false, true])('hydration of server HTML, StrictMode %p', (strict) => {
  test('no React warning; object properties are set; events work, also the custom one', async () => {
    const { HydrationApp } = await import('./react-app');
    const html = renderToString(createElement(HydrationApp, { icon: tablerHome, under: null, bump: () => {} }));
    // The server wrote no object, no function and no stray attribute.
    expect(html).not.toContain('[object');
    expect(html).not.toContain('onglass');
    // The elements are not defined yet: the wrappers define them while React hydrates, as in an app that
    // loads its script after the HTML.
    await page.evaluate(
      async ([h, s]) => {
        document.getElementById('root')!.innerHTML = h as string;
        window.reactFixture.hydrate({ strict: s as boolean });
        await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
      },
      [html, strict] as const,
    );
    await wait(100);
    expect(reported()).toEqual([]);

    const r = await page.evaluate(() => {
      const icon = document.getElementById('icon') as HTMLElement & { icon: unknown };
      const surface = document.getElementById('surface') as HTMLElement & { under: unknown };
      const btn = document.getElementById('btn') as HTMLElement & { controlSize: string };
      const sw = document.getElementById('sw') as HTMLElement & { checked: boolean };
      return {
        icon: icon.icon === window.reactFixture.tablerHome,
        under: surface.under === document.getElementById('under-target'),
        controlSize: btn.controlSize,
        checked: sw.checked,
        level: (document.getElementById('te') as HTMLElement & { level: number }).level,
      };
    });
    expect(r).toEqual({ icon: true, under: true, controlSize: 'small', checked: true, level: 3 });

    await page.click('#btn');
    await page.click('#sw');
    await page.evaluate(() => (document.getElementById('te') as HTMLElement & { fire(n: string, d: unknown): void }).fire('glass-foo', 5));
    await page.evaluate(() => (document.getElementById('te') as HTMLElement & { fire(n: string, d: unknown): void }).fire('glass-bar-baz', { a: 2 }));
    await wait();
    expect(await counts()).toEqual({ click: 1, 'click-switch': 1, input: 1, change: 1, 'glass-foo:5': 1, 'glass-bar-baz:2': 1 });
    expect(reported()).toEqual([]);
  });
});

describe('scroll view and separator (S04)', () => {
  const defined = () =>
    page.evaluate(() => Object.fromEntries(['glass-scroll-view', 'glass-separator'].map((t) => [t, customElements.get(t) !== undefined])));

  test('W-5 rendering the wrappers registers the elements on first use, not on import', async () => {
    expect(await defined()).toEqual({ 'glass-scroll-view': false, 'glass-separator': false });
    await mount('scroll');
    expect(await defined()).toEqual({ 'glass-scroll-view': true, 'glass-separator': true });
    const upgraded = await page.evaluate(() => document.getElementById('sv') instanceof (customElements.get('glass-scroll-view') as CustomElementConstructor));
    expect(upgraded).toBe(true);
  });

  test('W-1 onScroll and onScrollEnd fire on a real scroll, and edgeEffect reaches the attribute', async () => {
    await mount('scroll');
    expect(await page.evaluate(() => document.getElementById('sv')!.getAttribute('edge-effect'))).toBe('hard');
    await page.evaluate(() => {
      document.getElementById('sv')!.scrollTop = 80;
    });
    await page.waitForFunction(() => (window.reactFixture.counts.scroll ?? 0) >= 1 && (window.reactFixture.counts.scrollend ?? 0) >= 1);
    expect(await page.evaluate(() => document.getElementById('sv')!.scrollTop)).toBe(80);
    expect(reported()).toEqual([]);
  });

  // Does not prove the timing of the tab stop (first frame): React hydrates before the first report.
  test('W-4 hydration of server HTML: no React warning, the overflowing view has its tab stop afterwards, and onScroll works', async () => {
    const { ScrollApp } = await import('./react-app');
    const html = renderToString(createElement(ScrollApp, { bump: () => {} }));
    expect(html).not.toContain('tabindex');
    expect(html).toContain('<glass-scroll-view');
    await page.evaluate(async (h) => {
      document.getElementById('root')!.innerHTML = h;
      window.reactFixture.hydrateApp('scroll', {});
      await Promise.all([...document.querySelectorAll('*')].map((e) => (e as { updateComplete?: Promise<unknown> }).updateComplete));
    }, html);
    await wait(100);
    expect(reported()).toEqual([]);
    // Measured after hydration: the view overflows (12 rows of 30px in 100px) and is a tab stop now.
    await page.waitForFunction(() => document.getElementById('sv')!.getAttribute('tabindex') === '0');
    await page.evaluate(() => {
      document.getElementById('sv')!.scrollTop = 50;
    });
    await page.waitForFunction(() => (window.reactFixture.counts.scroll ?? 0) >= 1);
    expect(reported()).toEqual([]);
  });
});
