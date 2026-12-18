// The opt-in toggle of GlassButtonBase and the radio type and label helper of GlassToggleInputBase (S07 groundwork),
// run in real Chromium through two throwaway components (toggle-fixture.ts).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type Toggle = InstanceType<typeof window.GlassTestToggle>;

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
      lib: { entry: fileURLToPath(new URL('./toggle-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

async function mount(markup: string) {
  await page.evaluate(async (html) => {
    window.defineToggleFixtures();
    document.body.innerHTML = html;
    const all = [...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-test-toggle, glass-test-radio')];
    await Promise.all(all.map((el) => el.updateComplete));
  }, markup);
}

const formData = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);

test('a plain button has no toggle: no aria-pressed, no `on` state, submits', async () => {
  await mount('<form><glass-test-toggle name="n" value="v">Go</glass-test-toggle></form>');
  const result = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    let submits = 0;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submits++;
    });
    el.shadowRoot!.querySelector('button')!.click();
    return { submits, pressedAttr: el.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'), on: el.matches(':state(on)') };
  });
  expect(result).toEqual({ submits: 1, pressedAttr: null, on: false });
});

test('toggle: aria-pressed, click toggles, input then change after the click, never submits', async () => {
  await mount('<form><glass-test-toggle toggling name="n">Bold</glass-test-toggle></form>');
  const result = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    const log: string[] = [];
    let submits = 0;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submits++;
    });
    for (const name of ['click', 'input', 'change']) el.addEventListener(name, () => log.push(`${name}:${el.pressed}`));
    const button = el.shadowRoot!.querySelector('button')!;
    const before = button.getAttribute('aria-pressed');
    button.click();
    await el.updateComplete;
    return {
      before,
      after: button.getAttribute('aria-pressed'),
      pressed: el.pressed,
      on: el.matches(':state(on)'),
      log,
      submits,
      innerType: button.type,
    };
  });
  expect(result.before).toBe('false');
  expect(result.after).toBe('true');
  expect(result.pressed).toBe(true);
  expect(result.on).toBe(true);
  // The click reaches listeners first, then the native input and change, like a checkbox.
  expect(result.log).toEqual(['click:false', 'input:true', 'change:true']);
  expect(result.submits).toBe(0);
  expect(await formData()).toEqual([['n', 'on']]);
});

test('toggle: Space and Enter toggle, disabled and loading do not', async () => {
  await mount('<glass-test-toggle toggling>One</glass-test-toggle><glass-test-toggle toggling disabled>Two</glass-test-toggle><glass-test-toggle toggling loading>Three</glass-test-toggle>');
  const hosts = page.locator('glass-test-toggle');
  await hosts.nth(0).locator('button').focus();
  await page.keyboard.press('Space');
  expect(await hosts.nth(0).evaluate((el: Toggle) => el.pressed)).toBe(true);
  await page.keyboard.press('Enter');
  expect(await hosts.nth(0).evaluate((el: Toggle) => el.pressed)).toBe(false);
  await hosts.nth(1).evaluate((el) => el.shadowRoot!.querySelector('button')!.click());
  await hosts.nth(2).evaluate((el) => el.shadowRoot!.querySelector('button')!.click());
  expect(await hosts.nth(1).evaluate((el: Toggle) => el.pressed)).toBe(false);
  expect(await hosts.nth(2).evaluate((el: Toggle) => el.pressed)).toBe(false);
});

test('toggle: a click cancelled by a listener does not toggle and fires nothing', async () => {
  await mount('<glass-test-toggle toggling>Bold</glass-test-toggle>');
  const result = await page.evaluate(async () => {
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    el.addEventListener('click', (e) => e.preventDefault());
    let events = 0;
    el.addEventListener('input', () => events++);
    el.addEventListener('change', () => events++);
    el.shadowRoot!.querySelector('button')!.click();
    return { pressed: el.pressed, events };
  });
  expect(result).toEqual({ pressed: false, events: 0 });
});

