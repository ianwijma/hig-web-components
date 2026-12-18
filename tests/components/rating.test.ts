// glass-rating (S24): native radios in one shadow root, the keys of S24-e, clearing (S24-d), read-only, hover preview,
// star names through Intl (S24-c), the form, touch hit areas and forced colours.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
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
      lib: { entry: fileURLToPath(new URL('./rating-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };
type Rating = Updatable & {
  value: string;
  max: number;
  required: boolean;
  disabled: boolean;
  readOnly: boolean;
  validity: ValidityState;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formStateRestoreCallback(state: string | null, mode: 'restore' | 'autocomplete'): void;
};

/** Puts markup in the page. `defined: false` leaves the tag undefined, to test what happens before the upgrade. */
async function mount(markup: string, defined = true) {
  await page.evaluate(
    async ([m, def]) => {
      document.body.innerHTML = m as string;
      if (def) {
        window.glassRating.defineAll();
        await Promise.all([...document.querySelectorAll('glass-rating')].map((e) => (e as Updatable).updateComplete));
      }
    },
    [markup, defined] as const,
  );
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const RATING = (attributes = '') => `<glass-rating id="r" aria-label="Rating" ${attributes}></glass-rating>`;

/** Records the `input` and `change` events of the host, in order. */
const record = () =>
  page.evaluate(() => {
    const w = window as unknown as { events: string[] };
    w.events = [];
    const host = document.getElementById('r')!;
    for (const type of ['input', 'change']) host.addEventListener(type, () => w.events.push(type));
  });

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events);

const info = () =>
  page.evaluate(() => {
    const host = document.getElementById('r') as Rating;
    const root = host.shadowRoot!;
    const radios = [...root.querySelectorAll<HTMLInputElement>('input.control')];
    const form = host.closest('form');
    return {
      value: host.value,
      count: radios.length,
      checked: radios.map((radio) => radio.checked),
      values: radios.map((radio) => radio.value),
      disabled: radios.map((radio) => radio.disabled),
      names: radios.map((radio) => radio.getAttribute('aria-label')),
      on: [...root.querySelectorAll('.star')].map((star) => star.classList.contains('on')),
      focused: radios.findIndex((radio) => radio === root.activeElement),
      form: form ? [...new FormData(form).entries()] : null,
    };
  });

/** Focuses the radio of star `n` (1 based). */
const focusStar = (n: number) => page.locator('glass-rating input.control').nth(n - 1).focus();

// Structure

test('renders a radiogroup named by the app, one native radio per star in one group, with an outline and a filled icon each', async () => {
  await mount(RATING('value="3"'));
  const result = await page.evaluate(() => {
    const root = document.getElementById('r')!.shadowRoot!;
    const base = root.querySelector('.base')!;
    const radios = [...root.querySelectorAll<HTMLInputElement>('input.control')];
    return {
      role: base.getAttribute('role'),
      name: base.getAttribute('aria-label'),
      types: radios.map((radio) => radio.type),
      groups: new Set(radios.map((radio) => radio.name)).size,
      stars: root.querySelectorAll('label.star').length,
      outline: root.querySelectorAll('.star .outline').length,
      filled: root.querySelectorAll('.star .filled').length,
      outlineName: (root.querySelector('.outline') as HTMLElement & { icon: { name: string; filled: boolean } }).icon,
      filledName: (root.querySelector('.filled') as HTMLElement & { icon: { name: string; filled: boolean } }).icon,
    };
  });
  expect(result.role).toBe('radiogroup');
  expect(result.name).toBe('Rating');
  expect(result.types).toEqual(['radio', 'radio', 'radio', 'radio', 'radio']);
  expect(result.groups).toBe(1);
  expect(result.stars).toBe(5);
  expect(result.outline).toBe(5);
  expect(result.filled).toBe(5);
  expect(result.outlineName).toMatchObject({ name: 'star', filled: false });
  expect(result.filledName).toMatchObject({ name: 'star', filled: true });
  const state = await info();
  expect(state.values).toEqual(['1', '2', '3', '4', '5']);
  expect(state.checked).toEqual([false, false, true, false, false]);
  // Stars up to the value are on; all five positions show.
  expect(state.on).toEqual([true, true, true, false, false]);
});

test('value 0 checks no radio and shows five empty stars', async () => {
  await mount(`<form>${RATING()}</form>`);
  const state = await info();
  expect(state.value).toBe('0');
  expect(state.checked).toEqual([false, false, false, false, false]);
  expect(state.on).toEqual([false, false, false, false, false]);
  expect(state.form).toEqual([]);
});

test('the Tab stop is the checked star, and the first star while none is checked', async () => {
  await mount(`<button id="before">before</button>${RATING('value="3"')}<glass-rating id="r2" aria-label="Other"></glass-rating>`);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect((await info()).focused).toBe(2);
  await page.keyboard.press('Tab');
  const second = await page.evaluate(() => {
    const root = document.getElementById('r2')!.shadowRoot!;
    return [...root.querySelectorAll('input.control')].indexOf(root.activeElement as HTMLInputElement);
  });
  expect(second).toBe(0);
});

// Keys (S24-e)

test('arrow keys add and take off one and fire input then change once each (LTR)', async () => {
  await mount(RATING('value="3"'));
  await record();
  await focusStar(3);
  await page.keyboard.press('ArrowRight');
  let state = await info();
  expect(state.value).toBe('4');
  expect(state.checked).toEqual([false, false, false, true, false]);
  expect(state.focused).toBe(3);
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('ArrowUp');
  expect((await info()).value).toBe('5');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  state = await info();
  expect(state.value).toBe('3');
  expect(state.focused).toBe(2);
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change', 'input', 'change']);
});

test('the arrows stop at max and at 0 and do not wrap, and nothing fires there', async () => {
  await mount(RATING('value="5"'));
  await record();
  await focusStar(5);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  expect((await info()).value).toBe('5');
  expect(await events()).toEqual([]);
  await page.evaluate(() => ((document.getElementById('r') as Rating).value = '0'));
  await until(() => !document.getElementById('r')!.shadowRoot!.querySelector('input.control:checked'));
  await focusStar(1);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  const state = await info();
  expect(state.value).toBe('0');
  expect(state.checked).toEqual([false, false, false, false, false]);
  expect(await events()).toEqual([]);
});

test('Home goes to 0 and End goes to max', async () => {
  await mount(RATING('value="3"'));
  await record();
  await focusStar(3);
  await page.keyboard.press('End');
  expect((await info()).value).toBe('5');
  expect((await info()).focused).toBe(4);
  await page.keyboard.press('Home');
  const state = await info();
  expect(state.value).toBe('0');
  expect(state.checked).toEqual([false, false, false, false, false]);
  // Focus stays on the first star.
  expect(state.focused).toBe(0);
  expect(await events()).toEqual(['input', 'change', 'input', 'change']);
});

test('in right-to-left text Left adds one and Right takes one off', async () => {
  await mount(`<div dir="rtl">${RATING('value="3"')}</div>`);
  await focusStar(3);
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('4');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('2');
  // Up and Down do not swap.
  await page.keyboard.press('ArrowUp');
  expect((await info()).value).toBe('3');
});

test('in right-to-left text the first star is at the right', async () => {
  await mount(`<div dir="rtl">${RATING('value="3"')}</div>`);
  const lefts = await page.evaluate(() =>
    [...document.getElementById('r')!.shadowRoot!.querySelectorAll('label.star')].map((star) => star.getBoundingClientRect().left),
  );
  expect(lefts[0]!).toBeGreaterThan(lefts[4]!);
});

test('Space checks the focused star, and does nothing on the star that is already checked', async () => {
  await mount(RATING());
  await record();
  await focusStar(1);
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('1');
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('1');
  expect(await events()).toEqual(['input', 'change']);
});

// Clearing (S24-d)

test('Left or Down from 1 clears the rating and keeps focus on the first star', async () => {
  await mount(RATING('value="1"'));
  await record();
  await focusStar(1);
  await page.keyboard.press('ArrowLeft');
  let state = await info();
  expect(state.value).toBe('0');
  expect(state.checked).toEqual([false, false, false, false, false]);
  expect(state.on).toEqual([false, false, false, false, false]);
  expect(state.focused).toBe(0);
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('ArrowUp');
  expect((await info()).value).toBe('1');
  await page.keyboard.press('ArrowDown');
  state = await info();
  expect(state.value).toBe('0');
  expect(state.focused).toBe(0);
});

test('a click on a star sets it, and a click on the current star clears it; each fires input then change once', async () => {
  await mount(RATING('value="2"'));
  await record();
  await page.locator('glass-rating label.star').nth(3).click();
  expect((await info()).value).toBe('4');
  expect(await events()).toEqual(['input', 'change']);
  await page.locator('glass-rating label.star').nth(3).click();
  // The mouse is still over star 4, and the hover preview would fill up to it: move it away to see the value.
  await page.mouse.move(0, 0);
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('.star.on').length === 0);
  const state = await info();
  expect(state.value).toBe('0');
  expect(state.checked).toEqual([false, false, false, false, false]);
  expect(state.on).toEqual([false, false, false, false, false]);
  expect(await events()).toEqual(['input', 'change', 'input', 'change']);
  // Clicking once more sets the star again.
  await page.locator('glass-rating label.star').nth(3).click();
  expect((await info()).value).toBe('4');
});

test('clear="never": the current star stays on a click, and the lowest value the user reaches is 1', async () => {
  await mount(RATING('value="2" clear="never"'));
  await record();
  await page.locator('glass-rating label.star').nth(1).click();
  expect((await info()).value).toBe('2');
  expect(await events()).toEqual([]);
  await focusStar(2);
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('1');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  expect((await info()).value).toBe('1');
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  const state = await info();
  expect(state.value).toBe('1');
  expect(state.checked).toEqual([true, false, false, false, false]);
  // Three changes: 2 to 1, End to 5, Home back to 1.
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
});

// Read-only (P16)

test('readonly: keys and clicks change nothing and fire nothing, the star stays focusable, and the value is still submitted', async () => {
  await mount(`<form>${RATING('name="score" value="3" readonly')}</form>`);
  await record();
  await page.locator('glass-rating label.star').nth(4).click();
  await focusStar(3);
  expect((await info()).focused).toBe(2);
  for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End']) await page.keyboard.press(key);
  const state = await info();
  expect(state.value).toBe('3');
  expect(state.checked).toEqual([false, false, true, false, false]);
  expect(state.form).toEqual([['score', '3']]);
  expect(await events()).toEqual([]);
  const aria = await page.evaluate(() => document.getElementById('r')!.shadowRoot!.querySelector('.base')!.getAttribute('aria-readonly'));
  expect(aria).toBe('true');
  // A click on the current star does not clear it either.
  await page.locator('glass-rating label.star').nth(2).click();
  expect((await info()).value).toBe('3');
});

test('readonly stays in the tab order, and the host carries the readonly attribute', async () => {
  await mount(`<button id="before">before</button>${RATING('value="2" readonly')}`);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect((await info()).focused).toBe(1);
  expect(await page.evaluate(() => document.getElementById('r')!.hasAttribute('readonly'))).toBe(true);
  expect(await page.evaluate(() => (document.getElementById('r') as Rating).readOnly)).toBe(true);
});

// Hover preview

test('a mouse over a star previews the fill up to it, and leaving restores the value', async () => {
  await mount(RATING('value="2"'));
  expect((await info()).on).toEqual([true, true, false, false, false]);
  await page.locator('glass-rating label.star').nth(3).hover();
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('.star.on').length === 4);
  const hovered = await info();
  expect(hovered.on).toEqual([true, true, true, true, false]);
  // The value itself did not change.
  expect(hovered.value).toBe('2');
  await page.mouse.move(0, 0);
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('.star.on').length === 2);
  expect((await info()).on).toEqual([true, true, false, false, false]);
});

