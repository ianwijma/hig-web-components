// glass-slider (S23): value model, form, keys, pointer, lens, motion, settings, colours.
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

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./slider-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context (the lens test with `renderer="webgl"`).
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Sl = HTMLElement & {
  value: string;
  defaultValue: string;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formStateRestoreCallback(state: string, mode: 'restore' | 'autocomplete'): void;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSlider.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-slider')].map((e) => (e as Sl).updateComplete));
  }, markup);
}

/** iOS, 300 px wide: the thumb is 38 px, so the thumb centre travels 262 px, from x + 19 to x + 281. */
const BASE = 'platform="ios" style="inline-size:300px;margin:40px"';

const formData = (selector = 'form') =>
  page.evaluate((s) => [...new FormData(document.querySelector(s) as HTMLFormElement).entries()], selector);

const value = (index = 0) => page.evaluate((i) => (document.querySelectorAll('glass-slider')[i] as Sl).value, index);

/** The horizontal middle of the thumb, in page px. */
const thumbCentre = (index = 0) =>
  page.evaluate((i) => {
    const box = document.querySelectorAll('glass-slider')[i]!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect();
    return box.left + box.width / 2;
  }, index);

/** Records `input`, `change` and `invalid` on the first slider, with the `value` the host showed at that moment. */
function record(): Promise<void> {
  return page.evaluate(() => {
    const el = document.querySelector('glass-slider') as Sl;
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change', 'invalid']) el.addEventListener(type, () => log.push(`${type}:${el.value}`));
  });
}

const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

/** Waits until `ms` of page time have passed, on animation frames. */
async function elapsed(ms: number): Promise<void> {
  const start = await page.evaluate(() => performance.now());
  await page.waitForFunction(([from, span]) => performance.now() - from! >= span!, [start, ms] as const, { polling: 'raf' });
}

test('the wrapped input is a native range with the slider role, named by its label', async () => {
  await mount('<label for="s">Volume</label><glass-slider id="s" min="0" max="10" step="0.5" value="4"></glass-slider>');
  const input = await page.evaluate(() => {
    const control = document.querySelector('glass-slider')!.shadowRoot!.querySelector('input')!;
    return { type: control.type, min: control.min, max: control.max, step: control.step, part: control.getAttribute('part') };
  });
  expect(input).toMatchObject({ type: 'range', min: '0', max: '10', step: '0.5', part: 'input' });
  // A range input has the slider role natively; the role is exposed by the browser.
  expect(await page.getByRole('slider', { name: 'Volume' }).count()).toBe(1);
  expect(await page.locator('glass-slider').evaluate((el) => (el as Sl).value)).toBe('4');
});

test('the name follows aria-label on the host', async () => {
  await mount('<glass-slider aria-label="Brightness"></glass-slider>');
  expect(await page.getByRole('slider', { name: 'Brightness' }).count()).toBe(1);
});

test('the value attribute is the default, the property is the current value, and an empty slider sits in the middle', async () => {
  await mount('<glass-slider id="a" value="30"></glass-slider><glass-slider id="b"></glass-slider><glass-slider id="c" min="10" max="20" value="99"></glass-slider>');
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-slider')].map((e) => (e as Sl).value))).toEqual(['30', '50', '20']);
  const after = await page.evaluate(async () => {
    const a = document.querySelector('#a') as Sl;
    a.value = '70';
    await a.updateComplete;
    const input = a.shadowRoot!.querySelector('input')!.value;
    a.setAttribute('value', '10');
    await a.updateComplete;
    return { value: a.value, input, defaultValue: a.defaultValue };
  });
  // Setting the attribute after the property does not change the current value.
  expect(after).toEqual({ value: '70', input: '70', defaultValue: '10' });
});

test('min, max and step clamp and snap the value', async () => {
  await mount('<glass-slider min="0" max="10" step="2"></glass-slider>');
  const values = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    const out: string[] = [];
    for (const raw of ['5', '-3', '99', '7']) {
      el.value = raw;
      out.push(el.value);
    }
    el.setAttribute('max', '6');
    await el.updateComplete;
    out.push(el.value);
    return out;
  });
  expect(values).toEqual(['6', '0', '10', '8', '6']);
});

test('the thumb follows the pointer 1:1 with step any, left to right', async () => {
  await mount(`<glass-slider ${BASE} step="any" value="50"></glass-slider>`);
  const start = await thumbCentre();
  await page.mouse.move(start, 60);
  await page.mouse.down();
  for (const dx of [10, 25, 60, 90, -20]) {
    await page.mouse.move(start + dx, 62, { steps: 3 });
    expect(Math.abs((await thumbCentre()) - (start + dx))).toBeLessThan(1);
  }
  await page.mouse.up();
});

