// glass-digit-entry (S26): form, typing and moving between digits, paste, one-time-code autofill, events, looks, a11y.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { forceCoarsePointer } from './coarse-pointer';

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
      lib: { entry: fileURLToPath(new URL('./digit-entry-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Entry = HTMLElement & {
  value: string;
  length: number;
  required: boolean;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  validity: ValidityState;
};

async function mount(markup: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassDigitEntry.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-digit-entry')].map((e) => (e as Entry).updateComplete));
  }, markup);
}

const PLAIN = '<form><glass-digit-entry length="6" name="code" aria-label="Code"></glass-digit-entry></form><button id="other">x</button>';
const input = () => page.locator('glass-digit-entry input');

/** What the control shows and holds: its value, the form data, the digit per cell and the indices of the active cells. */
const read = () =>
  page.evaluate(async () => {
    const entry = document.querySelector('glass-digit-entry') as Entry;
    // The active cell follows a selection event, which comes a task later.
    await new Promise((resolve) => setTimeout(resolve, 30));
    await entry.updateComplete;
    const cells = [...entry.shadowRoot!.querySelectorAll('.cell')];
    return {
      value: entry.value,
      data: entry.closest('form') ? new FormData(entry.closest('form')!).get('code') : null,
      cells: cells.map((cell) => (cell.hasAttribute('data-filled') ? cell.textContent!.trim() : '_')).join(''),
      active: cells.flatMap((cell, index) => (cell.hasAttribute('data-active') ? [index] : [])),
    };
  });

/** Logs `input` and `change` of the host as `name:value`. */
const logEvents = () =>
  page.evaluate(() => {
    const log: string[] = [];
    const entry = document.querySelector('glass-digit-entry') as Entry;
    for (const name of ['input', 'change']) document.body.addEventListener(name, (e) => log.push(`${name}:${e.target === entry}:${entry.value}`));
    (window as unknown as { log: string[] }).log = log;
  });
const events = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

const paste = (text: string) =>
  page.evaluate((t) => {
    const control = document.querySelector('glass-digit-entry')!.shadowRoot!.querySelector('input')!;
    const data = new DataTransfer();
    data.setData('text/plain', t);
    const event = new ClipboardEvent('paste', { bubbles: true, composed: true, cancelable: true, clipboardData: data });
    // Firefox ignores the option of the constructor.
    if (!event.clipboardData?.getData('text')) Object.defineProperty(event, 'clipboardData', { value: data });
    control.dispatchEvent(event);
  }, text);

// Form

test('form: it submits its digits, reset goes back to the default, a disabled fieldset leaves it out', async () => {
  await mount('<form><fieldset><glass-digit-entry length="6" name="code" value="12" aria-label="Code"></glass-digit-entry></fieldset></form>');
  expect(await read()).toMatchObject({ value: '12', data: '12', cells: '12____' });
  await input().focus();
  await page.keyboard.type('3456');
  expect((await read()).data).toBe('123456');
  const submitted = await page.evaluate(() => {
    const form = document.querySelector('form')!;
    let data: unknown;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      data = new FormData(form).get('code');
    });
    form.requestSubmit();
    return data;
  });
  expect(submitted).toBe('123456');
  await page.evaluate(() => document.querySelector('form')!.reset());
  expect(await read()).toMatchObject({ value: '12', data: '12', cells: '12____', active: [2] });
  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = true));
  expect((await read()).data).toBeNull();
  expect(await input().isDisabled()).toBe(true);
});

test('form: the browser restores the digits, but not those of a PIN; autofill sets both', async () => {
  for (const [secure, restored] of [[false, '1234'], [true, '']] as const) {
    await mount(`<form><glass-digit-entry length="6" name="code" ${secure ? 'secure' : ''} aria-label="Code"></glass-digit-entry></form>`);
    const result = await page.evaluate(async () => {
      const entry = document.querySelector('glass-digit-entry') as Entry & { formState(): unknown; formStateRestoreCallback(s: string, m: string): void };
      entry.value = '1234';
      const saved = entry.formState();
      entry.value = '';
      entry.formStateRestoreCallback('1234', 'restore');
      const back = entry.value;
      entry.formStateRestoreCallback('567890', 'autocomplete');
      return { saved, back, filled: entry.value };
    });
    expect(result).toEqual({ saved: secure ? null : '1234', back: restored, filled: '567890' });
  }
});