test('readonly and disabled have no hover preview', async () => {
  await mount(`${RATING('value="2" readonly')}`);
  await page.locator('glass-rating label.star').nth(3).hover();
  await page.mouse.move(1, 1);
  await page.locator('glass-rating label.star').nth(3).hover();
  expect((await info()).on).toEqual([true, true, false, false, false]);
  await page.evaluate(() => {
    const host = document.getElementById('r') as Rating;
    host.readOnly = false;
    host.disabled = true;
  });
  await page.evaluate(() => (document.getElementById('r') as Rating).updateComplete);
  await page.mouse.move(0, 0);
  await page.locator('glass-rating label.star').nth(3).hover({ force: true });
  expect((await info()).on).toEqual([true, true, false, false, false]);
});

// Star names (S24-c)

test('each star is named by its number in the page language', async () => {
  await mount(RATING('value="2"'));
  expect((await info()).names).toEqual(['1', '2', '3', '4', '5']);
  await mount(`<div lang="ar-EG">${RATING('value="2"')}</div>`);
  const arabic = await info();
  const expected = await page.evaluate(() => [1, 2, 3, 4, 5].map((n) => new Intl.NumberFormat('ar-EG').format(n)));
  expect(arabic.names).toEqual(expected);
  // Real Arabic-Indic digits, not the Latin ones.
  expect(arabic.names[2]).not.toBe('3');
});

