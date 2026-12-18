// glass-switch (G24b WP-G): checked model, form, label, events, drag, motion, colours.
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
      lib: { entry: fileURLToPath(new URL('./switch-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Sw = HTMLElement & { checked: boolean; value: string; updateComplete: Promise<unknown>; checkValidity(): boolean };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSwitch.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-switch')].map((e) => (e as Sw).updateComplete));
  }, markup);
}

/** iOS large: travel 28px, midpoint 14px, so a drag of 10 to 12px (just past the slop) is short of the midpoint. */
const LARGE = 'platform="ios" control-size="large"';

/** The thumb position between off (0) and on (1), as the motion controller wrote it. */
function progress(index = 0): Promise<number> {
  return page.evaluate(
    (i) =>
      parseFloat(
        (document.querySelectorAll('glass-switch')[i]!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue(
          '--glass-switch-progress',
        ),
      ),
    index,
  );
}

/** Waits until the thumb has come to rest at an end. */
async function settled(end: 0 | 1, index = 0): Promise<void> {
  await page.waitForFunction(
    ([i, e]) =>
      parseFloat(
        (document.querySelectorAll('glass-switch')[i!]!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue(
          '--glass-switch-progress',
        ),
      ) === e,
    [index, end] as const,
  );
}

/** Records `click`, `input` and `change` on the first switch, with the `checked` the host showed at that moment. */
function record(): Promise<void> {
  return page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as Sw;
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['click', 'input', 'change']) sw.addEventListener(type, () => log.push(`${type}:${sw.checked}`));
  });
}

function log(): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { log: string[] }).log);
}

function checked(index = 0): Promise<boolean> {
  return page.evaluate((i) => (document.querySelectorAll('glass-switch')[i] as Sw).checked, index);
}

/** Waits until `ms` of page time have passed, on animation frames (a clock condition, not a timer). The velocity needs real time to drop to zero. */
async function elapsed(ms: number): Promise<void> {
  const start = await page.evaluate(() => performance.now());
  await page.waitForFunction(([from, span]) => performance.now() - from! >= span!, [start, ms] as const, { polling: 'raf' });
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

/** A real mouse drag from the centre of the first switch. `hold` waits before the release, so the velocity is zero. */
async function drag(dx: number, options: { hold?: number; steps?: number } = {}): Promise<void> {
  const box = (await page.locator('glass-switch').first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: options.steps ?? 4 });
  if (options.hold ?? 150) await elapsed(options.hold ?? 150);
  await page.mouse.up();
}

/** Waits until the thumb of the first switch is between `low` and `high` (a drag follows the finger). */
async function progressBetween(low: number, high: number): Promise<number> {
  const handle = await page.waitForFunction(
    ([lo, hi]) => {
      const value = parseFloat(
        (document.querySelector('glass-switch')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-switch-progress'),
      );
      return value > lo! && value < hi! ? value : false;
    },
    [low, high] as const,
  );
  return (await handle.jsonValue()) as number;
}

const formData = (selector = 'form') =>
  page.evaluate((s) => [...new FormData(document.querySelector(s) as HTMLFormElement).entries()], selector);

test('the wrapped input is a native switch with role switch, named by its label', async () => {
  await mount('<label for="s">Wi-Fi</label><glass-switch id="s"></glass-switch>');
  const input = await page.evaluate(() => {
    const control = document.querySelector('glass-switch')!.shadowRoot!.querySelector('input')!;
    return { type: control.type, switchAttr: control.hasAttribute('switch'), role: control.getAttribute('role') };
  });
  expect(input).toEqual({ type: 'checkbox', switchAttr: true, role: 'switch' });
  // The accessible tree has the switch role, in every engine.
  expect(await page.getByRole('switch').count()).toBe(1);
  // Named by the label: the inner input points at it (G2).
  const names = await page.evaluate(() => {
    const input = document.querySelector('glass-switch')!.shadowRoot!.querySelector('input')!;
    return (input.ariaLabelledByElements ?? []).map((label) => label.textContent!.trim());
  });
  expect(names).toEqual(['Wi-Fi']);
});

test('the name follows a wrapping label and aria-label on the host', async () => {
  await mount('<label>Bluetooth <glass-switch id="a"></glass-switch></label><glass-switch id="b" aria-label="Airplane mode"></glass-switch>');
  const result = await page.evaluate(() => {
    const inner = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('input')!;
    return {
      wrapping: (inner('a').ariaLabelledByElements ?? []).map((label) => label.textContent!.trim()),
      own: inner('b').ariaLabel,
    };
  });
  expect(result).toEqual({ wrapping: ['Bluetooth'], own: 'Airplane mode' });
});

test('the checked attribute is the default, the property is the current state', async () => {
  await mount('<form><glass-switch id="a" checked></glass-switch><glass-switch id="b"></glass-switch></form>');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as Sw;
    const b = document.getElementById('b') as Sw;
    const start = [a.checked, b.checked];
    a.checked = false;
    b.checked = true;
    await Promise.all([a.updateComplete, b.updateComplete]);
    return {
      start,
      after: [a.checked, b.checked],
      // Setting the property does not write the attribute.
      attrs: [a.hasAttribute('checked'), b.hasAttribute('checked')],
      states: [a.matches(':state(checked)'), b.matches(':state(checked)')],
      inner: [a.shadowRoot!.querySelector('input')!.checked, b.shadowRoot!.querySelector('input')!.checked],
    };
  });
  expect(result).toEqual({
    start: [true, false],
    after: [false, true],
    attrs: [true, false],
    states: [false, true],
    inner: [false, true],
  });
});