test('toggle form model: default from the attribute, current from the property, value, reset, restore', async () => {
  await mount('<form><glass-test-toggle toggling pressed name="n" value="yes">Bold</glass-test-toggle></form>');
  expect(await formData()).toEqual([['n', 'yes']]);
  const steps = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    const read = () => [...new FormData(form).entries()].map(([k, v]) => `${k}=${v}`).join('&');
    const out: Record<string, unknown> = {};
    el.pressed = false;
    out.off = read();
    el.formStateRestoreCallback('on', 'restore');
    out.restoredOn = read() + '|' + el.pressed;
    el.formStateRestoreCallback('off', 'restore');
    out.restoredOff = read() + '|' + el.pressed;
    form.reset();
    out.reset = read() + '|' + el.pressed + '|' + el.hasAttribute('pressed');
    return out;
  });
  expect(steps).toEqual({ off: '', restoredOn: 'n=yes|true', restoredOff: '|false', reset: 'n=yes|true|true' });
});

test('toggle: empty value submits "on"; a property set before define wins over the attribute', async () => {
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<form><glass-test-toggle toggling pressed name="n"></glass-test-toggle></form>';
    // Not defined yet: the property is an own property of the plain element.
    (document.querySelector('glass-test-toggle') as unknown as { pressed: boolean }).pressed = false;
    window.defineTestToggle();
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    await el.updateComplete;
    return { pressed: el.pressed, data: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(result).toEqual({ pressed: false, data: [] });
  await page.evaluate(() => {
    document.querySelector<Toggle>('glass-test-toggle')!.pressed = true;
  });
  expect(await formData()).toEqual([['n', 'on']]);
});

test('toggle: when `togglable` ends, aria-pressed and the form value go', async () => {
  await mount('<form><glass-test-toggle toggling pressed name="n">Bold</glass-test-toggle></form>');
  const result = await page.evaluate(async () => {
    const el = document.querySelector<Toggle>('glass-test-toggle')!;
    el.toggling = false;
    await el.updateComplete;
    return {
      pressedAttr: el.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'),
      on: el.matches(':state(on)'),
      data: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(result).toEqual({ pressedAttr: null, on: false, data: [] });
});

test('radio type and label: one toggle per click on the text, siblings off without events, named by the text', async () => {
  await mount(
    '<form><label for="a">Colour</label><glass-test-radio id="a" name="c" value="red">Red</glass-test-radio>' +
      '<glass-test-radio name="c" value="blue" checked>Blue</glass-test-radio></form>',
  );
  const types = await page.evaluate(() => [...document.querySelectorAll('glass-test-radio')].map((el) => el.shadowRoot!.querySelector('input')!.type));
  expect(types).toEqual(['radio', 'radio']);
  expect(await formData()).toEqual([['c', 'blue']]);

  // Clicking the text of the first radio. Counts input and change on both hosts.
  await page.evaluate(() => {
    (window as unknown as { seen: string[] }).seen = [];
    document.querySelectorAll('glass-test-radio').forEach((el, i) => {
      for (const name of ['input', 'change']) el.addEventListener(name, () => (window as unknown as { seen: string[] }).seen.push(`${i}:${name}`));
    });
  });
  await page.locator('glass-test-radio').first().getByText('Red').click();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['0:input', '0:change']);
  expect(await formData()).toEqual([['c', 'red']]);
  const checked = await page.evaluate(() => [...document.querySelectorAll<HTMLElement & { checked: boolean }>('glass-test-radio')].map((el) => el.checked));
  expect(checked).toEqual([true, false]);

  // A checked radio stays checked when it is clicked again (native), and fires nothing.
  await page.locator('glass-test-radio').first().getByText('Red').click();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['0:input', '0:change']);

  // Name: the outer label first, then the slotted text.
  expect(await page.getByRole('radio', { name: 'Colour Red' }).count()).toBe(1);
  expect(await page.getByRole('radio', { name: 'Blue' }).count()).toBe(1);
});

test('radio label: aria-label of the host wins over the slotted text', async () => {
  await mount('<glass-test-radio aria-label="Warm" name="c">Red</glass-test-radio>');
  expect(await page.getByRole('radio', { name: 'Warm' }).count()).toBe(1);
});