test('the thumb follows the pointer 1:1 with step any, right to left', async () => {
  await mount(`<glass-slider ${BASE} dir="rtl" step="any" value="50"></glass-slider>`);
  const start = await thumbCentre();
  const before = parseFloat(await value());
  await page.mouse.move(start, 60);
  await page.mouse.down();
  for (const dx of [30, 70, -40]) {
    await page.mouse.move(start + dx, 62, { steps: 3 });
    expect(Math.abs((await thumbCentre()) - (start + dx))).toBeLessThan(1);
  }
  await page.mouse.move(start + 60, 62, { steps: 3 });
  await page.mouse.up();
  // Toward the right is toward the minimum in right-to-left text.
  expect(parseFloat(await value())).toBeLessThan(before);
});

test('a press on the track moves the thumb there, then it follows the pointer', async () => {
  await mount(`<glass-slider ${BASE} step="any" value="10"></glass-slider>`);
  const box = (await page.locator('glass-slider').boundingBox())!;
  const x = box.x + 19 + 0.6 * 262;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  expect(Math.abs((await thumbCentre()) - x)).toBeLessThan(1.5);
  expect(Math.abs(parseFloat(await value()) - 60)).toBeLessThan(1);
  await page.mouse.move(x + 40, y, { steps: 3 });
  expect(Math.abs((await thumbCentre()) - (x + 40))).toBeLessThan(1.5);
  await page.mouse.up();
});

test('the fill runs from the minimum side to the middle of the thumb, also right to left', async () => {
  await mount(`<glass-slider ${BASE} value="50"></glass-slider><glass-slider ${BASE} dir="rtl" value="50"></glass-slider>`);
  const fills = await page.evaluate(() =>
    [...document.querySelectorAll('glass-slider')].map((el) => {
      const root = el.shadowRoot!;
      const fill = root.querySelector('.fill')!.getBoundingClientRect();
      const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
      const track = root.querySelector('.track')!.getBoundingClientRect();
      return { start: fill.left - track.left, end: track.right - fill.right, width: fill.width, mid: thumb.left + thumb.width / 2, left: fill.left, right: fill.right };
    }),
  );
  // LTR: the fill starts at the left edge and ends at the thumb centre. RTL: it starts at the right edge.
  expect(fills[0]!.start).toBeCloseTo(0, 0);
  expect(fills[0]!.right).toBeCloseTo(fills[0]!.mid, 0);
  expect(fills[1]!.end).toBeCloseTo(0, 0);
  expect(fills[1]!.left).toBeCloseTo(fills[1]!.mid, 0);
});

test('arrow, Home, End, PageUp and PageDown keys', async () => {
  await mount('<glass-slider min="0" max="100" step="5" value="50"></glass-slider>');
  await record();
  await page.focus('glass-slider');
  const keys: [string, string][] = [
    ['ArrowRight', '55'],
    ['ArrowUp', '60'],
    ['ArrowLeft', '55'],
    ['ArrowDown', '50'],
    ['PageUp', '60'],
    ['PageDown', '50'],
    ['End', '100'],
    ['Home', '0'],
  ];
  for (const [key, expected] of keys) {
    await page.keyboard.press(key);
    expect([key, await value()]).toEqual([key, expected]);
  }
  // One input and one change per key, in that order, and `value` is current in the input listener.
  const events = await log();
  expect(events).toEqual(keys.flatMap(([, expected]) => [`input:${expected}`, `change:${expected}`]));
});

test('PageUp and PageDown move a tenth of the range, rounded to the step and at least one step', async () => {
  await mount('<glass-slider min="0" max="5" step="1" value="2"></glass-slider><glass-slider min="0" max="1000" step="30" value="500"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('PageUp');
  expect(await value(0)).toBe('3');
  await page.focus('glass-slider >> nth=1');
  await page.keyboard.press('PageUp');
  // A tenth is 100, rounded to a multiple of 30 (from the minimum): 90. 500 snaps to 510, +90 is 600.
  expect(await value(1)).toBe('600');
});

test('keys at the ends fire nothing', async () => {
  await mount('<glass-slider value="100"></glass-slider>');
  await record();
  await page.focus('glass-slider');
  await page.keyboard.press('End');
  await page.keyboard.press('PageUp');
  expect(await log()).toEqual([]);
});

test('right to left: the arrow keys flip, Home and End do not', async () => {
  await mount('<glass-slider dir="rtl" min="0" max="100" step="10" value="50"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('ArrowLeft');
  expect(await value()).toBe('60');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('40');
  await page.keyboard.press('End');
  expect(await value()).toBe('100');
  await page.keyboard.press('Home');
  expect(await value()).toBe('0');
});

test('right to left: Shift with the arrow keys moves like the plain arrows', async () => {
  await mount('<glass-slider dir="rtl" min="0" max="100" step="10" value="50"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await value()).toBe('60');
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  expect(await value()).toBe('40');
});

test('a value cut by a smaller max stays cut when max grows again, like a native range', async () => {
  await mount('<glass-slider min="0" max="100" value="20"></glass-slider>');
  const out = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    el.value = '80';
    el.setAttribute('max', '50');
    await el.updateComplete;
    const cut = el.value;
    el.setAttribute('max', '100');
    await el.updateComplete;
    return { cut, after: el.value, thumbInput: el.shadowRoot!.querySelector('input')!.value };
  });
  expect(out).toEqual({ cut: '50', after: '50', thumbInput: '50' });
  // A value that was never set is the default: it follows the attribute and the range, and a reset still goes back to it.
  await mount('<form><glass-slider min="0" max="100" value="80"></glass-slider></form>');
  const dflt = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    el.setAttribute('max', '50');
    await el.updateComplete;
    el.setAttribute('max', '100');
    await el.updateComplete;
    const kept = el.value;
    el.value = '10';
    el.setAttribute('max', '50');
    await el.updateComplete;
    (document.querySelector('form') as HTMLFormElement).reset();
    await el.updateComplete;
    el.setAttribute('max', '60');
    el.setAttribute('max', '100');
    await el.updateComplete;
    return { kept, reset: el.value };
  });
  expect(dflt).toEqual({ kept: '80', reset: '80' });
});

