// glass-stepper (S23): the spin button, the two buttons, hold to repeat, keys, form, validity, looks.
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
      lib: { entry: fileURLToPath(new URL('./stepper-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // The software rasteriser lets headless Chromium make a WebGL 2 context (the glass variant with `renderer="webgl"`).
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

type Stepper = HTMLElement & {
  value: string;
  min: string;
  max: string;
  step: string;
  required: boolean;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassStepper.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-stepper')].map((e) => (e as Stepper).updateComplete));
  }, markup);
}

const value = (index = 0) => page.evaluate((i) => (document.querySelectorAll('glass-stepper')[i] as Stepper).value, index);

/** The centre of a half of the first stepper, in page px. */
async function centre(which: 'increase' | 'decrease'): Promise<{ x: number; y: number }> {
  const box = (await page.locator(`glass-stepper .${which}`).first().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Whether the inner `<button>` of a half is disabled. */
function halfDisabled(which: 'increase' | 'decrease', index = 0): Promise<boolean> {
  return page.evaluate(
    async ([w, i]) => {
      const stepper = document.querySelectorAll('glass-stepper')[i as number] as Stepper;
      await stepper.updateComplete;
      const half = stepper.shadowRoot!.querySelector(`.${w}`) as HTMLElement & { updateComplete: Promise<unknown> };
      await half.updateComplete;
      return (half.shadowRoot!.querySelector('button') as HTMLButtonElement).disabled;
    },
    [which, index] as const,
  );
}

/** Focuses the spin button of the first stepper. */
function focusStepper(): Promise<void> {
  return page.evaluate(() => (document.querySelector('glass-stepper') as HTMLElement).focus());
}

/** Records the `input` and `change` events on the first stepper, with the value the host showed at that moment. */
function record(): Promise<void> {
  return page.evaluate(() => {
    const el = document.querySelector('glass-stepper') as Stepper;
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) el.addEventListener(type, () => log.push(`${type}:${el.value}`));
  });
}

const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

const formData = () => page.evaluate(() => [...new FormData(document.querySelector('form') as HTMLFormElement).entries()]);

test('the wrapped input is a number input with the spinbutton role, named by its label, and hidden', async () => {
  await mount('<label for="s">Quantity</label><glass-stepper id="s" min="0" max="9"></glass-stepper>');
  const info = await page.evaluate(() => {
    const input = document.querySelector('glass-stepper')!.shadowRoot!.querySelector('input')!;
    const box = input.getBoundingClientRect();
    return {
      type: input.type,
      inputmode: input.getAttribute('inputmode'),
      labelledBy: (input.ariaLabelledByElements ?? []).map((label) => label.textContent!.trim()),
      size: [box.width, box.height],
      opacity: getComputedStyle(input).opacity,
    };
  });
  expect(info).toEqual({ type: 'number', inputmode: 'none', labelledBy: ['Quantity'], size: [1, 1], opacity: '0' });
  expect(await page.getByRole('spinbutton', { name: 'Quantity' }).count()).toBe(1);
});

test('aria-label on the host names the spin button', async () => {
  await mount('<glass-stepper aria-label="Guests"></glass-stepper>');
  expect(await page.getByRole('spinbutton', { name: 'Guests' }).count()).toBe(1);
});

test('the buttons are named Increase and Decrease, and the names can be set', async () => {
  await mount(
    '<glass-stepper aria-label="A"></glass-stepper><glass-stepper aria-label="B" increase-label="Mehr" decrease-label="Weniger"></glass-stepper>',
  );
  const names = await page.evaluate(() =>
    [...document.querySelectorAll('glass-stepper')].map((el) =>
      ['increase', 'decrease'].map((which) => el.shadowRoot!.querySelector(`.${which}`)!.shadowRoot!.querySelector('button')!.getAttribute('aria-label')),
    ),
  );
  expect(names).toEqual([
    ['Increase', 'Decrease'],
    ['Mehr', 'Weniger'],
  ]);
});

test('the stepper is one Tab stop: the buttons are not reachable with Tab', async () => {
  await mount('<input id="before"><glass-stepper aria-label="Qty" min="0" max="5"></glass-stepper><input id="after">');
  await page.evaluate(() => document.getElementById('before')!.focus());
  await page.keyboard.press('Tab');
  const onStepper = () =>
    page.evaluate(() => {
      const el = document.querySelector('glass-stepper')!;
      return { host: document.activeElement === el, inner: el.shadowRoot!.activeElement?.localName };
    });
  expect(await onStepper()).toEqual({ host: true, inner: 'input' });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  await page.keyboard.press('Shift+Tab');
  expect(await onStepper()).toEqual({ host: true, inner: 'input' });
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

test('a press on a button steps once and does not move the focus', async () => {
  await mount('<input id="other"><glass-stepper aria-label="Qty" platform="ios" min="0" max="9" value="5" no-autorepeat></glass-stepper>');
  await page.evaluate(() => document.getElementById('other')!.focus());
  await record();
  const up = await centre('increase');
  await page.mouse.click(up.x, up.y);
  expect(await value()).toBe('6');
  const down = await centre('decrease');
  await page.mouse.click(down.x, down.y);
  expect(await value()).toBe('5');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('other');
  expect(await log()).toEqual(['input:6', 'change:6', 'input:5', 'change:5']);
});

test('the buttons respect min, max and step, and a half is disabled at its bound', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="5" step="2" value="2" no-autorepeat></glass-stepper>');
  const up = await centre('increase');
  const down = await centre('decrease');
  await page.mouse.click(up.x, up.y);
  expect(await value()).toBe('4');
  // max 5 and a step of 2 from 0: the largest valid value is 4, so the increase half is already out.
  expect(await halfDisabled('increase')).toBe(true);
  expect(await halfDisabled('decrease')).toBe(false);
  await page.mouse.click(up.x, up.y);
  expect(await value()).toBe('4');
  await page.mouse.click(down.x, down.y);
  await page.mouse.click(down.x, down.y);
  expect(await value()).toBe('0');
  expect(await halfDisabled('decrease')).toBe(true);
  expect(await halfDisabled('increase')).toBe(false);
});

test('an empty stepper steps from zero, and step="any" steps by one', async () => {
  await mount('<glass-stepper aria-label="Qty" step="any"></glass-stepper>');
  await focusStepper();
  await page.keyboard.press('ArrowUp');
  expect(await value()).toBe('1');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await value()).toBe('-1');
});

test('keys: arrows step, Left and Right flip in RTL, Page keys move ten steps, Home and End go to the bounds', async () => {
  await mount('<glass-stepper aria-label="Qty" min="0" max="100" step="5" value="50"></glass-stepper>');
  await focusStepper();
  const press = async (key: string, expected: string) => {
    await page.keyboard.press(key);
    expect([key, await value()]).toEqual([key, expected]);
  };
  await press('ArrowUp', '55');
  await press('ArrowRight', '60');
  await press('ArrowDown', '55');
  await press('ArrowLeft', '50');
  await press('PageUp', '100');
  await press('PageDown', '50');
  await press('PageDown', '0');
  await press('End', '100');
  await press('Home', '0');
  // RTL: Left adds, Right takes.
  await page.evaluate(() => document.querySelector('glass-stepper')!.setAttribute('dir', 'rtl'));
  await press('ArrowLeft', '5');
  await press('ArrowRight', '0');
  await press('ArrowUp', '5');
});

test('Home and End do nothing without min and max, and a max off the step grid ends on the grid', async () => {
  await mount('<glass-stepper aria-label="Qty" step="3" max="10" value="3"></glass-stepper>');
  await focusStepper();
  await page.keyboard.press('Home');
  expect(await value()).toBe('3');
  await page.keyboard.press('End');
  expect(await value()).toBe('9');
});

test('typing into the spin button is blocked', async () => {
  await mount('<glass-stepper aria-label="Qty" min="0" max="99" value="7"></glass-stepper>');
  await focusStepper();
  await record();
  await page.keyboard.type('123');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Delete');
  expect(await value()).toBe('7');
  expect(await log()).toEqual([]);
});

test('every step fires the native input then change, once each, with the value already current', async () => {
  await mount('<glass-stepper aria-label="Qty" value="1"></glass-stepper>');
  const seen = await page.evaluate(() => {
    const el = document.querySelector('glass-stepper') as Stepper;
    const types: { type: string; value: string; composed: boolean; target: boolean; native: boolean }[] = [];
    for (const type of ['input', 'change']) {
      el.addEventListener(type, (event) => {
        types.push({ type, value: el.value, composed: event.composed, target: event.target === el, native: !('detail' in event) });
      });
    }
    // No glass-* event reaches the host.
    const custom: string[] = [];
    (window as unknown as { custom: string[] }).custom = custom;
    const original = el.dispatchEvent.bind(el);
    el.dispatchEvent = (event: Event) => {
      if (!['input', 'change', 'invalid'].includes(event.type) && event.type.startsWith('glass')) custom.push(event.type);
      return original(event);
    };
    (el.shadowRoot!.querySelector('.increase') as HTMLElement).shadowRoot!.querySelector('button')!.click();
    return types;
  });
  expect(seen).toEqual([
    { type: 'input', value: '2', composed: true, target: true, native: true },
    { type: 'change', value: '2', composed: false, target: true, native: true },
  ]);
  expect(await page.evaluate(() => (window as unknown as { custom: string[] }).custom)).toEqual([]);
});

test('a held button repeats after 500 ms, then every 100 ms, and stops on release', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="0"></glass-stepper>');
  const up = await centre('increase');
  await page.mouse.move(up.x, up.y);
  await page.mouse.down();
  expect(await value()).toBe('1');
  await page.waitForTimeout(350);
  expect(await value()).toBe('1');
  await page.waitForTimeout(400);
  await page.mouse.up();
  // At 750 ms: the press, the first repeat at 500 and the repeats at 600 and 700. A slow machine may be a step short or over.
  const held = Number(await value());
  expect(held).toBeGreaterThanOrEqual(3);
  expect(held).toBeLessThanOrEqual(5);
  await page.waitForTimeout(350);
  expect(Number(await value())).toBe(held);
});

test('moving the pointer off the button stops the repeat', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="0"></glass-stepper>');
  const up = await centre('increase');
  await page.mouse.move(up.x, up.y);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.move(up.x + 200, up.y + 100);
  await page.waitForTimeout(800);
  expect(await value()).toBe('1');
  await page.mouse.up();
  expect(await value()).toBe('1');
});