test('validity: required and empty, and a code that is not complete, are invalid; a complete one is valid', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" required aria-label="Code"></glass-digit-entry></form>');
  const result = await page.evaluate(async () => {
    const entry = document.querySelector('glass-digit-entry') as Entry;
    let invalid = 0;
    entry.addEventListener('invalid', () => invalid++);
    const before = entry.matches(':state(invalid)');
    const empty = [entry.checkValidity(), entry.validity.valueMissing];
    const shown = [entry.matches(':state(invalid)'), entry.shadowRoot!.querySelector('input')!.getAttribute('aria-invalid')];
    entry.value = '123';
    const partial = [entry.checkValidity(), entry.validity.patternMismatch];
    entry.value = '123456';
    const full = entry.checkValidity();
    await entry.updateComplete;
    const clean = entry.matches(':state(invalid)');
    entry.setCustomValidity('Wrong code');
    return { before, empty, shown, partial, full, clean, custom: [entry.checkValidity(), entry.matches(':state(invalid)')], invalid };
  });
  expect(result).toEqual({
    before: false,
    empty: [false, true],
    shown: [true, 'true'],
    partial: [false, true],
    full: true,
    clean: false,
    custom: [false, true],
    invalid: 3,
  });
});

test('validity: leaving a code that is not complete shows it as invalid, an empty optional one does not', async () => {
  await mount(PLAIN);
  await input().focus();
  await page.locator('#other').focus();
  const invalid = () => page.evaluate(() => document.querySelector('glass-digit-entry')!.matches(':state(invalid)'));
  expect(await invalid()).toBe(false);
  await input().focus();
  await page.keyboard.type('12');
  await page.locator('#other').focus();
  expect(await invalid()).toBe(true);
});

// Typing and moving

test('typing fills the cells one by one and moves the active cell; letters do nothing', async () => {
  await mount(PLAIN);
  await logEvents();
  await input().focus();
  expect(await read()).toMatchObject({ cells: '______', active: [0] });
  await page.keyboard.type('1');
  expect(await read()).toMatchObject({ cells: '1_____', active: [1] });
  await page.keyboard.type('a-2 ');
  expect(await read()).toMatchObject({ value: '12', cells: '12____', active: [2] });
  expect(await events()).toEqual(['input:true:1', 'input:true:12']);
});

test('change fires once when the last cell is filled, and not again when the focus leaves', async () => {
  await mount(PLAIN);
  await logEvents();
  await input().focus();
  await page.keyboard.type('123456');
  expect(await read()).toMatchObject({ value: '123456', active: [5] });
  const log = await events();
  expect(log.filter((entry) => entry.startsWith('input'))).toHaveLength(6);
  expect(log.at(-1)).toBe('change:true:123456');
  await page.locator('#other').focus();
  expect((await events()).filter((entry) => entry.startsWith('change'))).toEqual(['change:true:123456']);
});

test('change: digits corrected in a complete code are reported once, on blur or Enter; a whole new code at once', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123456" aria-label="Code"></glass-digit-entry></form><button id="other">x</button>');
  await logEvents();
  const changes = async () => {
    await read();
    return (await events()).filter((entry) => entry.startsWith('change'));
  };
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.type('98');
  expect((await read()).value).toBe('983456');
  expect(await changes()).toEqual([]);
  await page.keyboard.press('Enter');
  expect(await changes()).toEqual(['change:true:983456']);
  // A seventh digit replaces the last one. That is a correction too.
  await page.keyboard.press('End');
  await page.keyboard.type('7');
  expect(await changes()).toHaveLength(1);
  await page.locator('#other').focus();
  expect(await changes()).toEqual(['change:true:983456', 'change:true:983457']);
  await input().focus();
  await paste('111222');
  expect((await changes()).slice(2)).toEqual(['change:true:111222']);
  // Not complete and complete again.
  await page.keyboard.press('Backspace');
  await page.keyboard.type('9');
  expect((await changes()).slice(3)).toEqual(['change:true:111229']);
});

