// The G3 settings of the colour picker and the colour well (S30) at the four steps (component, <glass-config> area, configure(), default),
// the live switch of the renderer with the picker open, the text on clear glass, and the touch targets of all three controls.
// The size and platform of the wells are in their own test files.
import { describe, expect, test } from 'bun:test';
import { forceCoarsePointer } from './coarse-pointer';
import { colorImageHarness, engineName, type Control } from './color-image-harness';

const t = colorImageHarness();

const settle = () =>
  t.page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
  });
const configure = async (options: Record<string, unknown>) => {
  await t.page.evaluate((o) => window.glassColorImage.configure(o as never), options);
  await settle();
};
const attribute = async (selector: string, name: string, value: string) => {
  await t.page.evaluate(([s, n, v]) => document.querySelector(s!)!.setAttribute(n!, v!), [selector, name, value]);
  await settle();
};

const openWell = async () => {
  await t.page.evaluate(() => (document.querySelector('glass-color-well') as HTMLElement).click());
  await t.page.waitForFunction(() => document.querySelector('glass-color-well')!.shadowRoot!.querySelector('.popover')!.matches(':popover-open'));
  await settle();
};

/** Runs `read` with nothing set, then with each step set on top of the last one. */
async function fourSteps(subject: string, setting: string, name: string, read: () => Promise<string>, values: { initial: string; global: string; area: string; own: string }) {
  expect(await read()).toBe(values.initial);
  await configure({ [setting]: values.global });
  expect(await read()).toBe(values.global);
  await attribute('glass-config', name, values.area);
  expect(await read()).toBe(values.area);
  await attribute(subject, name, values.own);
  expect(await read()).toBe(values.own);
}

describe('glass-color-well', () => {
  const mount = () => t.mount('<glass-config style="display:block;padding:20px 300px"><glass-color-well aria-label="Tint"></glass-color-well></glass-config>');
  const surface = <T>(read: (el: HTMLElement & { activeRenderer: string; glassLevel: string }) => T): Promise<T> =>
    t.page.locator('glass-color-well .popover').evaluate((el, code) => (new Function(`return (${code})(arguments[0])`) as (surface: unknown) => T)(el.shadowRoot!.querySelector('glass-surface')), String(read));

  test('glass-level: thick by default, then configure(), the area, the component', async () => {
    await mount();
    await openWell();
    await fourSteps('glass-color-well', 'glassLevel', 'glass-level', () => surface((el) => el.glassLevel), { initial: 'thick', global: 'thin', area: 'frosted', own: 'regular' });
  });

  // Only Chromium has the svg renderer: the other engines draw css for it.
  test.skipIf(engineName !== 'chromium')('renderer: css by default, then configure(), the area, the component', async () => {
    await mount();
    await openWell();
    await fourSteps('glass-color-well', 'renderer', 'renderer', () => surface((el) => el.activeRenderer), { initial: 'css', global: 'svg', area: 'css', own: 'svg' });
  });

  test('sheet-by: a compact container makes it a sheet, by configure(), the area or the component', async () => {
    const presentation = async () => {
      await openWell();
      const value = await t.page.locator('glass-color-well .popover').getAttribute('data-glass-presentation');
      await t.page.evaluate(() => (document.querySelector('glass-color-well')!.shadowRoot!.querySelector('.popover') as HTMLElement).hidePopover());
      await settle();
      return value;
    };
    // The window is regular (1000 wide), the container compact.
    await t.mount('<div style="container: glass-layout / inline-size; inline-size: 400px"><glass-config><glass-color-well aria-label="Tint"></glass-color-well></glass-config></div>');
    expect(await presentation()).toBe('popover');
    await configure({ sheetBy: 'container' });
    expect(await presentation()).toBe('sheet');
    await attribute('glass-config', 'sheet-by', 'window');
    expect(await presentation()).toBe('popover');
    await attribute('glass-color-well', 'sheet-by', 'container');
    expect(await presentation()).toBe('sheet');
  });

  test('a live switch of the renderer keeps the picker open with its focus and value', async () => {
    // Only Chromium has svg and the software WebGL 2 context here.
    const renderers = engineName === 'chromium' ? ['css', 'svg', 'webgl', 'css'] : ['css', 'css'];
    await t.page.evaluate(() => window.glassColorImage.useWebgl());
    await mount();
    await openWell();
    await t.page.locator('glass-color-well .cell').nth(40).click();
    const snapshot = () =>
      t.page.evaluate(() => {
        const root = document.querySelector('glass-color-well')!.shadowRoot!;
        const picker = root.querySelector('glass-color-picker')!;
        return [(document.querySelector('glass-color-well') as Control).value, root.querySelector('.popover')!.matches(':popover-open'), picker.shadowRoot!.activeElement?.getAttribute('aria-label')];
      });
    const before = await snapshot();
    expect(before[0]).toBe(before[2]!);
    for (const renderer of renderers) {
      await configure({ renderer });
      await t.page.waitForFunction((name) => {
        const el = document.querySelector('glass-color-well')!.shadowRoot!.querySelector('.popover')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string };
        return el.activeRenderer === name && (name !== 'webgl' || window.glassColorImage.getWebglSurfaceMode(el as never) === 'gl');
      }, renderer);
      expect(await snapshot()).toEqual(before);
    }
  });

  test('axe finds nothing in the open picker on every glass level and under Reduce Transparency, in light and dark', async () => {
    await mount();
    await openWell();
    for (const colorScheme of ['light', 'dark']) {
      await configure({ colorScheme, transparency: 'full' });
      for (const level of ['frosted', 'thick', 'regular', 'thin', 'clear']) {
        await attribute('glass-color-well', 'glass-level', level);
        expect(await surface((el) => el.glassLevel)).toBe(level);
        expect(await t.axe()).toEqual([]);
      }
      await configure({ transparency: 'reduced' });
      expect(await t.axe()).toEqual([]);
    }
  }, 60_000);

  test('on dimmed clear glass the texts of the picker are light in light mode too; not under Reduce Transparency or Increase Contrast', async () => {
    await mount();
    await configure({ colorScheme: 'light' });
    await openWell();
    const color = () => t.page.locator('glass-color-well .picker').evaluate((el) => getComputedStyle(el).color);
    const dark = 'rgb(0, 0, 0)';
    expect(await color()).toBe(dark);
    await attribute('glass-color-well', 'glass-level', 'clear');
    expect(await color()).toBe('rgb(255, 255, 255)');
    await configure({ transparency: 'reduced' });
    expect(await color()).toBe(dark);
    await configure({ transparency: 'full', contrast: 'more' });
    expect(await color()).toBe(dark);
  });
});