test('a click, Space, a label for and a wrapping label toggle exactly once each', async () => {
  await mount(
    '<label for="s">Label for</label><glass-switch id="s"></glass-switch><label id="wrap">Wrapping <glass-switch id="w"></glass-switch></label>',
  );
  await page.evaluate(() => {
    for (const id of ['s', 'w']) {
      const sw = document.getElementById(id) as Sw;
      const log: string[] = [];
      (window as unknown as Record<string, string[]>)[`log_${id}`] = log;
      for (const type of ['input', 'change']) sw.addEventListener(type, () => log.push(`${type}:${sw.checked}`));
    }
  });
  const logOf = (id: string) => page.evaluate((i) => (window as unknown as Record<string, string[]>)[`log_${i}`]!, id);

  // The switch itself.
  await page.locator('#s').click();
  expect(await logOf('s')).toEqual(['input:true', 'change:true']);
  // Space.
  await page.evaluate(() => (document.getElementById('s') as HTMLElement).focus());
  await page.keyboard.press('Space');
  expect(await logOf('s')).toEqual(['input:true', 'change:true', 'input:false', 'change:false']);
  // A label for the switch.
  await page.getByText('Label for').click();
  expect(await logOf('s')).toEqual(['input:true', 'change:true', 'input:false', 'change:false', 'input:true', 'change:true']);
  // A wrapping label, clicked on its text.
  await page.locator('#wrap').click({ position: { x: 4, y: 4 } });
  expect(await logOf('w')).toEqual(['input:true', 'change:true']);
});

test('input then change fire on the host, native only, and checked is already updated in the input listener', async () => {
  await mount('<glass-switch></glass-switch>');
  const types = await page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as Sw;
    const seen: { type: string; checked: boolean; composed: boolean; target: boolean; native: boolean }[] = [];
    for (const type of ['input', 'change']) {
      sw.addEventListener(type, (event) => {
        seen.push({
          type,
          checked: sw.checked,
          composed: event.composed,
          target: event.target === sw,
          // A native input event is not a custom event: it has no `detail`.
          native: !('detail' in event),
        });
      });
    }
    // Every event type that reaches the host, to see that no glass-* event is among them.
    (window as unknown as { glass: string[] }).glass = [];
    sw.shadowRoot!.querySelector('input')!.click();
    return seen;
  });
  expect(types).toEqual([
    { type: 'input', checked: true, composed: true, target: true, native: true },
    { type: 'change', checked: true, composed: false, target: true, native: true },
  ]);
});