// The form (Q19)

test('submit holds the number as text, and nothing at 0; reset goes back to the default; restore sets the value', async () => {
  await mount(`<form id="f">${RATING('name="score" value="2"')}</form>`);
  expect((await info()).form).toEqual([['score', '2']]);
  await page.locator('glass-rating label.star').nth(3).click();
  expect((await info()).form).toEqual([['score', '4']]);
  // The mouse is still over star 4: move it away so the hover preview does not show.
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
  await until(() => (document.getElementById('r') as Rating).value === '2');
  const reset = await info();
  expect(reset.form).toEqual([['score', '2']]);
  expect(reset.checked).toEqual([false, true, false, false, false]);
  expect(reset.on).toEqual([true, true, false, false, false]);
  await page.evaluate(() => (document.getElementById('r') as Rating).formStateRestoreCallback('5', 'restore'));
  const restored = await info();
  expect(restored.value).toBe('5');
  expect(restored.form).toEqual([['score', '5']]);
  expect(restored.checked).toEqual([false, false, false, false, true]);
  await page.evaluate(() => (document.getElementById('r') as Rating).formStateRestoreCallback(null, 'restore'));
  const none = await info();
  expect(none.value).toBe('0');
  expect(none.form).toEqual([]);
  expect(none.checked).toEqual([false, false, false, false, false]);
});