test('the thumb and the fill wait for the first update (the position is set by script), then show', async () => {
  await mount('<glass-slider value="30"></glass-slider>');
  const out = await page.evaluate(() => {
    const el = document.querySelector('glass-slider') as Sl;
    const root = el.shadowRoot!;
    const visible = () => ['.thumb', '.fill'].map((s) => getComputedStyle(root.querySelector(s)!).visibility);
    const ready = el.matches(':state(ready)');
    return { ready, visible: visible() };
  });
  expect(out).toEqual({ ready: true, visible: ['visible', 'visible'] });
});

test('a slider removed while pressed and put back draws no stale lens', async () => {
  await mount(`<glass-slider ${BASE} value="50"></glass-slider>`);
  const out = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    const input = el.shadowRoot!.querySelector('input')!;
    input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 5, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }));
    await el.updateComplete;
    const during = !!el.shadowRoot!.querySelector('glass-surface');
    const parent = el.parentElement!;
    el.remove();
    parent.append(el);
    await el.updateComplete;
    return { during, after: !!el.shadowRoot!.querySelector('glass-surface') };
  });
  expect(out).toEqual({ during: true, after: false });
});

test('events are native only: input, change and invalid, never a glass event', async () => {
  await mount('<glass-slider value="10"></glass-slider>');
  await page.evaluate(() => {
    const types = new Set<string>();
    (window as unknown as { types: Set<string> }).types = types;
    const original = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (event: Event) {
      types.add(event.type);
      return original.call(this, event);
    };
  });
  await page.focus('glass-slider');
  await page.keyboard.press('End');
  const box = (await page.locator('glass-slider').boundingBox())!;
  await page.mouse.move(box.x + 100, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  const types = await page.evaluate(() => [...(window as unknown as { types: Set<string> }).types]);
  expect(types.filter((t) => t.startsWith('glass'))).toEqual([]);
  expect(types).toContain('input');
  expect(types).toContain('change');
});

test('the form data holds name=value, a disabled slider and a disabled fieldset leave it out', async () => {
  await mount('<form><glass-slider name="a" value="20"></glass-slider><glass-slider name="b" value="30" disabled></glass-slider><fieldset disabled><glass-slider name="c"></glass-slider></fieldset></form>');
  expect(await formData()).toEqual([['a', '20']]);
  await page.focus('glass-slider[name=a]');
  await page.keyboard.press('End');
  expect(await formData()).toEqual([['a', '100']]);
  // The property takes effect at once, before the next render.
  const direct = await page.evaluate(() => {
    (document.querySelector('glass-slider[name=a]') as Sl).value = '7';
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(direct).toEqual([['a', '7']]);
});

test('form reset goes back to the value attribute, and the thumb follows', async () => {
  await mount(`<form><glass-slider ${BASE} name="a" value="20" step="any"></glass-slider><glass-slider ${BASE} name="b"></glass-slider></form>`);
  await page.focus('glass-slider[name=a]');
  await page.keyboard.press('End');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Home');
  expect(await formData()).toEqual([
    ['a', '100'],
    ['b', '0'],
  ]);
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    const sliders = [...document.querySelectorAll('glass-slider')] as Sl[];
    await Promise.all(sliders.map((s) => s.updateComplete));
    return { values: sliders.map((s) => s.value), inner: sliders.map((s) => s.shadowRoot!.querySelector('input')!.value), entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(after).toEqual({ values: ['20', '50'], inner: ['20', '50'], entries: [['a', '20'], ['b', '50']] });
  const box = (await page.locator('glass-slider').first().boundingBox())!;
  expect(Math.abs((await thumbCentre(0)) - (box.x + 19 + 0.2 * 262))).toBeLessThan(1.5);
});

test('restore: formStateRestoreCallback puts the value back, and a history navigation restores it', async () => {
  await mount('<form><glass-slider name="a" value="20"></glass-slider></form>');
  const restored = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    el.formStateRestoreCallback('80', 'restore');
    await el.updateComplete;
    return { value: el.value, inner: el.shadowRoot!.querySelector('input')!.value, entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(restored).toEqual({ value: '80', inner: '80', entries: [['a', '80']] });
  // A real http origin, so the browser keeps form state across navigations. no-store keeps bfcache out of it.
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassSlider.defineAll()</script><form><glass-slider name="a" value="20"></glass-slider></form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await page.focus('glass-slider');
  await page.keyboard.press('End');
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-slider');
  const back = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    await el.updateComplete;
    return { value: el.value, entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(back).toEqual({ value: '100', entries: [['a', '100']] });
});

test('validity: a range is always valid, a custom error shows and fires invalid on the host', async () => {
  await mount('<form><glass-slider name="a" min="0" max="10" step="3" value="50"></glass-slider></form>');
  await record();
  const result = await page.evaluate(() => {
    const el = document.querySelector('glass-slider') as Sl;
    const form = document.querySelector('form')!;
    const valid = el.checkValidity();
    el.setCustomValidity('Too loud');
    return { valid, value: el.value, formValid: form.checkValidity(), message: (el as unknown as { validationMessage: string }).validationMessage };
  });
  // The range clamps and snaps the value, so nothing is out of range or off the step.
  expect(result).toEqual({ valid: true, value: '9', formValid: false, message: 'Too loud' });
  expect(await log()).toEqual(['invalid:9']);
});

test('the lens shows while pressed and the thumb is solid white at rest', async () => {
  await mount(`<glass-slider ${BASE} value="50"></glass-slider>`);
  const measure = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-slider')!.shadowRoot!;
      const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
      return { width: thumb.width, height: thumb.height, centre: thumb.left + thumb.width / 2, lens: !!root.querySelector('glass-surface'), knob: parseFloat(getComputedStyle(root.querySelector('.knob')!).opacity) };
    });
  const rest = await measure();
  expect(rest.lens).toBe(false);
  expect(rest.knob).toBe(1);
  expect([rest.width, rest.height]).toEqual([38, 24]);
  await page.mouse.move(rest.centre, 60);
  await page.mouse.down();
  await page.waitForFunction(() => {
    const root = document.querySelector('glass-slider')!.shadowRoot!;
    return !!root.querySelector('glass-surface') && getComputedStyle(root.querySelector('.knob')!).opacity === '0';
  });
  await page.waitForFunction(() => document.querySelector('glass-slider')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width === 58);
  const pressed = await measure();
  expect([pressed.width, pressed.height, pressed.lens]).toEqual([58, 38, true]);
  // The lens grows around the thumb centre.
  expect(Math.abs(pressed.centre - rest.centre)).toBeLessThan(1);
  expect(await page.evaluate(() => document.querySelector('glass-slider')!.matches(':state(pressed)'))).toBe(true);
  // The lens stays while the pointer is dragged out of the slider.
  await page.mouse.move(rest.centre + 20, 400, { steps: 3 });
  expect((await measure()).lens).toBe(true);
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  const released = await measure();
  expect([released.width, released.height]).toEqual([38, 24]);
  expect(await page.evaluate(() => document.querySelector('glass-slider')!.matches(':state(pressed)'))).toBe(false);
});

test('a pointercancel ends the press', async () => {
  await mount(`<glass-slider ${BASE}></glass-slider>`);
  const result = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    const input = el.shadowRoot!.querySelector('input')!;
    const init = { bubbles: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true };
    input.dispatchEvent(new PointerEvent('pointerdown', { ...init, button: 0, buttons: 1 }));
    const pressed = el.matches(':state(pressed)');
    document.dispatchEvent(new PointerEvent('pointercancel', init));
    return { pressed, after: el.matches(':state(pressed)') };
  });
  expect(result).toEqual({ pressed: true, after: false });
});

test('a disabled slider is not pressed and does not change', async () => {
  await mount(`<glass-slider ${BASE} value="30" disabled></glass-slider>`);
  await record();
  const box = (await page.locator('glass-slider').boundingBox())!;
  await page.mouse.click(box.x + 200, box.y + box.height / 2);
  await page.mouse.down();
  expect(await page.evaluate(() => document.querySelector('glass-slider')!.matches(':state(pressed)'))).toBe(false);
  await page.mouse.up();
  expect(await value()).toBe('30');
  expect(await log()).toEqual([]);
  const opacity = await page.evaluate(() => getComputedStyle(document.querySelector('glass-slider')!).opacity);
  expect(parseFloat(opacity)).toBeLessThan(1);
});

test('disabled in the middle of a press lets go of the lens', async () => {
  await mount(`<glass-slider ${BASE}></glass-slider>`);
  const centre = await thumbCentre();
  await page.mouse.move(centre, 60);
  await page.mouse.down();
  await page.waitForFunction(() => !!document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  await page.evaluate(() => document.querySelector('glass-slider')!.setAttribute('disabled', ''));
  await page.waitForFunction(() => !document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  await page.mouse.up();
});

test('Reduce Motion: the thumb changes size at once, the lens fades, and the position still follows the pointer', async () => {
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(`<glass-slider ${BASE} step="any" value="50"></glass-slider>`);
  const widths = await page.evaluate(async () => {
    const el = document.querySelector('glass-slider') as Sl;
    const input = el.shadowRoot!.querySelector('input')!;
    const thumb = el.shadowRoot!.querySelector('.thumb')!;
    const init = { bubbles: true, composed: true, pointerId: 5, pointerType: 'mouse', isPrimary: true };
    const rest = thumb.getBoundingClientRect().width;
    input.dispatchEvent(new PointerEvent('pointerdown', { ...init, button: 0, buttons: 1 }));
    const pressed = thumb.getBoundingClientRect().width;
    document.dispatchEvent(new PointerEvent('pointerup', init));
    const released = thumb.getBoundingClientRect().width;
    return { rest, pressed, released };
  });
  // Measured in the same task as the event: no animation frame ran, so a spring would still be at the start.
  expect(widths.pressed).toBeGreaterThan(widths.rest);
  // The release is the drag motion without bounce: the size settles back (it is not a jump) and the lens fades out. Same task
  // again: it has not moved from the pressed size yet, and it never goes past it.
  expect(widths.released).toBeGreaterThan(widths.rest);
  expect(widths.released).toBeLessThanOrEqual(widths.pressed);
  await page.waitForFunction(() => document.querySelector('glass-slider')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width === 38);
  await page.waitForFunction(() => !document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  const start = await thumbCentre();
  await page.mouse.move(start, 60);
  await page.mouse.down();
  await page.mouse.move(start + 50, 60, { steps: 3 });
  expect(Math.abs((await thumbCentre()) - (start + 50))).toBeLessThan(1);
  await page.mouse.up();
});

test('the lens follows the renderer: css, svg and webgl, and a live renderer switch keeps the value', async () => {
  const lensRenderer = () =>
    page.evaluate(
      () => (document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string }).activeRenderer,
    );
  const press = async () => {
    await page.mouse.move(await thumbCentre(), 60);
    await page.mouse.down();
    await page.waitForSelector('glass-slider >> glass-surface');
  };
  const release = async () => {
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  };
  await mount(`<glass-slider ${BASE} value="40" renderer="css"></glass-slider>`);
  await press();
  expect(await lensRenderer()).toBe('css');
  // Live switch while pressed: the value stays and the lens takes the new renderer.
  await page.evaluate(() => document.querySelector('glass-slider')!.setAttribute('renderer', 'svg'));
  await page.waitForFunction((expected) => (document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string }).activeRenderer === expected, engineName === 'chromium' ? 'svg' : 'css');
  expect(await value()).toBe('40');
  await release();
  // The svg renderer is Chromium only: elsewhere the surface steps down to css. The attribute still reached the lens (G3).
  await page.evaluate(() => document.querySelector('glass-slider')!.setAttribute('renderer', 'webgl'));
  await press();
  // Without a registered WebGL renderer the surface steps down: to svg in Chromium, to css elsewhere. The value is the same.
  expect(await lensRenderer()).toBe(engineName === 'chromium' ? 'svg' : 'css');
  expect(await value()).toBe('40');
  await release();
});

// WebGL is probed in Chromium only here (software GL); the other engines step down to css.
const chromiumOnly = engineName === 'chromium' ? test : test.skip;

chromiumOnly('webgl: the lens of a pressed slider shows the accent fill, not only the backdrop behind it', async () => {
  await page.evaluate(() => window.glassSlider.useWebgl('rgb(255, 150, 20)'));
  await mount(`<glass-slider ${BASE} value="80" renderer="webgl"></glass-slider>`);
  await page.mouse.move(await thumbCentre(), 60);
  await page.mouse.down();
  const mode = await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      const check = () => (document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface') ? resolve() : requestAnimationFrame(check));
      check();
    });
    const lens = document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface')!;
    await new Promise<void>((resolve) => {
      let frames = 0;
      const step = () => (window.glassSlider.getWebglSurfaceMode(lens) === 'gl' && ++frames > 10 ? resolve() : requestAnimationFrame(step));
      step();
    });
    return window.glassSlider.getWebglSurfaceMode(lens);
  });
  await page.mouse.up();
  expect(mode).toBe('gl');
});

