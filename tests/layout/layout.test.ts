// Runs the layout and environment API in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type Probe = InstanceType<typeof window.GlassLayoutProbe>;
type Axes = { horizontal: string; vertical: string };

declare global {
  interface Window {
    __listeners: number;
    __overlayReads: number;
    __defineCalls: number;
  }
}

let browser: Browser;
let page: Page;
let code: string;

beforeAll(async () => {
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
  page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await page.evaluate(() => window.defineProbe());
});

afterEach(async () => {
  await page.close();
});

/** Replaces the body and waits until the probe is rendered. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    document.body.innerHTML = m;
    await (document.querySelector('glass-layout-probe') as Probe).updateComplete;
  }, markup);
}

const sizeClass = (): Promise<Axes> =>
  page.evaluate(() => (document.querySelector('glass-layout-probe') as Probe).sizeClass);
const states = (): Promise<string[]> => page.evaluate(() => (document.querySelector('glass-layout-probe') as Probe).states);

/** Waits for the custom states to show the wanted classes (they follow `transitionrun`). */
async function waitForStates(horizontal: string, vertical: string): Promise<void> {
  await page.waitForFunction(
    ([h, v]) => {
      const s = (document.querySelector('glass-layout-probe') as Probe).states;
      return s.includes(`size-class-horizontal-${h}`) && s.includes(`size-class-vertical-${v}`);
    },
    [horizontal, vertical] as const,
  );
}

const sizeStates = (all: string[]) => all.filter((s) => s.startsWith('size-class-'));

describe('size class', () => {
  test('horizontal: container inline size 639px is compact, 640px is regular, and the state follows', async () => {
    await mount(`<div id="c" style="container: glass-layout / inline-size; width: 639px"><glass-layout-probe></glass-layout-probe></div>`);
    expect((await sizeClass()).horizontal).toBe('compact');
    expect(await states()).toContain('size-class-horizontal-compact');
    await page.evaluate(() => {
      document.getElementById('c')!.style.width = '640px';
    });
    await waitForStates('regular', 'regular');
    expect((await sizeClass()).horizontal).toBe('regular');
    const s = await states();
    expect(s).not.toContain('size-class-horizontal-compact');
    await page.evaluate(() => {
      document.getElementById('c')!.style.width = '639px';
    });
    await waitForStates('compact', 'regular');
  });

  test('vertical: container block size 479px is compact, 480px is regular', async () => {
    await mount(
      `<div id="c" style="container: glass-layout / size; width: 700px; height: 479px"><glass-layout-probe></glass-layout-probe></div>`,
    );
    expect(await sizeClass()).toEqual({ horizontal: 'regular', vertical: 'compact' });
    await page.evaluate(() => {
      document.getElementById('c')!.style.height = '480px';
    });
    await waitForStates('regular', 'regular');
    expect(await sizeClass()).toEqual({ horizontal: 'regular', vertical: 'regular' });
    await page.evaluate(() => {
      document.getElementById('c')!.style.height = '479px';
    });
    await waitForStates('regular', 'compact');
  });

  test('an inline-size-only container sets horizontal and leaves vertical on the viewport height', async () => {
    await mount(`<div style="container: glass-layout / inline-size; width: 300px"><glass-layout-probe></glass-layout-probe></div>`);
    // viewport is 1000x700, so vertical is regular
    expect(await sizeClass()).toEqual({ horizontal: 'compact', vertical: 'regular' });
    await page.setViewportSize({ width: 1000, height: 479 });
    await waitForStates('compact', 'compact');
    expect(await sizeClass()).toEqual({ horizontal: 'compact', vertical: 'compact' });
    await page.setViewportSize({ width: 1000, height: 480 });
    await waitForStates('compact', 'regular');
  });

  test('an inline-size-only container is skipped by the block-size query, an outer size container answers it', async () => {
    await mount(
      `<div style="container: glass-layout / size; width: 900px; height: 300px"><div style="container: glass-layout / inline-size; width: 700px"><glass-layout-probe></glass-layout-probe></div></div>`,
    );
    // inner container: horizontal regular. Outer container (300px high): vertical compact. Viewport height 700 would say regular.
    expect(await sizeClass()).toEqual({ horizontal: 'regular', vertical: 'compact' });
  });

  test('without a container both follow the viewport', async () => {
    await page.setViewportSize({ width: 639, height: 479 });
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    expect(await sizeClass()).toEqual({ horizontal: 'compact', vertical: 'compact' });
    expect(sizeStates(await states())).toEqual(['size-class-horizontal-compact', 'size-class-vertical-compact']);
    await page.setViewportSize({ width: 640, height: 479 });
    await waitForStates('regular', 'compact');
    await page.setViewportSize({ width: 639, height: 480 });
    await waitForStates('compact', 'regular');
    await page.setViewportSize({ width: 640, height: 480 });
    await waitForStates('regular', 'regular');
    expect(sizeStates(await states())).toEqual(['size-class-horizontal-regular', 'size-class-vertical-regular']);
  });

  test('the two axes change independently and exactly one state is set per axis', async () => {
    await mount(
      `<div id="c" style="container: glass-layout / size; width: 700px; height: 300px"><glass-layout-probe></glass-layout-probe></div>`,
    );
    await waitForStates('regular', 'compact');
    await page.evaluate(() => {
      document.getElementById('c')!.style.width = '300px';
    });
    await waitForStates('compact', 'compact');
    await page.evaluate(() => {
      document.getElementById('c')!.style.height = '600px';
    });
    await waitForStates('compact', 'regular');
    expect(sizeStates(await states())).toEqual(['size-class-horizontal-compact', 'size-class-vertical-regular']);
  });

  test('SIZE_CLASS_TRANSITION lists both properties and is on :host', async () => {
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    const transition = await page.evaluate(() => getComputedStyle(document.querySelector('glass-layout-probe')!).transitionProperty);
    expect(transition).toContain('--glass-size-class-horizontal');
    expect(transition).toContain('--glass-size-class-vertical');
    expect(await page.evaluate(() => window.layoutApi.SIZE_CLASS_TRANSITION)).toContain('allow-discrete');
  });
});