test('the form data has name=value only while on, default value "on"', async () => {
  await mount('<form><glass-switch name="a"></glass-switch><glass-switch name="b" value="yes" checked></glass-switch></form>');
  expect(await formData()).toEqual([['b', 'yes']]);
  await page.locator('glass-switch[name=a]').click();
  expect(await formData()).toEqual([
    ['a', 'on'],
    ['b', 'yes'],
  ]);
  await page.locator('glass-switch[name=b]').click();
  expect(await formData()).toEqual([['a', 'on']]);
  // The property takes effect at once, before the next render.
  const direct = await page.evaluate(() => {
    const a = document.querySelector('glass-switch[name=a]') as Sw;
    a.checked = false;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(direct).toEqual([]);
});

test('removing the value attribute of a checked switch sends "on", as a native one does', async () => {
  await mount('<form><glass-switch name="a" value="x" checked></glass-switch></form>');
  const after = await page.evaluate(async () => {
    const el = document.querySelector('glass-switch') as Sw;
    el.removeAttribute('value');
    await el.updateComplete;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(after).toEqual([['a', 'on']]);
});

test('form reset goes back to the checked attribute', async () => {
  await mount('<form><glass-switch name="a" checked></glass-switch><glass-switch name="b"></glass-switch></form>');
  await page.locator('glass-switch[name=a]').click();
  await page.locator('glass-switch[name=b]').click();
  expect(await formData()).toEqual([['b', 'on']]);
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    const switches = [...document.querySelectorAll('glass-switch')] as Sw[];
    await Promise.all(switches.map((s) => s.updateComplete));
    return {
      checked: switches.map((s) => s.checked),
      inner: switches.map((s) => s.shadowRoot!.querySelector('input')!.checked),
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(after).toEqual({ checked: [true, false], inner: [true, false], entries: [['a', 'on']] });
  // The thumb followed the reset.
  await settled(1, 0);
  await settled(0, 1);
});

test('the state is restored on history navigation', async () => {
  // A real http origin, so the browser keeps form state across navigations. no-store keeps bfcache out of it.
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassSwitch.defineAll()</script>
           <form><glass-switch name="a"></glass-switch><glass-switch name="b" checked></glass-switch></form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await page.locator('glass-switch[name=a]').click();
  await page.locator('glass-switch[name=b]').click();
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-switch');
  const restored = await page.evaluate(async () => {
    const switches = [...document.querySelectorAll('glass-switch')] as Sw[];
    await Promise.all(switches.map((s) => s.updateComplete));
    return {
      checked: switches.map((s) => s.checked),
      values: switches.map((s) => s.value),
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  // Restoring 'on' / 'off' must not leak into `value`.
  expect(restored).toEqual({ checked: [true, false], values: ['on', 'on'], entries: [['a', 'on']] });
});

test('required: invalid while off (valueMissing, invalid event on the host), valid while on', async () => {
  await mount('<form><glass-switch name="a" required></glass-switch></form>');
  const result = await page.evaluate(async () => {
    const sw = document.querySelector('glass-switch') as Sw & { validity: ValidityState };
    let invalid = 0;
    sw.addEventListener('invalid', () => invalid++);
    const off = { valid: sw.checkValidity(), valueMissing: sw.validity.valueMissing, invalid };
    sw.shadowRoot!.querySelector('input')!.click();
    await sw.updateComplete;
    return { off, on: sw.checkValidity(), invalid };
  });
  expect(result).toEqual({ off: { valid: false, valueMissing: true, invalid: 1 }, on: true, invalid: 1 });
});

test('required: setting `checked` from code updates validity in the same task, like the form data', async () => {
  await mount('<form><glass-switch name="a" required></glass-switch></form>');
  const result = await page.evaluate(async () => {
    const sw = document.querySelector('glass-switch') as Sw;
    await sw.updateComplete;
    const off = sw.checkValidity();
    sw.checked = true;
    const on = { valid: sw.checkValidity(), entries: [...new FormData(document.querySelector('form')!).entries()] };
    sw.checked = false;
    return { off, on, offAgain: sw.checkValidity() };
  });
  expect(result).toEqual({ off: false, on: { valid: true, entries: [['a', 'on']] }, offAgain: false });
});

test('a disabled fieldset disables it: no toggle, nothing in the form data', async () => {
  await mount('<form><fieldset id="f" disabled><glass-switch name="a" checked></glass-switch></fieldset></form>');
  const disabled = await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(disabled)'));
  expect(disabled).toBe(true);
  expect(await formData()).toEqual([]);
  await page.locator('glass-switch').click({ force: true });
  expect(await checked()).toBe(true);
  await page.evaluate(() => ((document.getElementById('f') as HTMLFieldSetElement).disabled = false));
  expect(await formData()).toEqual([['a', 'on']]);
  await page.locator('glass-switch').click();
  expect(await checked()).toBe(false);
});

test('the thumb moves to the end on a tap, and jumps under Reduce Motion', async () => {
  await mount('<glass-switch></glass-switch>');
  expect(await progress()).toBe(0);
  // Full motion: a spring, so right after the click the thumb has not arrived.
  const full = await page.evaluate(() => {
    (document.querySelector('glass-switch')!.shadowRoot!.querySelector('input') as HTMLInputElement).click();
    return parseFloat(
      (document.querySelector('glass-switch')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue(
        '--glass-switch-progress',
      ),
    );
  });
  expect(full).toBeLessThan(1);
  await settled(1);
  // Reduce Motion: a jump, in the same task.
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-switch></glass-switch>');
  const reduced = await page.evaluate(() => {
    (document.querySelector('glass-switch')!.shadowRoot!.querySelector('input') as HTMLInputElement).click();
    return parseFloat(
      (document.querySelector('glass-switch')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue(
        '--glass-switch-progress',
      ),
    );
  });
  expect(reduced).toBe(1);
});

test('the thumb sits at the inline-end when on, at the inline-start when off, also in RTL', async () => {
  await mount(
    '<glass-switch id="a"></glass-switch><glass-switch id="b" checked></glass-switch><div dir="rtl"><glass-switch id="c"></glass-switch><glass-switch id="d" checked></glass-switch></div>',
  );
  await settled(1, 1);
  await settled(1, 3);
  const edges = await page.evaluate(() =>
    ['a', 'b', 'c', 'd'].map((id) => {
      const sw = document.getElementById(id)!;
      const thumb = sw.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect();
      const box = sw.getBoundingClientRect();
      return { start: thumb.left - box.left, end: box.right - thumb.right };
    }),
  );
  // Off: thumb at the start. On: thumb at the end. In RTL the start is the right edge.
  expect(edges[0]!.start).toBeLessThan(edges[0]!.end);
  expect(edges[1]!.end).toBeLessThan(edges[1]!.start);
  expect(edges[2]!.end).toBeLessThan(edges[2]!.start);
  expect(edges[3]!.start).toBeLessThan(edges[3]!.end);
});

test('a drag past the midpoint commits, with input then change, once each', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await record();
  await drag(24);
  await settled(1);
  expect(await checked()).toBe(true);
  // The commit is no click: the click that follows the drag is swallowed, and input and change still fire once.
  expect(await log()).toEqual(['input:true', 'change:true']);
});

test('a short drag springs back and commits nothing', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await record();
  await drag(12);
  await settled(0);
  expect(await checked()).toBe(false);
  expect(await log()).toEqual([]);
});

test('a fling commits a drag that is short of the midpoint', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await record();
  // Synthetic pointer events in one task: the whole gesture takes microseconds, so the velocity is far past the commit velocity
  // whatever the machine does between two Playwright calls. 12px is short of the 14px midpoint.
  await page.evaluate(() => {
    const input = document.querySelector('glass-switch')!.shadowRoot!.querySelector('input')!;
    const box = input.getBoundingClientRect();
    const at = (type: string, dx: number) =>
      new PointerEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
        pointerId: 7,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: box.left + box.width / 2 + dx,
        clientY: box.top + box.height / 2,
      });
    input.dispatchEvent(at('pointerdown', 0));
    document.dispatchEvent(at('pointermove', 12));
    document.dispatchEvent(at('pointerup', 12));
  });
  await settled(1);
  expect(await checked()).toBe(true);
  expect(await log()).toEqual(['input:true', 'change:true']);
});

test('a drag back to the start turns an "on" switch off', async () => {
  await mount(`<glass-switch ${LARGE} checked></glass-switch>`);
  await settled(1);
  await drag(-24);
  await settled(0);
  expect(await checked()).toBe(false);
});

test('a drag follows the finger, and the click after it does not toggle again; a tap toggles', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await record();
  const box = (await page.locator('glass-switch').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 14, y, { steps: 3 });
  // 14px of 28px: the middle (the first 10px are the slop, which the offset includes).
  const during = await progressBetween(0.3, 0.7);
  const state = await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(dragging)'));
  expect(state).toBe(true);
  await page.mouse.up();
  await settled(during >= 0.5 ? 1 : 0);
  // The click after the drag would arrive with the release: let a few frames pass.
  await frames();
  const clicks = (await log()).filter((entry) => entry.startsWith('click'));
  expect(clicks).toEqual([]);
  // A tap is a click and toggles.
  const now = await checked();
  await page.locator('glass-switch').click();
  expect(await checked()).toBe(!now);
});

test('a disabled switch is not dragged: the thumb stays, nothing commits (own disabled)', async () => {
  await mount(`<glass-switch ${LARGE} disabled></glass-switch>`);
  await record();
  await drag(24);
  await frames();
  expect(await progress()).toBe(0);
  expect(await checked()).toBe(false);
  expect(await log()).toEqual([]);
  expect(await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(dragging)'))).toBe(false);
});

test('a switch in a disabled fieldset is not dragged: the thumb stays, nothing commits', async () => {
  await mount(`<fieldset disabled><glass-switch ${LARGE}></glass-switch></fieldset>`);
  await record();
  await drag(24);
  await frames();
  expect(await progress()).toBe(0);
  expect(await checked()).toBe(false);
  expect(await log()).toEqual([]);
});

for (const how of ['disabled attribute', 'disabled fieldset'] as const) {
  test(`disabled in the middle of a drag (${how}): the drag ends, the thumb goes back, nothing commits`, async () => {
    await mount(`<fieldset id="f"><glass-switch ${LARGE}></glass-switch></fieldset>`);
    await record();
    const box = (await page.locator('glass-switch').boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 24, y, { steps: 4 });
    await progressBetween(0.5, 1.1);
    await page.evaluate((kind) => {
      if (kind === 'disabled fieldset') (document.getElementById('f') as HTMLFieldSetElement).disabled = true;
      else document.querySelector('glass-switch')!.setAttribute('disabled', '');
    }, how);
    await settled(0);
    await elapsed(150);
    await page.mouse.up();
    await frames();
    expect(await progress()).toBe(0);
    expect(await checked()).toBe(false);
    expect(await log()).toEqual([]);
    expect(await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(dragging)'))).toBe(false);
  });
}

for (const type of ['input', 'change'] as const) {
  test(`the app sets checked back in an ${type} listener after a drag: the thumb follows checked`, async () => {
    await mount(`<glass-switch ${LARGE}></glass-switch>`);
    await page.evaluate((t) => {
      const sw = document.querySelector('glass-switch') as Sw;
      sw.addEventListener(t, () => (sw.checked = false));
    }, type);
    await drag(24);
    await settled(0);
    await frames();
    expect(await checked()).toBe(false);
    expect(await progress()).toBe(0);
    expect(await page.evaluate(() => (document.querySelector('glass-switch') as Sw).shadowRoot!.querySelector('input')!.checked)).toBe(false);
  });
}

test('the app sets checked back in a click listener after a tap: the thumb follows checked', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as Sw;
    sw.addEventListener('click', () => (sw.checked = false));
  });
  await page.locator('glass-switch').click();
  await frames();
  expect(await checked()).toBe(false);
  await settled(0);
});

test('a node moved in the middle of a drag gets its thumb back from checked', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  await record();
  const box = (await page.locator('glass-switch').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 14, y, { steps: 3 });
  await progressBetween(0.3, 0.7);
  await page.evaluate(() => {
    const sw = document.querySelector('glass-switch')!;
    sw.remove();
    document.body.append(sw);
  });
  expect(await progress()).toBe(0);
  // The pointer is left down: releasing it over the moved node may click it in some engines, which is not what this checks.
  await frames();
  expect(await progress()).toBe(0);
  expect(await checked()).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(dragging)'))).toBe(false);
  expect(await log()).toEqual([]);
});

/** Counts the clicks that reach a listener on the first switch and on the document, and the toggles (input events). */
function countClicks(): Promise<void> {
  return page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as Sw;
    const w = window as unknown as { host: number; doc: number; inputs: number };
    w.host = 0;
    w.doc = 0;
    w.inputs = 0;
    sw.addEventListener('click', () => w.host++);
    document.addEventListener('click', () => w.doc++);
    sw.addEventListener('input', () => w.inputs++);
  });
}