test('the pressed lens is given every glass level: the lens resolves the level of the slider', async () => {
  for (const level of ['frosted', 'thick', 'regular', 'thin', 'clear']) {
    await mount(`<glass-slider ${BASE} glass-level="${level}"></glass-slider>`);
    await page.mouse.move(await thumbCentre(), 60);
    await page.mouse.down();
    await page.waitForSelector('glass-slider >> glass-surface');
    expect(await page.evaluate(() => window.glassSlider.resolveLevel(document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface')!))).toBe(level);
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  }
});

test('platform resolves in four steps: the component, the glass-config area, configure() and the default', async () => {
  await mount(
    `<glass-slider id="own" platform="macos" value="50"></glass-slider>
     <glass-config platform="ios"><glass-slider id="area" value="50"></glass-slider></glass-config>
     <glass-slider id="free" value="50"></glass-slider>`,
  );
  const thumbs = () =>
    page.evaluate(() =>
      ['own', 'area', 'free'].map((id) => document.getElementById(id)!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width),
    );
  // Component macOS 25, area iOS 38; the free one is the default, a mouse page: macOS.
  expect(await thumbs()).toEqual([25, 38, 25]);
  await page.evaluate(async () => {
    window.glassSlider.configure({ platform: 'ios' });
    await Promise.all([...document.querySelectorAll('glass-slider')].map((e) => (e as Sl).updateComplete));
  });
  await page.waitForFunction(() => document.getElementById('free')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width === 38);
  // The component and the area still win over the global setting.
  expect(await thumbs()).toEqual([25, 38, 38]);
});

test('light and dark: the track and the fill follow the colour scheme', async () => {
  await mount(`<glass-slider ${BASE} color-scheme="light"></glass-slider><glass-slider ${BASE} color-scheme="dark"></glass-slider>`);
  const colours = await page.evaluate(() =>
    [...document.querySelectorAll('glass-slider')].map((el) => {
      const root = el.shadowRoot!;
      return { track: getComputedStyle(root.querySelector('.track')!).backgroundColor, fill: getComputedStyle(root.querySelector('.fill')!).backgroundColor };
    }),
  );
  expect(colours[0]!.track).not.toBe(colours[1]!.track);
  expect(colours[0]!.fill).not.toBe('rgba(0, 0, 0, 0)');
});

test('the fill is the accent colour', async () => {
  await mount(`<glass-slider ${BASE} accent="rgb(255, 0, 0)"></glass-slider>`);
  const fill = await page.evaluate(() => getComputedStyle(document.querySelector('glass-slider')!.shadowRoot!.querySelector('.fill')!).backgroundColor);
  expect(fill).toBe('rgb(255, 0, 0)');
});

test('Increase Contrast adds borders on the track and the thumb', async () => {
  await mount(`<glass-slider ${BASE}></glass-slider>`);
  const edges = () =>
    page.evaluate(async () => {
      const el = document.querySelector('glass-slider') as Sl;
      await el.updateComplete;
      const root = el.shadowRoot!;
      return { track: getComputedStyle(root.querySelector('.track')!).boxShadow, knob: getComputedStyle(root.querySelector('.knob')!).borderTopWidth };
    });
  const normal = await edges();
  expect(normal.track).toBe('none');
  expect(parseFloat(normal.knob)).toBe(0);
  await page.evaluate(() => window.glassSlider.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.querySelector('glass-slider') as HTMLElement).matches(':state(more-contrast)'));
  const more = await edges();
  expect(more.track).not.toBe('none');
  expect(parseFloat(more.knob)).toBeGreaterThan(0);
});

test('Reduce Transparency: the lens is drawn by the css renderer (no refraction), and the slider keeps its value', async () => {
  await mount(`<glass-slider ${BASE} value="35"></glass-slider>`);
  await page.evaluate(() => window.glassSlider.configure({ transparency: 'reduced' }));
  await page.mouse.move(await thumbCentre(), 60);
  await page.mouse.down();
  await page.waitForSelector('glass-slider >> glass-surface');
  await page.waitForFunction(
    () => (document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string | null }).activeRenderer === 'css',
  );
  await page.mouse.up();
  expect(await value()).toBe('35');
});

test('forced colours: the fill is Highlight', async () => {
  await mount(`<glass-slider ${BASE}></glass-slider>`);
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'Highlight';
    document.body.append(probe);
    const highlight = getComputedStyle(probe).backgroundColor;
    const fill = document.querySelector('glass-slider')!.shadowRoot!.querySelector('.fill')!;
    return { highlight, fill: getComputedStyle(fill).backgroundColor };
  });
  expect(result.fill).toBe(result.highlight);
});

