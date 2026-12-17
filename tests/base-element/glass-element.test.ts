// Runs GlassElement in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, beforeAll, beforeEach, afterEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type TestElement = InstanceType<typeof window.GlassTestElement>;

declare global {
  interface Window {
    __defineCalls: number;
  }
}

let browser: Browser;
let page: Page;
let code: string;

beforeAll(async () => {
  // The fixture is bundled with Vite, the same tool as the package build.
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  // Count customElements.define calls from before the core module loads.
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    const original = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      original(...args);
    };
  });
  await page.goto('about:blank'); // init scripts run on navigation
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

test('importing registers nothing; define registers once', async () => {
  const result = await page.evaluate(() => {
    const afterImport = window.__defineCalls;
    window.defineTestElement();
    window.defineTestElement();
    return {
      afterImport,
      afterDefine: window.__defineCalls,
      registered: customElements.get('glass-test-element') === window.GlassTestElement,
    };
  });
  expect(result).toEqual({ afterImport: 0, afterDefine: 1, registered: true });
});

test('an empty test element extends GlassElement and renders', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    await el.updateComplete;
    return {
      isGlass: Object.getPrototypeOf(window.GlassTestElement).name === 'GlassElement',
      hasShadow: !!el.shadowRoot,
    };
  });
  expect(result).toEqual({ isGlass: true, hasShadow: true });
});

test('attributes reflect to properties and back', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    el.setAttribute('label', 'Hi');
    el.setAttribute('control-size', 'large');
    el.setAttribute('platform', 'ios');
    el.setAttribute('active', '');
    await el.updateComplete;
    const fromAttr = [el.label, el.controlSize, el.platform, el.active];
    el.label = 'Bye';
    el.controlSize = 'small';
    el.platform = 'macos';
    el.active = false;
    await el.updateComplete;
    return {
      fromAttr,
      toAttr: [
        el.getAttribute('label'),
        el.getAttribute('control-size'),
        el.getAttribute('platform'),
        el.hasAttribute('active'),
      ],
    };
  });
  expect(result.fromAttr).toEqual(['Hi', 'large', 'ios', true]);
  expect(result.toAttr).toEqual(['Bye', 'small', 'macos', false]);
});

test('a fresh element has no platform or control-size, and still resolves', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    await el.updateComplete;
    return {
      hasPlatform: el.hasAttribute('platform'),
      hasSize: el.hasAttribute('control-size'),
      platform: el.platform,
      controlSize: el.controlSize,
      resolvedPlatform: el.resolvedPlatform,
      resolvedSize: el.resolvedControlSize,
    };
  });
  expect(result.hasPlatform).toBe(false);
  expect(result.hasSize).toBe(false);
  expect(result.platform).toBeUndefined();
  expect(result.controlSize).toBeUndefined();
  expect(['ios', 'macos']).toContain(result.resolvedPlatform);
  expect(result.resolvedSize).toBe('medium');
});

test('custom states show in :state()', async () => {
  const result = await page.evaluate(() => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    const off = el.matches(':state(busy)');
    el.toggleState('busy', true);
    const on = el.matches(':state(busy)');
    el.toggleState('busy', false);
    return { off, on, offAgain: el.matches(':state(busy)') };
  });
  expect(result).toEqual({ off: false, on: true, offAgain: false });
});

test('subclasses reach ElementInternals through the protected getter', async () => {
  const result = await page.evaluate(() => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    let secondAttach = 'no error';
    try {
      el.attachInternals();
    } catch {
      secondAttach = 'throws';
    }
    return {
      isInternals: el.exposedInternals instanceof ElementInternals,
      secondAttach,
    };
  });
  // That `internals` is not public is checked by `typecheck` (@ts-expect-error in fixture.ts).
  expect(result).toEqual({ isInternals: true, secondAttach: 'throws' });
});

test('shadow root uses delegatesFocus', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    await el.updateComplete;
    el.focus();
    return {
      delegates: el.shadowRoot!.delegatesFocus,
      innerFocused: el.shadowRoot!.activeElement?.id,
    };
  });
  expect(result).toEqual({ delegates: true, innerFocused: 'inner' });
});