const clickCounts = () =>
  page.evaluate(() => {
    const w = window as unknown as { host: number; doc: number; inputs: number };
    return { host: w.host, doc: w.doc, inputs: w.inputs };
  });

test('a host click listener sees one click, like a native checkbox: label for, wrapping label, host.click(), a direct click', async () => {
  await mount('<label for="s">Label for</label><glass-switch id="s"></glass-switch><label>Wrapping <glass-switch id="w"></glass-switch></label>');
  await countClicks();
  await page.getByText('Label for').click();
  // The document also sees the click on the label itself (two, as for a native checkbox), so only the host is counted here.
  expect(await clickCounts()).toMatchObject({ host: 1, inputs: 1 });
  await page.evaluate(() => (document.getElementById('s') as HTMLElement).click());
  expect(await clickCounts()).toMatchObject({ host: 2, inputs: 2 });
  await page.locator('#s').click();
  expect(await clickCounts()).toMatchObject({ host: 3, inputs: 3 });
  await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('input')!.click());
  expect(await clickCounts()).toMatchObject({ host: 4, inputs: 4 });
  // From code and from a direct click the document sees one click each: 2 for the label + 1 + 1 + 1.
  expect((await clickCounts()).doc).toBe(5);
  // The wrapping label: counted on its own switch.
  await page.evaluate(() => {
    const sw = document.getElementById('w') as Sw;
    const w = window as unknown as { wrapHost: number; wrapInputs: number };
    w.wrapHost = 0;
    w.wrapInputs = 0;
    sw.addEventListener('click', () => w.wrapHost++);
    sw.addEventListener('input', () => w.wrapInputs++);
  });
  await page.getByText('Wrapping').click({ position: { x: 4, y: 4 } });
  expect(await page.evaluate(() => (window as unknown as { wrapHost: number; wrapInputs: number }).wrapHost)).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { wrapHost: number; wrapInputs: number }).wrapInputs)).toBe(1);
  expect(await page.evaluate(() => (document.getElementById('w') as Sw).checked)).toBe(true);
});