test('change fires when the focus leaves a code that is not complete, and never without a change by the user', async () => {
  await mount(PLAIN);
  await logEvents();
  await input().focus();
  await page.locator('#other').focus();
  expect(await events()).toEqual([]);
  await input().focus();
  await page.keyboard.type('12');
  await page.locator('#other').focus();
  expect(await events()).toEqual(['input:true:1', 'input:true:12', 'change:true:12']);
  await page.evaluate(() => ((document.querySelector('glass-digit-entry') as Entry).value = '99'));
  expect(await events()).toHaveLength(3);
});

test('the arrow keys, Home and End move between the filled cells and the first empty one, the same in right-to-left text', async () => {
  for (const dir of ['ltr', 'rtl']) {
    await mount(`<form dir="${dir}"><glass-digit-entry length="6" name="code" value="123" aria-label="Code"></glass-digit-entry></form>`);
    await input().focus();
    expect((await read()).active).toEqual([3]);
    const steps: [string, number][] = [['ArrowRight', 3], ['ArrowLeft', 2], ['ArrowLeft', 1], ['Home', 0], ['ArrowLeft', 0], ['ArrowRight', 1], ['End', 3]];
    for (const [key, active] of steps) {
      await page.keyboard.press(key);
      expect([key, ...(await read()).active]).toEqual([key, active]);
    }
  }
});

test('typing in a filled cell replaces its digit and moves on', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123456" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('9');
  expect(await read()).toMatchObject({ value: '193456', active: [2] });
  // The same digit moves on too.
  await page.keyboard.type('3');
  expect(await read()).toMatchObject({ value: '193456', active: [3] });
});

test('Backspace deletes and goes back, Delete deletes and stays', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123456" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  expect((await read()).active).toEqual([5]);
  await page.keyboard.press('Backspace');
  expect(await read()).toMatchObject({ value: '12345', active: [5] });
  await page.keyboard.press('Backspace');
  expect(await read()).toMatchObject({ value: '1234', active: [4] });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect((await read()).active).toEqual([2]);
  await page.keyboard.press('Backspace');
  expect(await read()).toMatchObject({ value: '124', active: [1] });
  await page.keyboard.press('Delete');
  expect(await read()).toMatchObject({ value: '14', active: [1] });
});

test('Select All marks every digit; typing starts over', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="1234" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await read();
  await page.keyboard.press('ControlOrMeta+a');
  expect((await read()).active).toEqual([0, 1, 2, 3]);
  await page.keyboard.type('7');
  expect(await read()).toMatchObject({ value: '7', active: [1] });
});

test('Shift with a move key selects digits from where it started, and back', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123456" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const steps: [string, number[]][] = [
    ['Shift+ArrowRight', [2, 3]],
    ['Shift+ArrowRight', [2, 3, 4]],
    ['Shift+ArrowLeft', [2, 3]],
    ['Shift+ArrowLeft', [2]],
    ['Shift+ArrowLeft', [1, 2]],
    ['Shift+Home', [0, 1, 2]],
    ['Shift+End', [2, 3, 4, 5]],
  ];
  for (const [key, active] of steps) {
    await page.keyboard.press(key);
    expect([key, (await read()).active]).toEqual([key, active]);
  }
  await page.keyboard.type('0');
  expect(await read()).toMatchObject({ value: '120', active: [3] });
  // From the empty cell back over the last digit.
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await read()).active).toEqual([1, 2]);
  await page.keyboard.press('ArrowLeft');
  expect((await read()).active).toEqual([1]);
});

test('Shift+Right and Shift+End in the empty cell select nothing, so typing adds a digit', async () => {
  for (const key of ['Shift+ArrowRight', 'Shift+End', 'Shift+ArrowDown']) {
    await mount('<form><glass-digit-entry length="6" name="code" value="123" aria-label="Code"></glass-digit-entry></form>');
    await input().focus();
    expect((await read()).active).toEqual([3]);
    await page.keyboard.press(key);
    expect([key, (await read()).active]).toEqual([key, [3]]);
    // Over the last digit and back again.
    await page.keyboard.press('Shift+ArrowLeft');
    expect((await read()).active).toEqual([2]);
    await page.keyboard.press(key);
    expect([key, (await read()).active]).toEqual([key, [3]]);
    await page.keyboard.type('4');
    expect([key, (await read()).value]).toEqual([key, '1234']);
  }
});