test('platform hook: explicit value wins over the device', async () => {
  const result = await page.evaluate(() => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    el.platform = 'ios';
    const ios = el.resolvedPlatform;
    el.platform = 'macos';
    const macos = el.resolvedPlatform;
    el.platform = 'auto';
    return { ios, macos, auto: el.resolvedPlatform, coarse: matchMedia('(pointer: coarse)').matches };
  });
  expect(result.ios).toBe('ios');
  expect(result.macos).toBe('macos');
  expect(result.auto).toBe(result.coarse ? 'ios' : 'macos');
});

test('platform hook: touch device is iOS, mouse is macOS, change re-renders, disconnect unlistens', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    // A stand-in for matchMedia('(pointer: coarse)') that we can flip.
    let coarse = true;
    const listeners = new Set<() => void>();
    const fake = {
      get matches() {
        return coarse;
      },
      addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
    };
    const original = window.matchMedia;
    // Only the pointer query is faked. Other queries (window state: display-mode) get the real one.
    window.matchMedia = ((query: string) =>
      query === '(pointer: coarse)' ? fake : original.call(window, query)) as unknown as typeof window.matchMedia;
    try {
      const el = document.createElement('glass-test-element') as TestElement;
      document.body.append(el);
      await el.updateComplete;
      const touch = el.resolvedPlatform;
      const listening = listeners.size;

      let updates = 0;
      const requestUpdate = el.requestUpdate.bind(el);
      el.requestUpdate = (...args: Parameters<typeof el.requestUpdate>) => {
        updates++;
        return requestUpdate(...args);
      };
      coarse = false;
      listeners.forEach((fn) => fn());
      const mouse = el.resolvedPlatform;
      const updatesAuto = updates;

      el.platform = 'ios';
      await el.updateComplete;
      updates = 0;
      listeners.forEach((fn) => fn());
      const updatesExplicit = updates;

      el.remove();
      return { touch, listening, mouse, updatesAuto, updatesExplicit, afterRemove: listeners.size };
    } finally {
      window.matchMedia = original;
    }
  });
  expect(result).toEqual({
    touch: 'ios',
    listening: 1,
    mouse: 'macos',
    updatesAuto: 1,
    updatesExplicit: 0,
    afterRemove: 0,
  });
});

test('platform hook: removed or invalid platform still follows the device and re-renders', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    let coarse = true;
    const listeners = new Set<() => void>();
    const fake = {
      get matches() {
        return coarse;
      },
      addEventListener: (_type: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_type: string, fn: () => void) => listeners.delete(fn),
    };
    const original = window.matchMedia;
    window.matchMedia = ((query: string) =>
      query === '(pointer: coarse)' ? fake : original.call(window, query)) as unknown as typeof window.matchMedia;
    try {
      const el = document.createElement('glass-test-element') as TestElement;
      el.setAttribute('platform', 'macos');
      document.body.append(el);
      await el.updateComplete;
      let updates = 0;
      const requestUpdate = el.requestUpdate.bind(el);
      el.requestUpdate = (...args: Parameters<typeof el.requestUpdate>) => {
        updates++;
        return requestUpdate(...args);
      };
      const flip = async (to: boolean) => {
        coarse = to;
        updates = 0;
        listeners.forEach((fn) => fn());
        await el.updateComplete;
        return { platform: el.resolvedPlatform, updates };
      };
      const explicit = await flip(true);
      el.removeAttribute('platform');
      await el.updateComplete;
      const removed = await flip(false);
      el.setAttribute('platform', 'android');
      await el.updateComplete;
      const invalid = await flip(true);
      return { explicit, removed, invalid };
    } finally {
      window.matchMedia = original;
    }
  });
  expect(result).toEqual({
    explicit: { platform: 'macos', updates: 0 },
    removed: { platform: 'macos', updates: 1 },
    invalid: { platform: 'ios', updates: 1 },
  });
});