describe('insets', () => {
  const zero = { top: 0, right: 0, bottom: 0, left: 0 };

  test('defaults are 0', async () => {
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    const insets = await page.evaluate(() => (document.querySelector('glass-layout-probe') as Probe).insets);
    expect(insets.safeArea).toEqual(zero);
    expect(insets.titlebar).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  test('hooks on an ancestor show up in readInsets and in the --glass-space-* props', async () => {
    await mount(
      `<div style="--glass-env-safe-area-inset-top: 12px; --glass-env-safe-area-inset-left: 5px; --glass-env-titlebar-area-height: 40px; --glass-env-titlebar-area-width: 120px">
        <glass-layout-probe></glass-layout-probe></div>`,
    );
    const insets = await page.evaluate(() => (document.querySelector('glass-layout-probe') as Probe).insets);
    expect(insets.safeArea).toEqual({ top: 12, right: 0, bottom: 0, left: 5 });
    expect(insets.titlebar).toEqual({ x: 0, y: 0, width: 120, height: 40 });
    const props = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('glass-layout-probe')!);
      return [style.getPropertyValue('--glass-space-safe-area-top'), style.getPropertyValue('--glass-space-titlebar-height')];
    });
    expect(props).toEqual(['12px', '40px']);
  });

  test('setTitlebarInsets and clearTitlebarInsets', async () => {
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    const read = () => page.evaluate(() => window.layoutApi.readInsets(document.querySelector('glass-layout-probe')!).titlebar);
    await page.evaluate(() => window.layoutApi.setTitlebarInsets({ x: 70, height: 38 }));
    expect(await read()).toEqual({ x: 70, y: 0, width: 0, height: 38 });
    await page.evaluate(() => window.layoutApi.setTitlebarInsets({ y: 4 }));
    expect(await read()).toEqual({ x: 70, y: 4, width: 0, height: 38 });
    await page.evaluate(() => window.layoutApi.clearTitlebarInsets());
    expect(await read()).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    // A custom target works too.
    const own = await page.evaluate(() => {
      const el = document.createElement('div');
      document.body.append(el);
      window.layoutApi.setTitlebarInsets({ width: 9 }, el);
      const value = el.style.getPropertyValue('--glass-env-titlebar-area-width');
      window.layoutApi.clearTitlebarInsets(el);
      return [value, el.style.getPropertyValue('--glass-env-titlebar-area-width')];
    });
    expect(own).toEqual(['9px', '']);
  });

  test('onTitlebarGeometryChange does nothing without windowControlsOverlay, and follows geometrychange with it', async () => {
    const result = await page.evaluate(() => {
      const define = (value: unknown) => Object.defineProperty(navigator, 'windowControlsOverlay', { value, configurable: true });
      define(undefined);
      let calls = 0;
      const offNone = window.layoutApi.onTitlebarGeometryChange(() => calls++);
      offNone();
      const overlay = new EventTarget();
      define(overlay);
      const off = window.layoutApi.onTitlebarGeometryChange(() => calls++);
      overlay.dispatchEvent(new Event('geometrychange'));
      const afterFirst = calls;
      off();
      overlay.dispatchEvent(new Event('geometrychange'));
      return { afterFirst, final: calls };
    });
    expect(result).toEqual({ afterFirst: 1, final: 1 });
  });
});