test('no-autorepeat: a held button steps once', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" no-autorepeat></glass-stepper>');
  const up = await centre('increase');
  await page.mouse.move(up.x, up.y);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  expect(await value()).toBe('1');
});

test('the repeat runs under Reduce Motion, and ends at the bound', async () => {
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="4" value="0"></glass-stepper>');
  const up = await centre('increase');
  await page.mouse.move(up.x, up.y);
  await page.mouse.down();
  await page.waitForFunction(() => (document.querySelector('glass-stepper') as Stepper).value === '4');
  await page.waitForTimeout(300);
  await page.mouse.up();
  expect(await value()).toBe('4');
  expect(await halfDisabled('increase')).toBe(true);
});

test('a keyboard-less click (assistive technology, button.click()) steps once', async () => {
  await mount('<glass-stepper aria-label="Qty" value="3"></glass-stepper>');
  await page.evaluate(() => {
    const root = document.querySelector('glass-stepper')!.shadowRoot!;
    root.querySelector('.decrease')!.shadowRoot!.querySelector('button')!.click();
  });
  expect(await value()).toBe('2');
});

test('disabled: nothing steps, no key and no button, and the form data holds nothing', async () => {
  await mount('<form><glass-stepper name="q" aria-label="Qty" platform="ios" value="2" disabled></glass-stepper></form>');
  expect(await formData()).toEqual([]);
  const up = await centre('increase');
  await page.mouse.click(up.x, up.y);
  await page.evaluate(() => (document.querySelector('glass-stepper') as HTMLElement).focus());
  await page.keyboard.press('ArrowUp');
  expect(await value()).toBe('2');
  expect(await halfDisabled('increase')).toBe(true);
  expect(await halfDisabled('decrease')).toBe(true);
});