test('reset with no default clears a user rating', async () => {
  await mount(`<form id="f">${RATING('name="score"')}</form>`);
  await page.locator('glass-rating label.star').nth(2).click();
  expect((await info()).value).toBe('3');
  await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
  await until(() => (document.getElementById('r') as Rating).value === '0');
  const state = await info();
  expect(state.checked).toEqual([false, false, false, false, false]);
  expect(state.form).toEqual([]);
});

test('required at 0 is invalid (valueMissing); a rating makes it valid; the value attribute makes it valid at once', async () => {
  await mount(`<form id="f">${RATING('name="score" required')}</form>`);
  const check = () =>
    page.evaluate(() => {
      const host = document.getElementById('r') as Rating;
      return { valid: host.checkValidity(), missing: host.validity.valueMissing, form: (document.getElementById('f') as HTMLFormElement).checkValidity() };
    });
  expect(await check()).toEqual({ valid: false, missing: true, form: false });
  await page.locator('glass-rating label.star').nth(1).click();
  expect(await check()).toEqual({ valid: true, missing: false, form: true });
  // Clearing again makes it invalid again.
  await page.locator('glass-rating label.star').nth(1).click();
  expect((await check()).missing).toBe(true);
  expect(await page.evaluate(() => document.getElementById('r')!.shadowRoot!.querySelector('.base')!.getAttribute('aria-required'))).toBe('true');
  await mount(`<form id="f">${RATING('name="score" required value="3"')}</form>`);
  expect((await check()).valid).toBe(true);
});

test('setCustomValidity makes the rating invalid and an empty message clears it', async () => {
  await mount(`<form id="f">${RATING('name="score" value="3"')}</form>`);
  const set = (message: string) =>
    page.evaluate((m) => {
      const host = document.getElementById('r') as Rating;
      host.setCustomValidity(m);
      return { valid: host.checkValidity(), custom: host.validity.customError };
    }, message);
  expect(await set('Too low')).toEqual({ valid: false, custom: true });
  // The message follows the group when another star becomes the checked one.
  await page.locator('glass-rating label.star').nth(4).click();
  expect((await page.evaluate(() => (document.getElementById('r') as Rating).validity.customError))).toBe(true);
  expect(await set('')).toEqual({ valid: true, custom: false });
});