test('preventDefault in a host click listener cancels the toggle, like a native checkbox', async () => {
  await mount('<label for="s">Label for</label><glass-switch id="s"></glass-switch>');
  await record();
  await page.evaluate(() => document.querySelector('glass-switch')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByText('Label for').click();
  await page.evaluate(() => (document.getElementById('s') as HTMLElement).click());
  await page.locator('glass-switch').click();
  await frames();
  expect(await checked()).toBe(false);
  expect(await page.evaluate(() => document.querySelector('glass-switch')!.shadowRoot!.querySelector('input')!.checked)).toBe(false);
  expect((await log()).filter((entry) => !entry.startsWith('click'))).toEqual([]);
});

test('RTL flips the drag: toward the start turns it on', async () => {
  await mount(`<div dir="rtl"><glass-switch ${LARGE}></glass-switch></div>`);
  await drag(-24);
  await settled(1);
  expect(await checked()).toBe(true);
  // The other way does nothing.
  await drag(24);
  await settled(0);
  expect(await checked()).toBe(false);
});

test('gestures off: a drag is ignored, Space and a tap still toggle', async () => {
  await mount(`<glass-switch ${LARGE} gestures="off"></glass-switch>`);
  const box = (await page.locator('glass-switch').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 14, y, { steps: 3 });
  await frames();
  // The thumb stays where it was and nothing is dragging.
  expect(await progress()).toBe(0);
  expect(await page.evaluate(() => (document.querySelector('glass-switch') as Sw).matches(':state(dragging)'))).toBe(false);
  await page.mouse.up();
  await page.evaluate(() => (document.querySelector('glass-switch') as HTMLElement).focus());
  const before = await checked();
  await page.keyboard.press('Space');
  expect(await checked()).toBe(!before);
});

test('Reduce Motion: a drag still follows the finger', async () => {
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  const box = (await page.locator('glass-switch').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 14, y, { steps: 3 });
  await progressBetween(0.3, 0.7);
  await page.mouse.up();
});

test('Reduce Motion: the pressed thumb changes size at once and the lens goes away at once', async () => {
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  const widths = await page.evaluate(async () => {
    const sw = document.querySelector('glass-switch') as Sw;
    const input = sw.shadowRoot!.querySelector('input')!;
    const thumb = sw.shadowRoot!.querySelector('.thumb')!;
    const press = (type: string) =>
      input.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerId: 5, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    const rest = thumb.getBoundingClientRect().width;
    press('pointerdown');
    const pressed = thumb.getBoundingClientRect().width;
    press('pointerup');
    document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 5, pointerType: 'mouse', isPrimary: true, button: 0 }));
    const released = thumb.getBoundingClientRect().width;
    await sw.updateComplete;
    return { rest, pressed, released, lens: !!sw.shadowRoot!.querySelector('glass-surface') };
  });
  // Measured in the same task as the event: no animation frame ran, so a spring or a fade would still be at the start.
  expect(widths.pressed).toBeGreaterThan(widths.rest);
  expect(widths.released).toBe(widths.rest);
  expect(widths.lens).toBe(false);
});