test('touch: the hit area is at least 44 high in every size, and a tap makes its cell the active one', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  for (const platform of ['ios', 'macos']) {
    for (const size of ['small', 'medium', 'large']) {
      await mount(`<div style="padding: 60px"><glass-digit-entry platform="${platform}" control-size="${size}" value="123" aria-label="Code"></glass-digit-entry></div>`);
      await forceCoarsePointer(page, 'glass-digit-entry');
      const base = (await page.locator('glass-digit-entry .base').boundingBox())!;
      const hit = (await input().boundingBox())!;
      expect(hit.height).toBeGreaterThanOrEqual(44);
      // Centred, and the look did not grow with it.
      expect(hit.y + hit.height / 2).toBeCloseTo(base.y + base.height / 2, 0);
      const cell = (await page.locator('glass-digit-entry .cell').nth(1).boundingBox())!;
      // At the top edge of the hit area.
      await page.touchscreen.tap(cell.x + cell.width / 2, hit.y + 1);
      expect((await read()).active).toEqual([1]);
    }
  }
});

test('a press on a cell makes it the active one, never past the first empty cell', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123" aria-label="Code"></glass-digit-entry></form>');
  const press = async (index: number) => {
    const box = (await page.locator('glass-digit-entry .cell').nth(index).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await press(1);
  expect((await read()).active).toEqual([1]);
  await page.keyboard.type('8');
  expect((await read()).value).toBe('183');
  await press(5);
  expect((await read()).active).toEqual([3]);
});

test('Tab goes in and out in one stop, and does not select the digits that are there', async () => {
  await mount('<button id="before">b</button><form><glass-digit-entry length="6" name="code" value="123" aria-label="Code"></glass-digit-entry></form><button id="after">a</button>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect((await read()).active).toEqual([3]);
  await page.keyboard.type('4');
  expect((await read()).value).toBe('1234');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  expect((await read()).active).toEqual([]);
});

test('read-only: the user can move but not change it', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123" readonly aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.type('9');
  await paste('654321');
  expect(await read()).toMatchObject({ value: '123', active: [0] });
});

// Paste and autofill

test('paste: a whole code fills every cell from anywhere, and the separators go', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="12" aria-label="Code"></glass-digit-entry></form>');
  await logEvents();
  await input().focus();
  await paste(' 987-654\n');
  expect(await read()).toMatchObject({ value: '987654', data: '987654', cells: '987654', active: [5] });
  expect(await events()).toEqual(['input:true:987654', 'change:true:987654']);
});

test('paste: a part goes in from the active cell on; text without digits does nothing', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await paste('88');
  expect(await read()).toMatchObject({ value: '188', active: [3] });
  await paste('hello');
  expect((await read()).value).toBe('188');
});

test('one-time-code autofill: the native input asks for it, and a code filled in reaches the host once', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="12" aria-label="Code"></glass-digit-entry></form>');
  const attributes = await input().evaluate((el: HTMLInputElement) => [el.getAttribute('autocomplete'), el.inputMode, el.type, el.getAttribute('maxlength')]);
  // No maxlength: it would cut "123 456" off before the space is taken out.
  expect(attributes).toEqual(['one-time-code', 'numeric', 'text', null]);
  await logEvents();
  await input().focus();
  // What a browser does when it fills the field in.
  await input().evaluate((el: HTMLInputElement) => {
    el.value = '246810';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(await read()).toMatchObject({ value: '246810', data: '246810', cells: '246810', active: [5] });
  expect(await events()).toEqual(['input:true:246810', 'change:true:246810']);
});

test('autofill: a keyboard that types the whole code at once replaces what was there', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="12" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await input().evaluate((el: HTMLInputElement) => {
    el.value = '12135791';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: '135791' }));
  });
  expect((await read()).value).toBe('135791');
});

test('digits of other scripts become 0 to 9', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" aria-label="Code"></glass-digit-entry></form>');
  await input().focus();
  await paste('١٢٣４５६');
  expect((await read()).value).toBe('123456');
});