test('a disabled fieldset disables it', async () => {
  await mount('<form><fieldset id="f" disabled><glass-stepper name="q" aria-label="Qty" value="2"></glass-stepper></fieldset></form>');
  expect(await page.evaluate(() => document.querySelector('glass-stepper')!.matches(':state(disabled)'))).toBe(true);
  expect(await formData()).toEqual([]);
  await page.evaluate(() => (document.querySelector('glass-stepper') as Stepper).updateComplete);
  expect(await halfDisabled('increase')).toBe(true);
  await page.evaluate(() => ((document.getElementById('f') as HTMLFieldSetElement).disabled = false));
  expect(await formData()).toEqual([['q', '2']]);
  expect(await halfDisabled('increase')).toBe(false);
});

test('the value attribute is the default, the property is the current value, and a bad value is empty', async () => {
  await mount('<glass-stepper id="a" aria-label="A" value="4"></glass-stepper><glass-stepper id="b" aria-label="B"></glass-stepper>');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as Stepper;
    const b = document.getElementById('b') as Stepper;
    const start = [a.value, b.value];
    a.value = '8';
    b.value = 'abc';
    await Promise.all([a.updateComplete, b.updateComplete]);
    return {
      start,
      after: [a.value, b.value],
      attr: a.getAttribute('value'),
      inner: [a.shadowRoot!.querySelector('input')!.value, b.shadowRoot!.querySelector('input')!.value],
    };
  });
  expect(result).toEqual({ start: ['4', ''], after: ['8', ''], attr: '4', inner: ['8', ''] });
});