test('a disabled rating leaves the form data and disables every star; so does a disabled fieldset', async () => {
  await mount(`<form id="f"><fieldset id="fs">${RATING('name="score" value="3" disabled')}</fieldset></form>`);
  let state = await info();
  expect(state.form).toEqual([]);
  expect(state.disabled).toEqual([true, true, true, true, true]);
  await page.evaluate(() => (document.getElementById('r') as Rating).toggleAttribute('disabled', false));
  await until(() => (document.getElementById('r') as Rating).shadowRoot!.querySelector('input.control:disabled') === null);
  expect((await info()).form).toEqual([['score', '3']]);
  await page.evaluate(() => ((document.getElementById('fs') as HTMLFieldSetElement).disabled = true));
  await until(() => (document.getElementById('r') as Rating).shadowRoot!.querySelectorAll('input.control:disabled').length === 5);
  state = await info();
  expect(state.form).toEqual([]);
});

test('a disabled rating takes no key and no click', async () => {
  await mount(RATING('value="2" disabled'));
  await record();
  await page.locator('glass-rating label.star').nth(3).click({ force: true });
  expect((await info()).value).toBe('2');
  expect(await events()).toEqual([]);
});

// Attributes and values

test('the value is rounded and clamped to 0 to max', async () => {
  await mount(RATING('value="9"'));
  expect((await info()).value).toBe('5');
  const values = await page.evaluate(() => {
    const host = document.getElementById('r') as Rating;
    const read = (raw: string) => {
      host.value = raw;
      return host.value;
    };
    return [read('-2'), read('2.6'), read('abc'), read('7'), read('0'), read('4')];
  });
  expect(values).toEqual(['0', '3', '0', '5', '0', '4']);
  await page.evaluate(() => (document.getElementById('r') as Rating).updateComplete);
  const state = await info();
  expect(state.checked).toEqual([false, false, false, true, false]);
});

test('a change of max adds or removes stars and clamps the value', async () => {
  await mount(`<form>${RATING('name="score" value="5"')}</form>`);
  await page.evaluate(() => ((document.getElementById('r') as Rating).max = 3));
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('input.control').length === 3);
  let state = await info();
  expect(state.values).toEqual(['1', '2', '3']);
  expect(state.value).toBe('3');
  expect(state.checked).toEqual([false, false, true]);
  expect(state.form).toEqual([['score', '3']]);
  await page.evaluate(() => ((document.getElementById('r') as Rating).max = 7));
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('input.control').length === 7);
  state = await info();
  expect(state.names).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  await page.evaluate(() => document.getElementById('r')!.setAttribute('max', '10'));
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('input.control').length === 10);
  // End goes to the new maximum.
  await focusStar(1);
  await page.keyboard.press('End');
  expect((await info()).value).toBe('10');
});

test('max is a whole number from 1; a missing or unreadable max is 5', async () => {
  const count = async (attribute: string) => {
    await mount(RATING(attribute));
    return (await info()).count;
  };
  expect(await count('max="0"')).toBe(1);
  expect(await count('max="-3"')).toBe(1);
  expect(await count('max="2.7"')).toBe(2);
  expect(await count('max="abc"')).toBe(5);
  expect(await count('max="7"')).toBe(7);
  expect(await count('')).toBe(5);
});

test('removing the attributes does not throw and goes back to the defaults', async () => {
  await mount(RATING('max="7" value="4" name="s" clear="never" readonly required'));
  const result = await page.evaluate(async () => {
    const host = document.getElementById('r') as Rating;
    const errors: string[] = [];
    window.addEventListener('error', (event) => errors.push(event.message));
    for (const name of ['max', 'value', 'name', 'clear', 'readonly', 'required', 'disabled', 'aria-label']) host.removeAttribute(name);
    await host.updateComplete;
    return { errors, count: host.shadowRoot!.querySelectorAll('input.control').length, value: host.value, readOnly: host.readOnly };
  });
  expect(result).toEqual({ errors: [], count: 5, value: '0', readOnly: false });
});