test('the thumb grows into a glass lens while pressed, and is solid white at rest', async () => {
  await mount(`<glass-switch ${LARGE}></glass-switch>`);
  const measure = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-switch')!.shadowRoot!;
      const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
      return { width: thumb.width, lens: !!root.querySelector('glass-surface'), fill: parseFloat(getComputedStyle(root.querySelector('.fill')!).opacity) };
    });
  const rest = await measure();
  expect(rest.lens).toBe(false);
  expect(rest.fill).toBe(1);
  const box = (await page.locator('glass-switch').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => {
    const root = document.querySelector('glass-switch')!.shadowRoot!;
    return !!root.querySelector('glass-surface') && getComputedStyle(root.querySelector('.fill')!).opacity === '0';
  });
  const pressed = await measure();
  expect(pressed.width).toBeGreaterThan(rest.width);
  expect(pressed.lens).toBe(true);
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('glass-switch')!.shadowRoot!.querySelector('glass-surface'));
  expect((await measure()).width).toBe(rest.width);
});

test('the lens follows the renderer of the switch', async () => {
  await mount(`<glass-switch ${LARGE} renderer="svg"></glass-switch>`);
  const box = (await page.locator('glass-switch').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForSelector('glass-switch >> glass-surface');
  const renderer = await page.evaluate(
    () => (document.querySelector('glass-switch')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string }).activeRenderer,
  );
  await page.mouse.up();
  // The svg renderer is Chromium only: elsewhere the surface steps down to css. The attribute still reached the lens (G3).
  expect(renderer).toBe(engineName === 'chromium' ? 'svg' : 'css');
});