test('the form data holds name=value, a step shows in it, and a reset goes back to the value attribute', async () => {
  await mount('<form><glass-stepper name="q" aria-label="Qty" platform="ios" min="0" max="9" value="3" no-autorepeat></glass-stepper></form>');
  expect(await formData()).toEqual([['q', '3']]);
  const up = await centre('increase');
  await page.mouse.click(up.x, up.y);
  expect(await formData()).toEqual([['q', '4']]);
  // The property takes effect at once, before the next render.
  const direct = await page.evaluate(() => {
    (document.querySelector('glass-stepper') as Stepper).value = '7';
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(direct).toEqual([['q', '7']]);
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    const el = document.querySelector('glass-stepper') as Stepper;
    await el.updateComplete;
    return { value: el.value, inner: el.shadowRoot!.querySelector('input')!.value, entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(after).toEqual({ value: '3', inner: '3', entries: [['q', '3']] });
});

test('the value is restored on history navigation', async () => {
  // A real http origin, so the browser keeps form state across navigations. no-store keeps bfcache out of it.
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassStepper.defineAll()</script>
           <form><glass-stepper name="q" aria-label="Qty" platform="ios" min="0" max="20" value="3" no-autorepeat></glass-stepper></form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await page.waitForSelector('glass-stepper');
  await page.waitForFunction(() => (document.querySelector('glass-stepper') as Stepper).updateComplete);
  const up = await centre('increase');
  await page.mouse.click(up.x, up.y);
  await page.mouse.click(up.x, up.y);
  expect(await value()).toBe('5');
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-stepper');
  await page.waitForFunction(() => (document.querySelector('glass-stepper') as Stepper).value === '5');
  expect(await formData()).toEqual([['q', '5']]);
});

test('validity is the native one: required, min, max and step, and invalid fires on the host', async () => {
  await mount(
    `<form>
      <glass-stepper id="req" name="r" aria-label="R" required></glass-stepper>
      <glass-stepper id="min" name="a" aria-label="A" min="2" value="1"></glass-stepper>
      <glass-stepper id="max" name="b" aria-label="B" max="2" value="3"></glass-stepper>
      <glass-stepper id="step" name="c" aria-label="C" min="0" step="2" value="3"></glass-stepper>
      <glass-stepper id="ok" name="d" aria-label="D" min="0" max="9" step="3" value="6"></glass-stepper>
    </form>`,
  );
  const result = await page.evaluate(async () => {
    const out: Record<string, unknown> = {};
    for (const id of ['req', 'min', 'max', 'step', 'ok']) {
      const el = document.getElementById(id) as Stepper;
      let invalid = 0;
      let composedInvalid = false;
      el.addEventListener('invalid', (event) => {
        invalid++;
        composedInvalid = event.target === el;
      });
      const valid = el.checkValidity();
      const v = el.validity;
      out[id] = { valid, invalid, target: invalid === 0 || composedInvalid, missing: v.valueMissing, under: v.rangeUnderflow, over: v.rangeOverflow, mismatch: v.stepMismatch };
    }
    return out;
  });
  expect(result).toEqual({
    req: { valid: false, invalid: 1, target: true, missing: true, under: false, over: false, mismatch: false },
    min: { valid: false, invalid: 1, target: true, missing: false, under: true, over: false, mismatch: false },
    max: { valid: false, invalid: 1, target: true, missing: false, under: false, over: true, mismatch: false },
    step: { valid: false, invalid: 1, target: true, missing: false, under: false, over: false, mismatch: true },
    ok: { valid: true, invalid: 0, target: true, missing: false, under: false, over: false, mismatch: false },
  });
});

test('validity follows a step and code in the same task, and form.checkValidity() works before the first render', async () => {
  const result = await page.evaluate(async () => {
    window.glassStepper.defineAll();
    document.body.innerHTML = '<form><glass-stepper id="a" aria-label="A" required></glass-stepper></form>';
    const form = document.querySelector('form')!;
    const a = document.getElementById('a') as Stepper;
    const empty = form.checkValidity();
    a.value = '2';
    const filled = form.checkValidity();
    a.min = '5';
    const under = a.checkValidity();
    return { empty, filled, under };
  });
  expect(result).toEqual({ empty: false, filled: true, under: false });
});

test('the glass variant draws a glass surface, the flat one does not, and a renderer switch keeps the value', async () => {
  await mount('<glass-stepper id="g" aria-label="G" variant="glass" value="4" renderer="css"></glass-stepper><glass-stepper id="f" aria-label="F" value="4"></glass-stepper>');
  const surfaces = await page.evaluate(() => ['g', 'f'].map((id) => !!document.getElementById(id)!.shadowRoot!.querySelector('glass-surface')));
  expect(surfaces).toEqual([true, false]);
  // The halves of the glass look are borderless: the surface is the capsule.
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('.increase')!.getAttribute('variant'))).toBe('borderless');
  // The svg renderer is Chromium only, and no WebGL renderer is registered here: both step down (svg in Chromium, css elsewhere).
  const down = engineName === 'chromium' ? 'svg' : 'css';
  for (const [renderer, expected] of [['svg', down], ['webgl', down], ['css', 'css']] as const) {
    const kept = await page.evaluate(async (r) => {
      const el = document.getElementById('g') as Stepper;
      el.setAttribute('renderer', r);
      await el.updateComplete;
      el.shadowRoot!.querySelector<HTMLElement>('.increase')!.shadowRoot!.querySelector('button')!.click();
      el.shadowRoot!.querySelector<HTMLElement>('.decrease')!.shadowRoot!.querySelector('button')!.click();
      return el.value;
    }, renderer);
    expect(kept).toBe('4');
    // The renderer reached the glass surface of the capsule.
    await page.waitForFunction(
      (name) => (document.getElementById('g')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string | null }).activeRenderer === name,
      expected,
    );
  }
});