test('a value set before the tag is defined, and before the first render, is kept', async () => {
  await mount(RATING(), false);
  await page.evaluate(() => ((document.getElementById('r') as Rating).value = '4'));
  await page.evaluate(async () => {
    window.glassRating.defineAll();
    await (document.getElementById('r') as Rating).updateComplete;
  });
  const state = await info();
  expect(state.value).toBe('4');
  expect(state.checked).toEqual([false, false, false, true, false]);
  // Set in the same task as the insert.
  const same = await page.evaluate(async () => {
    const host = document.createElement('glass-rating') as Rating;
    document.body.append(host);
    host.value = '2';
    await host.updateComplete;
    return [...host.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control')].map((radio) => radio.checked);
  });
  expect(same).toEqual([false, true, false, false, false]);
});

// Look

test('the fill fades with the fade token, and not at all with motion none', async () => {
  const duration = () =>
    page.evaluate(() => getComputedStyle(document.getElementById('r')!.shadowRoot!.querySelector('.filled')!).transitionDuration);
  await mount(RATING('value="2"'));
  expect(await duration()).not.toBe('0s');
  await mount(RATING('value="2" motion="none"'));
  expect(await duration()).toBe('0s');
});

test('the filled star is the accent colour and the empty star the secondary label colour', async () => {
  await mount(RATING('value="2"'));
  const colors = await page.evaluate(() => {
    const root = document.getElementById('r')!.shadowRoot!;
    const color = (selector: string) => getComputedStyle(root.querySelector(selector)!).color;
    const opacity = (selector: string) => getComputedStyle(root.querySelector(selector)!).opacity;
    return {
      filled: color('.star.on .filled'),
      empty: color('.star:not(.on) .outline'),
      filledShown: opacity('.star.on .filled'),
      filledHidden: opacity('.star:not(.on) .filled'),
      outlineHidden: opacity('.star.on .outline'),
      outlineShown: opacity('.star:not(.on) .outline'),
    };
  });
  expect(colors.filled).not.toBe(colors.empty);
  expect([colors.filledShown, colors.filledHidden, colors.outlineHidden, colors.outlineShown]).toEqual(['1', '0', '0', '1']);
});

test('forced colours: filled, empty and disabled stars all differ, and the focused star has an outline', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(`${RATING('value="2"')}<glass-rating id="d" aria-label="Off" value="2" disabled></glass-rating>`);
  await page.locator('glass-rating#r input.control').nth(1).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const colors = await page.evaluate(() => {
    const color = (host: string, selector: string) => getComputedStyle(document.getElementById(host)!.shadowRoot!.querySelector(selector)!).color;
    const root = document.getElementById('r')!.shadowRoot!;
    const focused = getComputedStyle(root.activeElement!);
    return {
      filled: color('r', '.star.on .filled'),
      empty: color('r', '.star:not(.on) .outline'),
      disabledFilled: color('d', '.star.on .filled'),
      disabledEmpty: color('d', '.star:not(.on) .outline'),
      focusOutline: focused.outlineStyle,
      focusWidth: focused.outlineWidth,
    };
  });
  expect(new Set([colors.filled, colors.empty, colors.disabledFilled]).size).toBe(3);
  expect(colors.disabledFilled).toBe(colors.disabledEmpty);
  expect(colors.focusOutline).toBe('solid');
  expect(colors.focusWidth).not.toBe('0px');
});

test('forced colours with the Apple focus ring: the focused star has a system-colour outline and no box-shadow', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(RATING('value="2"'));
  await page.evaluate(() => window.glassRating.configure({ focusRing: 'apple' }));
  await until(() => document.getElementById('r')!.matches(':state(focus-ring-apple)'));
  await page.locator('glass-rating input.control').nth(1).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const result = await page.evaluate(() => {
    const root = document.getElementById('r')!.shadowRoot!;
    const radio = getComputedStyle(root.activeElement!);
    const star = getComputedStyle(root.activeElement!.closest('.star')!);
    return { style: radio.outlineStyle, width: radio.outlineWidth, shadow: star.boxShadow };
  });
  expect(result.style).toBe('solid');
  expect(result.width).not.toBe('0px');
  expect(result.shadow).toBe('none');
});

test('Shift with an arrow, Home or End is handled like the plain key and never wraps natively', async () => {
  await mount(RATING('value="5"'));
  await record();
  await focusStar(5);
  await page.keyboard.press('Shift+ArrowRight');
  expect((await info()).value).toBe('5');
  expect(await events()).toEqual([]);
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await info()).value).toBe('4');
  await page.keyboard.press('Shift+End');
  expect((await info()).value).toBe('5');
  await page.keyboard.press('Shift+Home');
  expect((await info()).value).toBe('0');
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change']);
});