test('an input method: nothing is reported while composing, and the committed digits count', async () => {
  await mount(PLAIN);
  await logEvents();
  await input().focus();
  // The events of a composition, in every engine: Playwright has no input method outside Chromium.
  const compose = (type: string, text: string) =>
    input().evaluate(
      (el: HTMLInputElement, [type, text]) => {
        if (type !== 'compositionend') el.value = text!;
        el.dispatchEvent(new CompositionEvent(type!, { bubbles: true, composed: true, data: text }));
        if (type === 'compositionupdate') el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertCompositionText', data: text, isComposing: true }));
      },
      [type, text],
    );
  await compose('compositionstart', '');
  await compose('compositionupdate', '１');
  await compose('compositionupdate', '１２');
  expect(await events()).toEqual([]);
  expect(await input().inputValue()).toBe('１２');
  await compose('compositionend', '１２');
  expect(await read()).toMatchObject({ value: '12', cells: '12____', active: [2] });
  expect(await events()).toEqual(['input:true:12']);
});

test.skipIf(engineName !== 'chromium')('a real input method (CDP, Chromium only: the other engines have no command for it)', async () => {
  await mount(PLAIN);
  await logEvents();
  await input().focus();
  const client = await context.newCDPSession(page);
  await client.send('Input.imeSetComposition', { text: '１２', selectionStart: 2, selectionEnd: 2 });
  expect(await events()).toEqual([]);
  await client.send('Input.insertText', { text: '１２' });
  expect(await read()).toMatchObject({ value: '12', cells: '12____', active: [2] });
  expect(await events()).toEqual(['input:true:12']);
});

// Properties

test('length sets the cells and cuts the value; without one, or a wrong one, it is 4', async () => {
  await mount('<glass-digit-entry aria-label="Code"></glass-digit-entry>');
  expect((await read()).cells).toBe('____');
  await mount('<form><glass-digit-entry length="4" name="code"value="12-34-56" aria-label="Code"></glass-digit-entry></form>');
  expect(await read()).toMatchObject({ value: '1234', cells: '1234' });
  await input().focus();
  await page.keyboard.type('9');
  expect((await read()).value).toBe('1239');
  for (const [length, cells] of [['abc', 4], ['0', 4], ['2.5', 4], ['5', 5],['999999999', 32]] as const) {
    await page.evaluate((l) => document.querySelector('glass-digit-entry')!.setAttribute('length', l), length);
    expect((await read()).cells).toHaveLength(cells);
  }
});

test('a shorter length forgets the digits it cuts: longer again, those cells are empty', async () => {
  await mount('<form><glass-digit-entry length="6" name="code" value="123456" aria-label="Code"></glass-digit-entry></form>');
  const texts = async (length: number) => {
    await page.evaluate((l) => ((document.querySelector('glass-digit-entry') as Entry).length = l), length);
    await read();
    return page.evaluate(() => [...document.querySelector('glass-digit-entry')!.shadowRoot!.querySelectorAll('.digit')].map((digit) => digit.textContent));
  };
  await texts(4);
  await input().focus();
  await page.keyboard.type('9');
  expect(await texts(6)).toEqual(['1', '2', '3', '9', '', '']);
});

test('secure: dots, never the digits, and a password input', async () => {
  await mount('<form><glass-digit-entry length="4" name="code"value="12" secure aria-label="PIN" autocomplete="off"></glass-digit-entry></form>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-digit-entry')!.shadowRoot!;
    const control = root.querySelector('input')!;
    return { type: control.type, autocomplete: control.getAttribute('autocomplete'), text: root.querySelector('.base')!.textContent!.trim(), dots: root.querySelectorAll('[data-filled] .dot').length };
  });
  expect(result).toEqual({ type: 'password', autocomplete: 'off', text: '', dots: 2 });
  // Asterisks on request, drawn in the same place, and the digits are not in them either.
  const marks = await page.evaluate(async () => {
    const entry = document.querySelector('glass-digit-entry') as Entry;
    entry.setAttribute('secure-mark', 'asterisk');
    await entry.updateComplete;
    const root = entry.shadowRoot!;
    return [root.querySelectorAll('.dot').length, root.querySelectorAll('[data-filled] .asterisk').length, root.querySelector('.base')!.textContent!.trim()];
  });
  expect(marks).toEqual([0, 2, '']);
  await input().focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('5');
  expect((await read()).value).toBe('15');
});