test('the kit sizes: iOS 92x32 with halves 46x32, macOS 20x24 with halves 20x12; macOS stacks the chevrons', async () => {
  await mount('<glass-stepper id="i" aria-label="I" platform="ios"></glass-stepper><glass-stepper id="m" aria-label="M" platform="macos"></glass-stepper>');
  const sizes = await page.evaluate(() =>
    ['i', 'm'].map((id) => {
      const root = document.getElementById(id)!.shadowRoot!;
      const rect = (selector: string) => {
        const box = root.querySelector(selector)!.getBoundingClientRect();
        return [box.width, box.height, box.left, box.top];
      };
      const host = document.getElementById(id)!.getBoundingClientRect();
      return { host: [host.width, host.height], inc: rect('.increase'), dec: rect('.decrease'), separator: rect('.separator').slice(0, 2), radius: getComputedStyle(root.querySelector('.base')!).borderTopLeftRadius };
    }),
  );
  const [ios, mac] = sizes as [(typeof sizes)[number], (typeof sizes)[number]];
  expect(ios.host).toEqual([92, 32]);
  expect(ios.inc.slice(0, 2)).toEqual([46, 32]);
  expect(ios.dec.slice(0, 2)).toEqual([46, 32]);
  expect(ios.dec[2]!).toBeLessThan(ios.inc[2]!);
  expect(ios.separator).toEqual([1, 24]);
  expect(mac.host).toEqual([20, 24]);
  expect(mac.inc.slice(0, 2)).toEqual([20, 12]);
  expect(mac.dec.slice(0, 2)).toEqual([20, 12]);
  expect(mac.inc[3]!).toBeLessThan(mac.dec[3]!);
  expect(mac.separator).toEqual([14, 1]);
  expect(mac.radius).toBe('6px');
});