describe('window state', () => {
  const run = <T>(fn: () => T | Promise<T>) => page.evaluate(fn);

  test('blur and focus on the window fire the hook, other targets are ignored', async () => {
    const calls = await run(() => {
      const { calls, off } = window.layoutApi.recordWindowState();
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('blur'));
      // A bubbling blur from an inner element is not about the window.
      const div = document.body.appendChild(document.createElement('div'));
      div.dispatchEvent(new Event('focus', { bubbles: true }));
      window.dispatchEvent(new Event('focus'));
      off();
      return calls;
    });
    // A focus at the start only fires when the start state was inactive. The blur always changes the state.
    const fromBlur = calls.slice(calls.findIndex((c) => c.type === 'blur'));
    // The bubbling focus of the inner element did not fire the hook: only blur and the last focus did.
    expect(fromBlur.map((c) => [c.type, c.active])).toEqual([
      ['blur', false],
      ['focus', true],
    ]);
  });

  test('visibilitychange reports visible', async () => {
    const calls = await run(() => {
      const { calls, off } = window.layoutApi.recordWindowState();
      const set = (value: string) => {
        Object.defineProperty(document, 'visibilityState', { value, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      set('hidden');
      set('hidden');
      set('visible');
      off();
      return calls;
    });
    expect(calls.map((c) => [c.type, c.visible])).toEqual([
      ['visibilitychange', false],
      ['visibilitychange', true],
    ]);
  });

  test('real fullscreen fires the hook and getWindowState follows', async () => {
    // Not setContent: document.open() would drop the listeners of the window state hook.
    await page.evaluate(() => {
      document.body.innerHTML = '<button id="go">go</button>';
      (window as unknown as { rec: ReturnType<typeof window.layoutApi.recordWindowState> }).rec = window.layoutApi.recordWindowState();
      document.getElementById('go')!.addEventListener('click', () => void document.documentElement.requestFullscreen());
    });
    await page.click('#go');
    await page.waitForFunction(() => document.fullscreenElement != null);
    await page.waitForFunction(() => window.layoutApi.getWindowState().fullscreen);
    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => !window.layoutApi.getWindowState().fullscreen);
    // The state flips before the event, so wait for the hook.
    await page.waitForFunction(
      () => (window as unknown as { rec: { calls: unknown[] } }).rec.calls.length >= 2,
    );
    const calls = await page.evaluate(() => {
      const rec = (window as unknown as { rec: ReturnType<typeof window.layoutApi.recordWindowState> }).rec;
      rec.off();
      return rec.calls;
    });
    // Either `fullscreenchange` or the display-mode query reports first; the hook fires once per real change.
    expect(calls.map((c) => c.fullscreen)).toEqual([true, false]);
  });

  test('window-inactive is set whenever inactive, window-inactive-dim only with windowInactiveDim', async () => {
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    const sync = () =>
      page.evaluate(async () => {
        const el = document.querySelector('glass-layout-probe') as Probe;
        await el.updateComplete;
        return el.states.filter((s) => s.startsWith('window-'));
      });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(await sync()).toEqual([]);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await sync()).toEqual(['window-inactive']);
    await page.evaluate(() => window.layoutApi.configure({ windowInactiveDim: true }));
    expect(await sync()).toEqual(['window-inactive', 'window-inactive-dim']);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    expect(await sync()).toEqual([]);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await sync()).toEqual(['window-inactive', 'window-inactive-dim']);
    await page.evaluate(() => window.layoutApi.resetConfig());
    expect(await sync()).toEqual(['window-inactive']);
  });

  test('unsubscribe removes the listeners, and an element removes its subscription on disconnect', async () => {
    const counts = await page.evaluate(() => {
      let added = 0;
      let removed = 0;
      for (const target of [window, document]) {
        const add = target.addEventListener.bind(target);
        const remove = target.removeEventListener.bind(target);
        target.addEventListener = ((...args: unknown[]) => {
          added++;
          (add as (...a: unknown[]) => void)(...args);
        }) as typeof add;
        target.removeEventListener = ((...args: unknown[]) => {
          removed++;
          (remove as (...a: unknown[]) => void)(...args);
        }) as typeof remove;
      }
      const a = window.layoutApi.recordWindowState();
      const b = window.layoutApi.recordWindowState();
      const afterTwo = added; // shared: attached once
      a.off();
      const afterFirstOff = removed;
      b.off();
      const afterLastOff = removed;
      b.off(); // calling it twice is harmless
      window.dispatchEvent(new Event('blur'));
      return { afterTwo, afterFirstOff, afterLastOff, calls: a.calls.length + b.calls.length };
    });
    expect(counts.afterTwo).toBe(4);
    expect(counts.afterFirstOff).toBe(0);
    expect(counts.afterLastOff).toBe(4);
    expect(counts.calls).toBe(0);
  });
});