test('a value set before the element is defined is kept', async () => {
  const value = await page.evaluate(async () => {
    const entry = document.createElement('glass-digit-entry') as Entry;
    entry.value = '4321';
    document.body.append(entry);
    window.glassDigitEntry.defineAll();
    await entry.updateComplete;
    return entry.value;
  });
  expect(value).toBe('4321');
});

// Looks and settings

test('cells shrink to fit, and in right-to-left text they start at the right but still run left to right', async () => {
  await mount('<div style="inline-size: 200px"><glass-digit-entry length="6" aria-label="A"></glass-digit-entry></div><div dir="rtl" style="inline-size: 600px"><glass-digit-entry id="r" aria-label="B"></glass-digit-entry></div>');
  const result = await page.evaluate(() => {
    const narrow = document.querySelector('glass-digit-entry')!.getBoundingClientRect().width;
    const rtl = document.querySelector('#r')!;
    const cells = [...rtl.shadowRoot!.querySelectorAll('.cell')].map((c) => c.getBoundingClientRect().left);
    return { narrow, atRight: Math.round(rtl.parentElement!.getBoundingClientRect().right - rtl.getBoundingClientRect().right), ascending: cells.every((x, i) => i === 0 || x > cells[i - 1]!) };
  });
  expect(result.narrow).toBeLessThanOrEqual(200);
  expect(result.atRight).toBe(0);
  expect(result.ascending).toBe(true);
});

/** What the settings came to, as drawn: the cell height, the caret colour, the digit colour, and how a new digit appears. */
const look = () =>
  page.evaluate(async () => {
    const entry = document.querySelector('glass-digit-entry') as Entry;
    entry.shadowRoot!.querySelector('input')!.focus();
    await entry.updateComplete;
    const cell = entry.shadowRoot!.querySelector('.cell')!;
    const found = {
      height: String(cell.getBoundingClientRect().height),
      caret: getComputedStyle(cell, '::after').backgroundColor,
      color: getComputedStyle(cell).color,
      enter: '',
    };
    entry.value = '1';
    await entry.updateComplete;
    const properties = entry.shadowRoot!.querySelector('.digit')!.getAnimations().flatMap((a) => Object.keys((a.effect as KeyframeEffect).getKeyframes()[0]!));
    found.enter = properties.includes('--glass-motion-scale') ? 'grow' : properties.includes('opacity') ? 'fade' : 'jump';
    return found;
  });

/** Setting, attribute, what to read, then the value and its result at the component, the area and `configure()`, and the default. A mouse device is macOS. */
const SETTINGS_CASES = [
  ['platform', 'platform', 'height', ['ios', '52'], ['macos', '36'], ['ios', '52'], '36'],
  ['controlSize', 'control-size', 'height', ['large', '46'], ['small', '28'], ['large', '46'], '36'],
  ['accent', 'accent', 'caret', ['rgb(1, 2, 3)', 'rgb(1, 2, 3)'], ['rgb(4, 5, 6)', 'rgb(4, 5, 6)'], ['rgb(7, 8, 9)', 'rgb(7, 8, 9)'], 'rgb(0, 136, 255)'],
  ['colorScheme', 'color-scheme', 'color', ['dark', 'rgb(255, 255, 255)'], ['light', 'rgb(0, 0, 0)'], ['dark', 'rgb(255, 255, 255)'], 'rgb(0, 0, 0)'],
  ['motion', 'motion', 'enter', ['none', 'jump'], ['reduced', 'fade'], ['none', 'jump'], 'grow'],
  ['motionEnter', 'motion-enter', 'enter', ['none', 'jump'], ['smooth', 'grow'], ['none', 'jump'], 'grow'],
] as const;

for (const [setting, attribute, key, own, area, global, fallback] of SETTINGS_CASES) {
  test(`setting ${setting}: the component, then the area, then configure(), then the default`, async () => {
    const markup = (component = '', config = '') => `<glass-config ${config}><glass-digit-entry aria-label="Code" ${component}></glass-digit-entry></glass-config>`;
    await mount(markup());
    expect((await look())[key]).toBe(fallback);
    await page.evaluate(([name, value]) => window.glassDigitEntry.configure({ [name]: value }), [setting, global[0]] as const);
    // Live: the mounted element follows.
    await page.evaluate(() => ((document.querySelector('glass-digit-entry') as Entry).value = ''));
    expect((await look())[key]).toBe(global[1]);
    await mount(markup('', `${attribute}="${area[0]}"`));
    expect((await look())[key]).toBe(area[1]);
    await mount(markup(`${attribute}="${own[0]}"`, `${attribute}="${area[0]}"`));
    expect((await look())[key]).toBe(own[1]);
  });
}