test('RTL mirrors the iOS capsule: the minus is on the inline-start side, which is the right', async () => {
  await mount('<glass-stepper aria-label="I" platform="ios" dir="rtl"></glass-stepper>');
  const left = await page.evaluate(() => {
    const root = document.querySelector('glass-stepper')!.shadowRoot!;
    return [root.querySelector('.decrease')!.getBoundingClientRect().left, root.querySelector('.increase')!.getBoundingClientRect().left];
  });
  expect(left[0]!).toBeGreaterThan(left[1]!);
});

test('the platform resolves at four levels: the default, the global setting, a glass-config area and the component', async () => {
  await mount('<glass-stepper id="a" aria-label="A"></glass-stepper>');
  const width = (selector: string) => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().width, selector);
  // The default on a desktop is macOS.
  expect(await width('#a')).toBe(20);
  await page.evaluate(() => window.glassStepper.configure({ platform: 'ios' }));
  await page.waitForFunction(() => document.querySelector('#a')!.getBoundingClientRect().width === 92);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<glass-config platform="macos"><glass-stepper id="b" aria-label="B"></glass-stepper></glass-config>');
  });
  await page.waitForFunction(() => document.querySelector('#b')!.getBoundingClientRect().width === 20);
  await page.evaluate(() => document.querySelector('#b')!.setAttribute('platform', 'ios'));
  await page.waitForFunction(() => document.querySelector('#b')!.getBoundingClientRect().width === 92);
  await page.evaluate(() => window.glassStepper.resetConfig());
});

test('light and dark: the iOS half is the tertiary fill, and the glyph colour differs from the fill in both', async () => {
  const colours = async (scheme: 'light' | 'dark') => {
    await page.emulateMedia({ colorScheme: scheme });
    await mount('<glass-stepper aria-label="Qty" platform="ios"></glass-stepper>');
    return page.evaluate(() => {
      const half = document.querySelector('glass-stepper')!.shadowRoot!.querySelector('.increase')!;
      const button = half.shadowRoot!.querySelector('button')!;
      return { fill: getComputedStyle(half.shadowRoot!.querySelector('.fill')!).backgroundColor, glyph: getComputedStyle(button).color };
    });
  };
  const light = await colours('light');
  const dark = await colours('dark');
  expect(light.fill).not.toBe('rgba(0, 0, 0, 0)');
  expect(dark.fill).not.toBe(light.fill);
  // The glyph is drawn in the colour of the button: visible (not clear) and not the fill colour, in each scheme.
  for (const scheme of [light, dark]) {
    expect(scheme.glyph).not.toBe('rgba(0, 0, 0, 0)');
    expect(scheme.glyph).not.toBe(scheme.fill);
  }
});

test('the focus ring shows on the capsule while the spin button has the focus from the keyboard', async () => {
  await mount('<input id="before"><glass-stepper aria-label="Qty" platform="ios"></glass-stepper>');
  const outline = () =>
    page.evaluate(() => getComputedStyle(document.querySelector('glass-stepper')!.shadowRoot!.querySelector('.base')!).outlineStyle);
  expect(await outline()).toBe('none');
  await page.evaluate(() => document.getElementById('before')!.focus());
  await page.keyboard.press('Tab');
  expect(await outline()).toBe('auto');
});

test('forced colours: the capsule has a border and the glass is not drawn', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" variant="glass"></glass-stepper>');
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-stepper')!.shadowRoot!;
    return { border: getComputedStyle(root.querySelector('.base')!).borderTopWidth, surface: getComputedStyle(root.querySelector('glass-surface')!).display };
  });
  expect(result.border).not.toBe('0px');
  expect(result.surface).toBe('none');
});