test('focus() on the host lands on the checked star, else the first, and Space then keeps the value', async () => {
  await mount(`${RATING('value="3"')}<glass-rating id="r2" aria-label="Other"></glass-rating>`);
  await page.evaluate(() => document.getElementById('r')!.focus());
  expect((await info()).focused).toBe(2);
  await record();
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('3');
  expect(await events()).toEqual([]);
  const second = await page.evaluate(() => {
    document.getElementById('r2')!.focus();
    const root = document.getElementById('r2')!.shadowRoot!;
    return [...root.querySelectorAll('input.control')].indexOf(root.activeElement as HTMLInputElement);
  });
  expect(second).toBe(0);
});

test('clear="never" at 0: Left and Down do nothing, Home goes to 1 and End to max', async () => {
  await mount(RATING('clear="never"'));
  await record();
  await focusStar(1);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  expect((await info()).value).toBe('0');
  expect(await events()).toEqual([]);
  await page.keyboard.press('End');
  expect((await info()).value).toBe('5');
  await page.evaluate(() => ((document.getElementById('r') as Rating).value = '0'));
  await focusStar(1);
  await page.keyboard.press('Home');
  expect((await info()).value).toBe('1');
});

test('a smaller max lowers the value for good: 5 stars at 4, max 3, max 5 stays at 3', async () => {
  await mount(`<form>${RATING('name="score" value="4"')}</form>`);
  await page.evaluate(() => ((document.getElementById('r') as Rating).max = 3));
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('input.control').length === 3);
  await page.evaluate(() => ((document.getElementById('r') as Rating).max = 5));
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('input.control').length === 5);
  const state = await info();
  expect(state.value).toBe('3');
  expect(state.checked).toEqual([false, false, true, false, false]);
  expect(state.form).toEqual([['score', '3']]);
});

test('Increase Contrast: the empty star takes the full label colour', async () => {
  await mount(RATING('value="2"'));
  const empty = () => page.evaluate(() => getComputedStyle(document.getElementById('r')!.shadowRoot!.querySelector('.star:not(.on) .outline')!).color);
  const normal = await empty();
  await page.evaluate(() => window.glassRating.configure({ contrast: 'more' }));
  await until(() => document.getElementById('r')!.matches(':state(more-contrast)'));
  expect(await empty()).not.toBe(normal);
});

// Touch

test('on a coarse pointer each star is a hit target of at least 44 by 44, centred on the star, with no overlap', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 500, height: 400 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(RATING('value="2" platform="macos"'));
  const result = await page.evaluate(() => {
    const root = document.getElementById('r')!.shadowRoot!;
    const stars = [...root.querySelectorAll('label.star')];
    const boxes = stars.map((star) => {
      const radio = star.querySelector('input.control')!.getBoundingClientRect();
      const icon = star.querySelector('.outline')!.getBoundingClientRect();
      return {
        left: radio.left,
        right: radio.right,
        width: radio.width,
        height: radio.height,
        dx: radio.left + radio.width / 2 - (icon.left + icon.width / 2),
        dy: radio.top + radio.height / 2 - (icon.top + icon.height / 2),
        icon: icon.width,
      };
    });
    return { coarse: matchMedia('(pointer: coarse)').matches, boxes };
  });
  expect(result.coarse).toBe(true);
  for (const [index, box] of result.boxes.entries()) {
    // WebKit lays the box out in 1/64 px units: 43.99999 is 44.
    expect(box.width).toBeGreaterThanOrEqual(43.99);
    expect(box.height).toBeGreaterThanOrEqual(43.99);
    expect(Math.abs(box.dx)).toBeLessThan(1);
    expect(Math.abs(box.dy)).toBeLessThan(1);
    if (index > 0) expect(result.boxes[index - 1]!.right).toBeLessThanOrEqual(box.left + 0.5);
  }
  // The star itself is still the small macOS size (16).
  expect(result.boxes[0]!.icon).toBeLessThan(20);
});

// Review fixes

test('Shift with an arrow key behaves like the arrow: no native wrap from the last star to the first', async () => {
  await mount(RATING('value="5"'));
  await record();
  await focusStar(5);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  expect((await info()).value).toBe('5');
  expect(await events()).toEqual([]);
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await info()).value).toBe('4');
  expect(await events()).toEqual(['input', 'change']);
});