describe('glass-color-picker', () => {
  const mount = (view: string) => t.mount(`<glass-config><glass-color-picker aria-label="Tint" view="${view}"></glass-color-picker></glass-config>`);
  const state = (prefix: string, names: string[]) =>
    t.page.locator('glass-color-picker').evaluate((el, [p, list]) => (list as string[]).filter((name) => el.matches(`:state(${p}-${name})`)).join(), [prefix, names] as const);

  test('platform, control-size and motion at the four steps', async () => {
    await mount('spectrum');
    await fourSteps('glass-color-picker', 'controlSize', 'control-size', () => state('control-size', ['small', 'medium', 'large']), { initial: 'medium', global: 'small', area: 'large', own: 'small' });
    // It reaches the parts inside.
    expect(await t.page.locator('glass-color-picker .views').evaluate((el) => el.matches(':state(control-size-small)'))).toBe(true);
    await fourSteps('glass-color-picker', 'platform', 'platform', () => state('platform', ['ios', 'macos']), { initial: 'macos', global: 'ios', area: 'macos', own: 'ios' });
    await fourSteps('glass-color-picker', 'motion', 'motion', () => state('motion', ['full', 'reduced', 'none']), { initial: 'full', global: 'none', area: 'reduced', own: 'full' });
  });

  test.skipIf(engineName !== 'chromium')('renderer reaches the glass lens of a pressed slider at the four steps', async () => {
    await mount('sliders');
    const box = (await t.page.locator('glass-color-picker [data-channel="r"] glass-slider').boundingBox())!;
    await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await t.page.mouse.down();
    await settle();
    const lens = () => t.page.locator('glass-color-picker [data-channel="r"] glass-slider glass-surface').evaluate((el) => (el as HTMLElement & { activeRenderer: string }).activeRenderer);
    await fourSteps('glass-color-picker', 'renderer', 'renderer', lens, { initial: 'css', global: 'svg', area: 'css', own: 'svg' });
    await t.page.mouse.up();
  });

  test('systemApis off hides the eyedropper', async () => {
    await t.page.evaluate(() => ((window as unknown as { EyeDropper: unknown }).EyeDropper = class {}));
    await mount('grid');
    const count = () => t.page.locator('glass-color-picker glass-icon-button').count();
    expect(await count()).toBe(1);
    await configure({ systemApis: false });
    expect(await count()).toBe(0);
  });
});

describe('touch targets on a coarse pointer', () => {
  const size = (selector: string) => t.page.locator(selector).first().evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight]);

  for (const platform of ['ios', 'macos']) {
    test(`${platform}: the colour well is 44 wide and high around its own size`, async () => {
      await t.touch();
      await t.mount(`<glass-color-well aria-label="Tint" platform="${platform}" control-size="small"></glass-color-well>`);
      await forceCoarsePointer(t.page, 'glass-color-well');
      const [width, height] = await size('glass-color-well .base > .control');
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBe(44);
      expect(await t.page.locator('glass-color-well').evaluate((el) => (el as HTMLElement).offsetHeight)).toBe(platform === 'ios' ? 24 : 20);
    });

    test(`${platform}: the clear button of the image well has a hit area of 28`, async () => {
      await t.touch();
      await t.mount(`<glass-image-well aria-label="Photo" platform="${platform}"></glass-image-well>`);
      await t.page.evaluate(async () => {
        const el = document.querySelector('glass-image-well') as Control;
        el.file = new File(['x'], 'a.png', { type: 'image/png' });
        await el.updateComplete;
      });
      await forceCoarsePointer(t.page, 'glass-image-well');
      const hit = await t.page.locator('glass-image-well .clear').evaluate((el) => {
        const style = getComputedStyle(el, '::before');
        return [parseFloat(style.width), parseFloat(style.height)];
      });
      expect(hit).toEqual([28, 28]);
    });
  }

  test('ios: the cells of the grid are at least 28, and a tap picks', async () => {
    await t.touch();
    await t.mount('<glass-color-picker aria-label="Tint" platform="ios"></glass-color-picker>');
    const [width, height] = await size('glass-color-picker .cell');
    expect(width).toBeGreaterThanOrEqual(28);
    expect(height).toBeGreaterThanOrEqual(28);
    const cell = t.page.locator('glass-color-picker .cell').nth(30);
    await cell.tap();
    expect(await t.value('glass-color-picker')).toBe((await cell.getAttribute('data-color'))!);
  });
});