test('forced colours: a disabled fill is GrayText, and the pressed thumb keeps its CanvasText outline (no lens)', async () => {
  await mount(`<glass-slider ${BASE} value="50"></glass-slider><glass-slider ${BASE} value="50" disabled></glass-slider>`);
  await page.emulateMedia({ forcedColors: 'active' });
  const colour = (property: string, name: string) =>
    page.evaluate(
      ([p, n]) => {
        const probe = document.createElement('div');
        probe.style.setProperty(p!, n!);
        document.body.append(probe);
        return getComputedStyle(probe).getPropertyValue(p!);
      },
      [property, name],
    );
  const grayText = await colour('background-color', 'GrayText');
  const canvasText = await colour('border-top-color', 'CanvasText');
  const disabledFill = await page.evaluate(() => getComputedStyle(document.querySelectorAll('glass-slider')[1]!.shadowRoot!.querySelector('.fill')!).backgroundColor);
  expect(disabledFill).toBe(grayText);
  await page.mouse.move(await thumbCentre(), 60);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-slider')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width === 58);
  const pressed = await page.evaluate(() => {
    const root = document.querySelector('glass-slider')!.shadowRoot!;
    const knob = getComputedStyle(root.querySelector('.knob')!);
    const lens = root.querySelector('glass-surface');
    return { opacity: knob.opacity, border: knob.borderTopColor, width: knob.borderTopWidth, lens: lens ? getComputedStyle(lens).display : 'none' };
  });
  await page.mouse.up();
  expect(pressed.opacity).toBe('1');
  expect(pressed.border).toBe(canvasText);
  expect(parseFloat(pressed.width)).toBeGreaterThan(0);
  // The lens (which has no forced-colours outline of its own) is not drawn, so the knob is the only thumb.
  expect(pressed.lens).toBe('none');
});