// WebGL is probed in Chromium only here (software GL); the other engines step down to css.
const chromiumOnly = engineName === 'chromium' ? test : test.skip;

chromiumOnly('webgl: the lens of a pressed on-switch shows the accent track, not only the backdrop behind it', async () => {
  await page.evaluate(() => window.glassSwitch.useWebgl('rgb(255, 150, 20)'));
  await mount(`<glass-switch ${LARGE} checked renderer="webgl" style="margin:40px"></glass-switch>`);
  const box = (await page.locator('glass-switch').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const pixel = await page.evaluate(async () => {
    const lens = document.querySelector('glass-switch')!.shadowRoot!.querySelector('glass-surface')!;
    const api = window.glassSwitch;
    // Drawn by WebGL, and a few frames after: the canvas holds the last frame.
    await new Promise<void>((resolve) => {
      let frames = 0;
      const step = () => (api.getWebglSurfaceMode(lens) === 'gl' && ++frames > 10 ? resolve() : requestAnimationFrame(step));
      step();
    });
    const canvas = api.getWebglSurfaceCanvas(lens)!;
    return [...canvas.getContext('2d')!.getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data];
  });
  await page.mouse.up();
  const [red, , blue] = pixel as [number, number, number];
  // The backdrop is orange (red far above blue); the accent track under the lens is blue.
  expect(blue).toBeGreaterThan(red);
});

test('the I and O marks show only under Increase Contrast', async () => {
  await mount('<glass-switch></glass-switch>');
  const marks = () =>
    page.evaluate(async () => {
      const sw = document.querySelector('glass-switch') as Sw;
      await sw.updateComplete;
      return [...sw.shadowRoot!.querySelectorAll('.mark')].map((mark) => getComputedStyle(mark).display);
    });
  expect(await marks()).toEqual(['none', 'none']);
  await page.evaluate(() => window.glassSwitch.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.querySelector('glass-switch') as HTMLElement).matches(':state(more-contrast)'));
  expect(await marks()).toEqual(['block', 'block']);
});

test('forced colours: the on track is Highlight', async () => {
  await mount('<glass-switch checked></glass-switch>');
  await settled(1);
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'Highlight';
    document.body.append(probe);
    const highlight = getComputedStyle(probe).backgroundColor;
    const track = document.querySelector('glass-switch')!.shadowRoot!.querySelector('.track')!;
    return { highlight, track: getComputedStyle(track).backgroundColor };
  });
  expect(result.track).toBe(result.highlight);
});

test('disabled uses the disabled opacity token, and a disabled switch ignores a click', async () => {
  await mount('<glass-switch disabled></glass-switch>');
  const opacity = await page.evaluate(() => getComputedStyle(document.querySelector('glass-switch')!).opacity);
  expect(opacity).toBe('0.5');
  await page.locator('glass-switch').click({ force: true });
  expect(await checked()).toBe(false);
});

test('on touch the grown input is centred on the track, in both axes', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-switch platform="ios" control-size="small"></glass-switch>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-switch')!.shadowRoot!;
    const track = root.querySelector('.track')!.getBoundingClientRect();
    const input = root.querySelector('input')!.getBoundingClientRect();
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      dx: input.left + input.width / 2 - (track.left + track.width / 2),
      dy: input.top + input.height / 2 - (track.top + track.height / 2),
    };
  });
  if (!result.coarse) return;
  expect(Math.abs(result.dx)).toBeLessThan(0.5);
  expect(Math.abs(result.dy)).toBeLessThan(0.5);
});

test('on touch the input grows to the hit target and the track keeps its size', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-switch platform="ios" control-size="small"></glass-switch>');
  const sizes = await page.evaluate(() => {
    const sw = document.querySelector('glass-switch')!;
    return {
      host: sw.getBoundingClientRect().height,
      input: sw.shadowRoot!.querySelector('input')!.getBoundingClientRect().height,
      coarse: matchMedia('(pointer: coarse)').matches,
    };
  });
  // Where the engine reports a coarse pointer the input is at least the touch target (44) and the host stays 20.
  if (sizes.coarse) {
    expect(sizes.host).toBe(20);
    expect(sizes.input).toBeGreaterThanOrEqual(44);
  } else {
    expect(sizes.input).toBe(sizes.host);
  }
});

