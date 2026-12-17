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
      Object.fromEntries(['glass-switch', 'glass-button', 'glass-spinner'].map((t) => [t, customElements.get(t) !== undefined])),
    );
  test('importing the wrappers registers nothing; rendering one registers only its element', async () => {
    // The page has loaded the bundle, which imports every wrapper of packages/react.
    expect(await defined()).toEqual({ 'glass-switch': false, 'glass-button': false, 'glass-spinner': false });
    await mount('events'); // renders only GlassSwitch
    expect(await defined()).toEqual({ 'glass-switch': true, 'glass-button': false, 'glass-spinner': false });
  });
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

  test('an attribute-only boolean is "" when true and gone when false or null', async () => {
    await mount('props', { gestures: true });
    const has = () => page.evaluate(() => [document.getElementById('btn')!.getAttribute('gestures'), document.getElementById('btn')!.hasAttribute('gestures')]);
    expect(await has()).toEqual(['', true]);
    await page.evaluate(() => window.reactFixture.update({ gestures: false }));
    expect(await has()).toEqual([null, false]);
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