test('step="any": an arrow moves a hundredth of the range, not 1', async () => {
  await mount('<glass-slider min="0" max="1" step="any" value="0.5"></glass-slider><glass-slider min="0" max="1000" step="any" value="500"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('ArrowRight');
  expect(await value(0)).toBe('0.51');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await value(0)).toBe('0.49');
  await page.focus('glass-slider >> nth=1');
  await page.keyboard.press('ArrowRight');
  expect(await value(1)).toBe('510');
});

test('an invalid or non-positive step is 1, like a native range', async () => {
  await mount(
    ['-5', '0', '5abc', 'abc'].map((step) => `<glass-slider min="0" max="100" step="${step}" value="50"></glass-slider>`).join(''),
  );
  for (let i = 0; i < 4; i++) {
    await page.focus(`glass-slider >> nth=${i}`);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    expect([i, await value(i)]).toEqual([i, '51']);
  }
});

test('min and max are read like a native range: an invalid number is the default, Infinity too, and max below min is min', async () => {
  await mount(
    `<glass-slider min="0" max="10px" value="100"></glass-slider>
     <glass-slider min="0" max="Infinity" value="100"></glass-slider>
     <glass-slider min="abc" max="50" value="0"></glass-slider>
     <glass-slider min="10" max="5" value="7"></glass-slider>`,
  );
  // The thumb is at the right end for 100 of 0..100: it is drawn from the same numbers the native input uses.
  const atEnd = await page.evaluate(() =>
    [...document.querySelectorAll('glass-slider')].map((el) => {
      const root = el.shadowRoot!;
      const field = root.querySelector('.field')!.getBoundingClientRect();
      const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
      return Math.round(field.right - thumb.right);
    }),
  );
  expect(atEnd.slice(0, 2)).toEqual([0, 0]);
  await page.focus('glass-slider');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  expect(await value(0)).toBe('100');
  await page.focus('glass-slider >> nth=1');
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  expect(await value(1)).toBe('100');
  await page.focus('glass-slider >> nth=2');
  await page.keyboard.press('End');
  expect(await value(2)).toBe('50');
  // max below min is min: the value is min, the keys change nothing and the thumb sits at the start.
  await page.focus('glass-slider >> nth=3');
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('PageUp');
  expect(await value(3)).toBe('10');
});