test('control size: unknown or removed values resolve to medium', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    el.setAttribute('control-size', 'large');
    await el.updateComplete;
    const large = el.resolvedControlSize;
    el.setAttribute('control-size', 'huge');
    await el.updateComplete;
    const huge = el.resolvedControlSize;
    el.setAttribute('control-size', 'small');
    el.removeAttribute('control-size');
    await el.updateComplete;
    return { large, huge, removed: el.resolvedControlSize, value: el.controlSize };
  });
  expect(result).toEqual({ large: 'large', huge: 'medium', removed: 'medium', value: null });
});

test('config hook subscribes on connect and unsubscribes on disconnect', async () => {
  const result = await page.evaluate(() => {
    window.defineTestElement();
    const el = document.createElement('glass-test-element') as TestElement;
    document.body.append(el);
    const connected = [el.configSubscribed, el.configUnsubscribed];
    el.remove();
    return { connected, disconnected: [el.configSubscribed, el.configUnsubscribed] };
  });
  expect(result.connected).toEqual([1, 0]);
  expect(result.disconnected).toEqual([1, 1]);
});

/** The duration, easing and motion states of the plain CSS transition of the test element. */
const readTransition = (id: string) =>
  page.evaluate((elementId) => {
    const el = document.getElementById(elementId) as TestElement;
    const inner = el.shadowRoot!.getElementById('inner')!;
    const style = getComputedStyle(inner);
    const states = ['motion-full', 'motion-reduced', 'motion-none'].filter((state) => el.matches(`:state(${state})`));
    return { duration: style.transitionDuration, linear: style.transitionTimingFunction.startsWith('linear('), states };
  }, id);

const MOTION_HOSTS = `
  <glass-test-element id="auto"></glass-test-element>
  <glass-test-element id="full" motion="full"></glass-test-element>
  <glass-test-element id="reduced" motion="reduced"></glass-test-element>
  <glass-test-element id="none" motion="none"></glass-test-element>`;

async function mountMotionHosts(): Promise<void> {
  await page.evaluate(async (markup) => {
    window.defineTestElement();
    document.body.innerHTML = markup;
    await Promise.all([...document.querySelectorAll<TestElement>('glass-test-element')].map((el) => el.updateComplete));
  }, MOTION_HOSTS);
}

test('plain CSS transitions on --glass-motion-* tokens follow the motion setting (G5)', async () => {
  await mountMotionHosts();
  expect(await readTransition('auto')).toEqual({ duration: '0.697s', linear: true, states: ['motion-full'] });
  expect(await readTransition('full')).toEqual({ duration: '0.697s', linear: true, states: ['motion-full'] });
  // Reduced: the spring tokens take the fade token (441 ms, no overshoot).
  expect(await readTransition('reduced')).toEqual({ duration: '0.441s', linear: true, states: ['motion-reduced'] });
  expect(await readTransition('none')).toEqual({ duration: '0s', linear: true, states: ['motion-none'] });
});

test('motion auto follows prefers-reduced-motion live, and a changed attribute updates the states', async () => {
  await mountMotionHosts();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.getElementById('auto')!.matches(':state(motion-reduced)'), undefined, { timeout: 3000 });
  expect(await readTransition('auto')).toEqual({ duration: '0.441s', linear: true, states: ['motion-reduced'] });
  // `motion="full"` ignores the query.
  expect(await readTransition('full')).toEqual({ duration: '0.697s', linear: true, states: ['motion-full'] });
  await page.evaluate(async () => {
    const el = document.getElementById('full') as TestElement;
    el.setAttribute('motion', 'none');
    await el.updateComplete;
  });
  expect(await readTransition('full')).toEqual({ duration: '0s', linear: true, states: ['motion-none'] });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => document.getElementById('auto')!.matches(':state(motion-full)'), undefined, { timeout: 3000 });
  expect(await readTransition('auto')).toEqual({ duration: '0.697s', linear: true, states: ['motion-full'] });
});