test('focus() lands on the checked star, and on the first star while none is checked', async () => {
  await mount(`${RATING('value="3"')}<glass-rating id="r2" aria-label="Other"></glass-rating>`);
  await page.evaluate(() => document.getElementById('r')!.focus());
  expect((await info()).focused).toBe(2);
  await page.evaluate(() => document.getElementById('r2')!.focus());
  const second = await page.evaluate(() => {
    const root = document.getElementById('r2')!.shadowRoot!;
    return [...root.querySelectorAll('input.control')].indexOf(root.activeElement as HTMLInputElement);
  });
  expect(second).toBe(0);
  // Space then keeps the value: it does not check star 1.
  await page.evaluate(() => document.getElementById('r')!.focus());
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('3');
});

test('forced colours with the Apple focus ring: the focused star has a system-colour outline, and outside forced colours the ring is drawn once', async () => {
  await mount(RATING('value="2"'));
  await page.evaluate(() => window.glassRating.configure({ focusRing: 'apple' }));
  await until(() => document.getElementById('r')!.matches(':state(focus-ring-apple)'));
  await focusStar(2);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = () =>
    page.evaluate(() => {
      const root = document.getElementById('r')!.shadowRoot!;
      const control = getComputedStyle(root.activeElement!);
      const star = getComputedStyle(root.activeElement!.parentElement!);
      return { controlOutline: control.outlineStyle, controlWidth: control.outlineWidth, controlShadow: control.boxShadow, starShadow: star.boxShadow };
    });
  const normal = await ring();
  // One ring, on the star: the radio has neither an outline nor a shadow.
  expect(normal.controlOutline).toBe('none');
  expect(normal.controlShadow).toBe('none');
  // Firefox cannot resolve `color-mix()` over the `light-dark()` accent, so the Apple ring shadow (shared by every
  // component, see focus-ring.ts) computes to none there. Skipped for that engine only.
  if (engineName !== 'firefox') expect(normal.starShadow).not.toBe('none');
  await page.emulateMedia({ forcedColors: 'active' });
  const forced = await ring();
  expect(forced.controlOutline).toBe('solid');
  expect(forced.controlWidth).not.toBe('0px');
});

test('moving the mouse across the gap between two stars keeps the hover preview', async () => {
  await mount(RATING('value="1"'));
  await page.locator('glass-rating label.star').nth(2).hover();
  await until(() => document.getElementById('r')!.shadowRoot!.querySelectorAll('.star.on').length === 3);
  const gap = await page.evaluate(() => {
    const stars = document.getElementById('r')!.shadowRoot!.querySelectorAll('.star');
    const a = stars[2]!.getBoundingClientRect();
    const b = stars[3]!.getBoundingClientRect();
    return { x: (a.right + b.left) / 2, y: a.top + a.height / 2, width: b.left - a.right };
  });
  expect(gap.width).toBeGreaterThan(0);
  await page.mouse.move(gap.x, gap.y);
  await page.evaluate(() => (document.getElementById('r') as Rating).updateComplete);
  expect((await info()).on).toEqual([true, true, true, false, false]);
});

test('clicking the current star clears the hover preview at once, with the pointer still over it', async () => {
  await mount(RATING('value="4"'));
  await page.locator('glass-rating label.star').nth(3).click();
  await until(() => (document.getElementById('r') as Rating).value === '0');
  await page.evaluate(() => (document.getElementById('r') as Rating).updateComplete);
  expect((await info()).on).toEqual([false, false, false, false, false]);
});

test('validity follows a value set from code, a reset and a restore in the same task', async () => {
  await mount(`<form id="f">${RATING('name="score" required value="3"')}</form>`);
  // No `checkValidity()` first: that would render and hide the stale validity.
  const result = await page.evaluate(() => {
    const host = document.getElementById('r') as Rating;
    const form = document.getElementById('f') as HTMLFormElement;
    let submitted = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitted++;
    });
    host.value = '0';
    form.requestSubmit();
    const afterValue = submitted;
    host.value = '2';
    host.formStateRestoreCallback(null, 'restore');
    form.requestSubmit();
    return { afterValue, afterRestore: submitted };
  });
  expect(result).toEqual({ afterValue: 0, afterRestore: 0 });
});