test('the arrow keys follow the drawn direction (CSS), not the locale: lang="ar" without dir is still left to right', async () => {
  await page.evaluate(() => (document.documentElement.lang = 'ar'));
  await mount(`<glass-slider ${BASE} min="0" max="100" step="10" value="50"></glass-slider>`);
  const before = await thumbCentre();
  await page.focus('glass-slider');
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('60');
  // The thumb moved to the right: the key and the drawing agree.
  expect(await thumbCentre()).toBeGreaterThan(before);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await value()).toBe('40');
});

test('under a strict CSP (no inline style attributes) the thumb and the fill still follow the value', async () => {
  await page.route('http://csp.test/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "script-src 'unsafe-inline' 'unsafe-eval'; style-src-attr 'none'" },
      body: `<!doctype html><body><script>${code}</script>`,
    }),
  );
  await page.goto('http://csp.test/');
  await mount('<glass-slider platform="ios" value="100"></glass-slider>');
  const gap = await page.evaluate(() => {
    const root = document.querySelector('glass-slider')!.shadowRoot!;
    return Math.round(root.querySelector('.field')!.getBoundingClientRect().right - root.querySelector('.thumb')!.getBoundingClientRect().right);
  });
  expect(gap).toBe(0);
});

test('the input is at least the hit target high, centred on the slider, while the look keeps its height', async () => {
  // The token is 44 on a coarse pointer and 28 with a mouse; it is set here to test the touch size.
  await mount('<glass-slider platform="ios" style="inline-size:300px;margin:40px;--glass-size-hit-target:44px"></glass-slider>');
  const rects = await page.evaluate(() => {
    const root = document.querySelector('glass-slider')!.shadowRoot!;
    const box = (selector: string) => {
      const rect = root.querySelector(selector)!.getBoundingClientRect();
      return { height: rect.height, middle: rect.top + rect.height / 2 };
    };
    return { input: box('input'), thumb: box('.thumb'), field: box('.field') };
  });
  expect(rects.input.height).toBeGreaterThanOrEqual(44);
  expect(rects.field.height).toBe(38);
  expect(rects.input.middle).toBeCloseTo(rects.thumb.middle, 0);
});