/** Fires a touch pointer event on a half of the first stepper (the browser does this for a finger; the test has no touch screen). */
function touch(
  type: 'pointerdown' | 'pointerup' | 'pointercancel',
  which: 'increase' | 'decrease' = 'increase',
  options: { id?: number; at?: 'half' | 'away' } = {},
) {
  return page.evaluate(
    ([t, w, id, at]) => {
      const half = document.querySelector('glass-stepper')!.shadowRoot!.querySelector(`.${w}`)!;
      const rect = half.getBoundingClientRect();
      // A lift is over the half, or far away from the stepper.
      const [clientX, clientY] = at === 'away' ? [rect.left - 200, rect.top - 200] : [rect.left + rect.width / 2, rect.top + rect.height / 2];
      const init = { bubbles: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, buttons: t === 'pointerdown' ? 1 : 0, clientX, clientY };
      (t === 'pointerdown' ? half : window).dispatchEvent(new PointerEvent(t!, init));
    },
    [type, which, options.id ?? 11, options.at ?? 'half'] as const,
  );
}

test('touch: a lift away from the half does not step, and the lift of another finger does not end the press', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="5" no-autorepeat></glass-stepper>');
  // Slid off the half (implicit capture sends no pointerleave) and lifted elsewhere: no step.
  await touch('pointerdown');
  await touch('pointerup', 'increase', { at: 'away' });
  expect(await value()).toBe('5');
  // Another finger lifts first: the press goes on, and its own lift over the half steps once.
  await touch('pointerdown');
  await touch('pointerup', 'increase', { id: 12 });
  expect(await value()).toBe('5');
  await touch('pointerup');
  expect(await value()).toBe('6');
});

test('touch: a press does not step when it lands, so a scroll that starts on the stepper (pointercancel) changes nothing', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="5"></glass-stepper>');
  await record();
  await touch('pointerdown');
  expect(await value()).toBe('5');
  await touch('pointercancel');
  await page.waitForTimeout(700);
  // No step at the landing, none at the cancel and no repeat afterwards.
  expect(await value()).toBe('5');
  expect(await log()).toEqual([]);
});

test('touch: the pointercancel of a second finger does not end the press of the first', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="5" no-autorepeat></glass-stepper>');
  await touch('pointerdown');
  await touch('pointercancel', 'increase', { id: 12 });
  await touch('pointerup');
  expect(await value()).toBe('6');
});

test('touch: a tap steps once when the finger lifts, and a hold steps from the first repeat on', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="5"></glass-stepper>');
  await touch('pointerdown');
  await touch('pointerup');
  expect(await value()).toBe('6');
  await page.waitForTimeout(700);
  expect(await value()).toBe('6');
  await touch('pointerdown', 'decrease');
  expect(await value()).toBe('6');
  await page.waitForTimeout(650);
  const held = Number(await value());
  // Held past 500 ms: the first repeat has stepped down, and the lift adds nothing.
  expect(held).toBeLessThan(6);
  await touch('pointerup', 'decrease');
  expect(Number(await value())).toBe(held);
});

test('touch with no-autorepeat: a tap steps once on lift, a hold steps only on lift', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="5" no-autorepeat></glass-stepper>');
  await touch('pointerdown');
  await page.waitForTimeout(700);
  expect(await value()).toBe('5');
  await touch('pointerup');
  expect(await value()).toBe('6');
});

test('the hit areas are the hit target (44 on touch), centred on each half, and never reach into the other half (iOS)', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="20" value="10" no-autorepeat style="margin:40px;--glass-size-hit-target:44px"></glass-stepper>');
  const box = async (which: 'increase' | 'decrease') => (await page.locator(`glass-stepper .${which}`).boundingBox())!;
  const inc = await box('increase');
  const dec = await box('decrease');
  // The halves are 32 high: 6 px above or below is inside a 44 high hit area, centred on the half.
  await page.mouse.click(inc.x + inc.width / 2, inc.y - 5);
  expect(await value()).toBe('11');
  await page.mouse.click(dec.x + dec.width / 2, dec.y + dec.height + 5);
  expect(await value()).toBe('10');
  // Outside 44 high nothing is hit.
  await page.mouse.click(inc.x + inc.width / 2, inc.y - 9);
  expect(await value()).toBe('10');
  // The shared edge: a point on each side of the join belongs to its own half.
  const join = inc.x > dec.x ? inc.x : dec.x + dec.width;
  await page.mouse.click(join + 1, inc.y + inc.height / 2);
  expect(await value()).toBe('11');
  await page.mouse.click(join - 1, inc.y + inc.height / 2);
  expect(await value()).toBe('10');
});