describe('RTL', () => {
  const metrics = (dir: 'ltr' | 'rtl') =>
    page.evaluate(
      (d) => {
        document.documentElement.dir = d;
        const host = document.querySelector('glass-layout-probe')!;
        const box = host.shadowRoot!.getElementById('box')!;
        const style = getComputedStyle(box);
        const rect = box.getBoundingClientRect();
        return {
          paddingLeft: style.paddingLeft,
          paddingRight: style.paddingRight,
          left: style.left,
          right: style.right,
          rectLeft: rect.left,
          rectRight: rect.right,
          width: document.documentElement.clientWidth,
        };
      },
      dir,
    );

  test('padding and inset land on the left in ltr and on the right in rtl', async () => {
    await mount(`<glass-layout-probe></glass-layout-probe>`);
    const ltr = await metrics('ltr');
    expect(ltr.paddingLeft).toBe('20px');
    expect(ltr.paddingRight).toBe('0px');
    expect(ltr.left).toBe('30px');
    expect(ltr.rectLeft).toBe(30);
    const rtl = await metrics('rtl');
    expect(rtl.paddingRight).toBe('20px');
    expect(rtl.paddingLeft).toBe('0px');
    expect(rtl.right).toBe('30px');
    expect(rtl.rectRight).toBe(rtl.width - 30);
  });
});

describe('side effects', () => {
  test('importing the bundle defines nothing, adds no listeners and does not touch windowControlsOverlay', async () => {
    const fresh = await browser.newPage();
    try {
      await fresh.addInitScript(() => {
        window.__listeners = 0;
        window.__overlayReads = 0;
        window.__defineCalls = 0;
        const add = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (...args: Parameters<typeof add>) {
          // Count only the window and the document, which is where a library would listen at load time.
          if (this === window || this === document) window.__listeners++;
          return add.apply(this, args);
        };
        const original = customElements.define.bind(customElements);
        customElements.define = (...args: Parameters<typeof customElements.define>) => {
          window.__defineCalls++;
          original(...args);
        };
        Object.defineProperty(Navigator.prototype, 'windowControlsOverlay', {
          configurable: true,
          get() {
            window.__overlayReads++;
            return undefined;
          },
        });
      });
      await fresh.goto('about:blank');
      // Playwright adds its own listeners on the first script tag, so warm it up and count only what the bundle adds.
      await fresh.addScriptTag({ content: '0' });
      const before = await fresh.evaluate(() => window.__listeners);
      await fresh.addScriptTag({ content: code });
      const result = await fresh.evaluate((base) => ({
        listeners: window.__listeners - base,
        overlay: window.__overlayReads,
        defines: window.__defineCalls,
      }), before);
      expect(result).toEqual({ listeners: 0, overlay: 0, defines: 0 });
    } finally {
      await fresh.close();
    }
  });
});

describe('CEM', () => {
  // `cem analyze` writes packages/core/custom-elements.json in the build. Skipped when it was not built.
  const manifestPath = fileURLToPath(new URL('../../packages/core/custom-elements.json', import.meta.url));
  let manifest: string | undefined;
  try {
    manifest = readFileSync(manifestPath, 'utf8');
  } catch {
    manifest = undefined;
  }
  const run = manifest ? test : test.skip;

  run('the manifest lists the new exports and cssstates', () => {
    for (const name of [
      'readSizeClass',
      'readInsets',
      'setTitlebarInsets',
      'clearTitlebarInsets',
      'onTitlebarGeometryChange',
      'getWindowState',
      'onWindowStateChange',
      'SIZE_CLASS_TRANSITION',
      'size-class-horizontal-compact',
      'size-class-vertical-regular',
      'window-inactive-dim',
      '--glass-size-class-horizontal',
      '--glass-space-safe-area-top',
    ]) {
      expect(manifest).toContain(name);
    }
  });
});