// Firefox puts the thumb under the pointer on every press, also on the thumb; Blink and WebKit keep the offset of a grab.
const grabsThumb = engineName === 'firefox' ? test.skip : test;

grabsThumb('a press beside the middle of the native thumb grabs it and does not move the value', async () => {
  await mount(`<glass-slider ${BASE} step="any" value="50"></glass-slider>`);
  const centre = await thumbCentre();
  const box = (await page.locator('glass-slider').boundingBox())!;
  // 8 px off the middle of the 38 px thumb, at the height of the thumb: on the native thumb, so no jump to the pointer.
  await page.mouse.move(centre + 8, box.y + box.height / 2);
  await page.mouse.down();
  const pressed = parseFloat(await value());
  await page.mouse.up();
  expect(pressed).toBeCloseTo(50, 0);
});

test('a large value (epoch milliseconds) steps the right way: the arrow keys and the page keys never round it down', async () => {
  await mount('<glass-slider min="1700000000000" max="1800000000000" step="1" value="1734567890123"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('1734567890124');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await value()).toBe('1734567890122');
  await page.keyboard.press('PageUp');
  expect(await value()).toBe('1744567890122');
});

test('a fractional step still drops the float noise (0.1 + 0.2 is 0.3)', async () => {
  await mount('<glass-slider min="0" max="1" step="0.1" value="0.2"></glass-slider>');
  await page.focus('glass-slider');
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('0.3');
});

test('min, max and step with white space around the number are invalid, like a native range', async () => {
  await mount('<glass-slider min=" 50" max="100" step=" any " value="75"></glass-slider>');
  await page.focus('glass-slider');
  // min " 50" is 0 and step " any " is 1: ArrowRight moves one, Home goes to 0.
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('76');
  await page.keyboard.press('Home');
  expect(await value()).toBe('0');
});

test('forced colours: the lens is not mounted while pressed', async () => {
  await mount(`<glass-slider ${BASE} value="50"></glass-slider>`);
  await page.emulateMedia({ forcedColors: 'active' });
  await page.mouse.move(await thumbCentre(), 60);
  await page.mouse.down();
  await page.waitForFunction(() => document.querySelector('glass-slider')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect().width === 58);
  const lens = await page.evaluate(() => !!document.querySelector('glass-slider')!.shadowRoot!.querySelector('glass-surface'));
  await page.mouse.up();
  expect(lens).toBe(false);
});

test('the min and max symbols are slots, take the gap, and flip in right to left', async () => {
  await mount(
    `<glass-slider id="a" ${BASE}><span slot="leading" style="inline-size:16px;block-size:16px">-</span><span slot="trailing" style="inline-size:16px;block-size:16px">+</span></glass-slider>
     <glass-slider id="b" ${BASE} dir="rtl"><span slot="leading" style="inline-size:16px;block-size:16px">-</span><span slot="trailing" style="inline-size:16px;block-size:16px">+</span></glass-slider>`,
  );
  const rows = await page.evaluate(() =>
    ['a', 'b'].map((id) => {
      const el = document.getElementById(id)!;
      const field = el.shadowRoot!.querySelector('.field')!.getBoundingClientRect();
      const lead = el.querySelector('[slot=leading]')!.getBoundingClientRect();
      const trail = el.querySelector('[slot=trailing]')!.getBoundingClientRect();
      return { leadRight: lead.right, leadLeft: lead.left, trailLeft: trail.left, trailRight: trail.right, fieldLeft: field.left, fieldRight: field.right };
    }),
  );
  // LTR: the minimum symbol is left of the field, 12 px away. RTL: it is on the right.
  expect(rows[0]!.fieldLeft - rows[0]!.leadRight).toBe(12);
  expect(rows[0]!.trailLeft - rows[0]!.fieldRight).toBe(12);
  expect(rows[1]!.leadLeft - rows[1]!.fieldRight).toBe(12);
  expect(rows[1]!.fieldLeft - rows[1]!.trailRight).toBe(12);
});

test('axe finds nothing on a labelled slider', async () => {
  await mount('<main><h1>Settings</h1><label for="s">Volume</label><glass-slider id="s" value="40"></glass-slider></main>');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'slider test';
  });
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('validity is current in the task: disabled set from code leaves the form data', async () => {
  await mount('<form><glass-slider name="a" value="20"></glass-slider></form>');
  const entries = await page.evaluate(() => {
    (document.querySelector('glass-slider') as Sl).setAttribute('disabled', '');
    (document.querySelector('glass-slider') as Sl).toggleAttribute('disabled', true);
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(entries).toEqual([]);
  await elapsed(30);
  expect(await page.evaluate(() => document.querySelector('glass-slider')!.shadowRoot!.querySelector('input')!.disabled)).toBe(true);
});