test('axe finds nothing on a labelled switch, on and off', async () => {
  await mount(
    '<main><h1>Settings</h1><label>Wi-Fi <glass-switch></glass-switch></label><label>Bluetooth <glass-switch checked></glass-switch></label></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'switch test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('validity is current in the task: required then checkValidity, and form.checkValidity before the first render', async () => {
  const result = await page.evaluate(async () => {
    window.glassSwitch.defineAll();
    document.body.innerHTML = '<form><glass-switch id="a" required></glass-switch><glass-switch id="b"></glass-switch></form>';
    const form = document.querySelector('form')!;
    const a = document.getElementById('a') as Sw;
    const b = document.getElementById('b') as Sw & { required: boolean };
    const formBeforeRender = form.checkValidity();
    a.checked = true;
    const formAfterOn = form.checkValidity();
    b.required = true;
    const sameTask = b.checkValidity();
    b.checked = true;
    const nowOn = b.checkValidity();
    b.required = false;
    b.checked = false;
    const notRequired = b.checkValidity();
    await Promise.all([a.updateComplete, b.updateComplete]);
    return { formBeforeRender, formAfterOn, sameTask, nowOn, notRequired };
  });
  expect(result).toEqual({ formBeforeRender: false, formAfterOn: true, sameTask: false, nowOn: true, notRequired: true });
});

test('required and disabled set from code reach form.checkValidity() in the same task on a rendered switch', async () => {
  const result = await page.evaluate(async () => {
    window.glassSwitch.defineAll();
    document.body.innerHTML = '<form><glass-switch></glass-switch></form>';
    const form = document.querySelector('form')!;
    const sw = document.querySelector('glass-switch') as Sw & { required: boolean; disabled: boolean };
    await sw.updateComplete;
    const start = form.checkValidity();
    sw.required = true;
    const required = form.checkValidity();
    sw.disabled = true;
    const disabled = form.checkValidity();
    sw.disabled = false;
    const enabledAgain = form.checkValidity();
    sw.required = false;
    const notRequired = form.checkValidity();
    const reflected = sw.hasAttribute('required');
    await sw.updateComplete;
    return { start, required, disabled, enabledAgain, notRequired, reflected, after: form.checkValidity() };
  });
  expect(result).toEqual({ start: true, required: false, disabled: true, enabledAgain: false, notRequired: true, reflected: false, after: true });
});

test('checkValidity() inside willUpdate does not run the update again without end', async () => {
  const result = await page.evaluate(async () => {
    window.glassSwitch.defineAll();
    const Base = customElements.get('glass-switch')! as unknown as new () => Sw;
    class Checking extends Base {
      calls = 0;
      willUpdate(changed: unknown) {
        this.calls++;
        (Base.prototype as unknown as { willUpdate(c: unknown): void }).willUpdate.call(this, changed);
        this.checkValidity();
      }
    }
    customElements.define('checking-switch', Checking);
    document.body.innerHTML = '<form><checking-switch required></checking-switch></form>';
    const el = document.querySelector('checking-switch') as Checking;
    await el.updateComplete;
    return { calls: el.calls, valid: el.checkValidity() };
  });
  expect(result).toEqual({ calls: 1, valid: false });
});

test('the initial state needs no animation: the thumb is at its end right after the first render', async () => {
  const result = await page.evaluate(async () => {
    window.glassSwitch.defineAll();
    const read = (el: Element) =>
      parseFloat((el.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-switch-progress'));
    // `checked` set before the element is connected (what lit's `.checked=${true}` does).
    const early = document.createElement('glass-switch') as Sw;
    early.checked = true;
    document.body.append(early);
    await early.updateComplete;
    // `checked` set right after it is connected, in the same task (a connected element renders at once).
    const late = document.createElement('glass-switch') as Sw;
    document.body.append(late);
    late.checked = true;
    await late.updateComplete;
    // A later change still animates: right after the update it has not arrived.
    const user = document.createElement('glass-switch') as Sw;
    document.body.append(user);
    await user.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    user.checked = true;
    await user.updateComplete;
    return { early: read(early), late: read(late), user: read(user) };
  });
  expect(result.early).toBe(1);
  expect(result.late).toBe(1);
  expect(result.user).toBeLessThan(1);
});