test('the hit areas are the hit target (28 with a mouse), centred on each half, and never reach into the other half (macOS)', async () => {
  await mount('<glass-stepper aria-label="Qty" platform="macos" min="0" max="20" value="10" no-autorepeat style="margin:40px"></glass-stepper>');
  const box = async (which: 'increase' | 'decrease') => (await page.locator(`glass-stepper .${which}`).boundingBox())!;
  const inc = await box('increase');
  const dec = await box('decrease');
  // The halves are 20 wide: 3 px outside the half, on each side, is inside a 28 wide hit area.
  await page.mouse.click(inc.x - 3, inc.y + inc.height / 2);
  expect(await value()).toBe('11');
  await page.mouse.click(dec.x + dec.width + 3, dec.y + dec.height / 2);
  expect(await value()).toBe('10');
  await page.mouse.click(inc.x - 6, inc.y + inc.height / 2);
  expect(await value()).toBe('10');
  // The halves are 12 high: each grows outward to the minimum hit target (20), the top half up and the bottom half down.
  expect(inc.height).toBe(12);
  await page.mouse.click(inc.x + inc.width / 2, inc.y - 7);
  expect(await value()).toBe('11');
  await page.mouse.click(dec.x + dec.width / 2, dec.y + dec.height + 7);
  expect(await value()).toBe('10');
  await page.mouse.click(inc.x + inc.width / 2, inc.y - 10);
  await page.mouse.click(dec.x + dec.width / 2, dec.y + dec.height + 10);
  expect(await value()).toBe('10');
  // The shared edge, one pixel on each side of the join.
  const join = dec.y;
  await page.mouse.click(inc.x + inc.width / 2, join - 1);
  expect(await value()).toBe('11');
  await page.mouse.click(inc.x + inc.width / 2, join + 1);
  expect(await value()).toBe('10');
});

test('the arrow keys follow the drawn direction (CSS), not the locale: lang="ar" without dir is still left to right', async () => {
  await page.evaluate(() => (document.documentElement.lang = 'ar'));
  await mount('<glass-stepper aria-label="Qty" platform="ios" min="0" max="100" value="50"></glass-stepper>');
  await focusStepper();
  await page.keyboard.press('ArrowRight');
  expect(await value()).toBe('51');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await value()).toBe('49');
  // The plus half is drawn on the right.
  const right = await page.evaluate(() => {
    const root = document.querySelector('glass-stepper')!.shadowRoot!;
    return root.querySelector('.increase')!.getBoundingClientRect().left > root.querySelector('.decrease')!.getBoundingClientRect().left;
  });
  expect(right).toBe(true);
});

test('step="any" never moves against the key: a value past the max does not come down on "+", and Home with a bad min does nothing', async () => {
  await mount(
    `<glass-stepper id="a" aria-label="A" step="any" max="10" value="20"></glass-stepper>
     <glass-stepper id="b" aria-label="B" min="abc" max="Infinity" value="7"></glass-stepper>`,
  );
  await focusStepper();
  await record();
  await page.keyboard.press('ArrowUp');
  expect(await value()).toBe('20');
  expect(await log()).toEqual([]);
  // "-" from above the max goes to the max (the bound clamps), it does not jump below it.
  await page.keyboard.press('ArrowDown');
  expect(await value()).toBe('10');
  await page.focus('glass-stepper >> nth=1');
  await page.evaluate(() => {
    const el = document.getElementById('b') as Stepper;
    (window as unknown as { log: string[] }).log = [];
    for (const type of ['input', 'change']) el.addEventListener(type, () => (window as unknown as { log: string[] }).log.push(type));
  });
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  // `min="abc"` and `max="Infinity"` are no bounds for a native number input: the value stays and nothing fires.
  expect(await value(1)).toBe('7');
  expect(await log()).toEqual([]);
});

test('axe finds nothing on a labelled stepper, flat and glass, at a bound and in the middle', async () => {
  await mount(
    `<main><h1>Order</h1>
      <label for="a">Quantity</label><glass-stepper id="a" min="0" max="5" value="5"></glass-stepper>
      <glass-stepper aria-label="Guests" variant="glass" platform="ios" min="0" max="5" value="2"></glass-stepper>
    </main>`,
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'stepper test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