test('motion: a typed digit grows in; Reduce Motion only fades it, motion="none" shows it at once', async () => {
  const typed = async (motion: string) => {
    await mount(`<glass-digit-entry motion="${motion}" aria-label="Code"></glass-digit-entry>`);
    return page.evaluate(async () => {
      const entry = document.querySelector('glass-digit-entry') as Entry;
      entry.value = '1';
      await entry.updateComplete;
      return entry.shadowRoot!
        .querySelector('.digit')!
        .getAnimations()
        .flatMap((a) => Object.keys((a.effect as KeyframeEffect).getKeyframes()[0]!))
        .filter((key) => key === 'opacity' || key.startsWith('--'))
        .sort();
    });
  };
  expect(await typed('full')).toEqual(['--glass-motion-scale', 'opacity']);
  expect(await typed('reduced')).toEqual(['opacity']);
  expect(await typed('none')).toEqual([]);
});

test('focus ring: on the active cell, the browser ring by default and the Apple ring by setting', async () => {
  await mount(PLAIN);
  await input().focus();
  await read();
  const ring = () => page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('glass-digit-entry')!.shadowRoot!.querySelector('[data-active]')!);
    return { outline: style.outlineStyle, shadow: style.boxShadow !== 'none' };
  });
  expect(await ring()).toEqual({ outline: 'auto', shadow: false });
  await page.evaluate(() => window.glassDigitEntry.configure({ focusRing: 'apple' }));
  await read();
  expect(await ring()).toEqual({ outline: 'none', shadow: true });
});

// Accessibility

test('it is one named text field: a label, aria-label, aria-labelledby and aria-describedby reach the input, the cells are hidden', async () => {
  await mount(
    '<label for="a">By for</label><glass-digit-entry id="a" aria-describedby="h"></glass-digit-entry><p id="h">6 digits</p>' +
      '<glass-digit-entry id="b" aria-label="By label"></glass-digit-entry><span id="s">By id</span><glass-digit-entry id="c" aria-labelledby="s"></glass-digit-entry>',
  );
  const result = await page.evaluate(() =>
    ['a', 'b', 'c'].map((id) => {
      const root = document.getElementById(id)!.shadowRoot!;
      const control = root.querySelector('input')!;
      const names = (elements: readonly Element[] | null) => elements?.map((e) => e.textContent).join(' ') ?? null;
      return [control.ariaLabel ?? names(control.ariaLabelledByElements), names(control.ariaDescribedByElements), [...root.querySelectorAll('.cell')].every((c) => c.ariaHidden === 'true')];
    }),
  );
  expect(result).toEqual([['By for', '6 digits', true], ['By label', null, true], ['By id', null, true]]);
  await page.locator('label').click();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('a');
});

test('axe finds nothing: empty, partly filled, complete, secure, disabled, invalid, in light and dark', async () => {
  for (const scheme of ['light', 'dark']) {
    await mount(
      '<main><h1>Codes</h1><label for="a">Code</label><glass-digit-entry id="a"></glass-digit-entry><glass-digit-entry aria-label="Part" value="123"></glass-digit-entry>' +
        '<glass-digit-entry aria-label="Full" value="123456"></glass-digit-entry><glass-digit-entry aria-label="PIN" length="4" secure value="12"></glass-digit-entry>' +
        '<glass-digit-entry aria-label="Off" value="123" disabled></glass-digit-entry><glass-digit-entry id="r" aria-label="Req" required value="1"></glass-digit-entry></main>',
    );
    await page.evaluate(async (colorScheme) => {
      document.documentElement.lang = 'en';
      document.title = 'digit entry test';
      document.documentElement.style.colorScheme = colorScheme;
      document.body.style.background = 'Canvas';
      document.body.style.color = 'CanvasText';
      window.glassDigitEntry.configure({ colorScheme: colorScheme as 'light' | 'dark' });
      const entry = document.querySelector('#r') as Entry;
      entry.checkValidity();
      await entry.updateComplete;
    }, scheme);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${scheme} ${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  }
});
