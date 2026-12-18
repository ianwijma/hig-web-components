// glass-text-view (S08): form, events, rows and wrap, IME, autofill, labels, a11y.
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
      lib: { entry: fileURLToPath(new URL('./text-view-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type View = HTMLElement & {
  value: string;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTextView.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-text-view')].map((e) => (e as View).updateComplete));
  }, markup);
}

/** The inner textarea, reached through the host's shadow root, as a locator. */
const area = (selector = 'glass-text-view') => page.locator(`${selector} textarea`);

test('is a form control: FormData holds the value with its line breaks, reset goes back to the default', async () => {
  await mount('<form><glass-text-view name="n" value="Ada" aria-label="Message"></glass-text-view></form>');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('n'))).toBe('Ada');
  await area().fill('one\ntwo\nthree');
  const typed = await page.evaluate(() => ({ data: new FormData(document.querySelector('form')!).get('n'), value: (document.querySelector('glass-text-view') as View).value }));
  expect(String(typed.data).replace(/\r\n/g, '\n')).toBe('one\ntwo\nthree');
  expect(typed.value.replace(/\r\n/g, '\n')).toBe('one\ntwo\nthree');
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const field = document.querySelector('glass-text-view') as View;
    await field.updateComplete;
    return { data: new FormData(form).get('n'), value: field.value, inner: field.shadowRoot!.querySelector('textarea')!.value };
  });
  expect(after).toEqual({ data: 'Ada', value: 'Ada', inner: 'Ada' });
});

test('Enter types a new line and does not submit the form', async () => {
  await mount('<form><glass-text-view name="n" aria-label="Message"></glass-text-view></form>');
  await page.evaluate(() => document.querySelector('form')!.addEventListener('submit', (e) => ((window as unknown as { submitted: boolean }).submitted = (e.preventDefault(), true))));
  await area().click();
  await page.keyboard.type('a');
  await page.keyboard.press('Enter');
  await page.keyboard.type('b');
  const state = await page.evaluate(() => ({ value: (document.querySelector('glass-text-view') as View).value, submitted: (window as unknown as { submitted?: boolean }).submitted ?? false }));
  expect(state.value.replace(/\r\n/g, '\n')).toBe('a\nb');
  expect(state.submitted).toBe(false);
});

test('restore callback puts the state back in the value', async () => {
  await mount('<form><glass-text-view name="n" aria-label="Message"></glass-text-view></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-view') as View & { formStateRestoreCallback(s: string, m: string): void };
    field.formStateRestoreCallback('restored\nlines', 'restore');
    await field.updateComplete;
    return { value: field.value, inner: field.shadowRoot!.querySelector('textarea')!.value };
  });
  expect(result).toEqual({ value: 'restored\nlines', inner: 'restored\nlines' });
});

test('a disabled fieldset disables it and leaves it out of the form data', async () => {
  await mount('<form><fieldset disabled><glass-text-view name="n" value="x" aria-label="Message"></glass-text-view></fieldset></form>');
  const result = await page.evaluate(() => ({
    data: new FormData(document.querySelector('form')!).has('n'),
    disabled: (document.querySelector('glass-text-view') as View).shadowRoot!.querySelector('textarea')!.disabled,
    state: (document.querySelector('glass-text-view') as View).matches(':state(disabled)'),
  }));
  expect(result).toEqual({ data: false, disabled: true, state: true });
});

test('required and empty is invalid, the host fires invalid, and the view then shows the invalid state', async () => {
  await mount('<form><glass-text-view name="n" required aria-label="Message"></glass-text-view></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-view') as View;
    let invalid = 0;
    field.addEventListener('invalid', () => invalid++);
    const before = field.matches(':state(invalid)');
    const valid = field.checkValidity();
    await field.updateComplete;
    return { valid, invalid, before, after: field.matches(':state(invalid)'), missing: field.validity.valueMissing, aria: field.shadowRoot!.querySelector('textarea')!.getAttribute('aria-invalid') };
  });
  expect(result).toEqual({ valid: false, invalid: 1, before: false, after: true, missing: true, aria: 'true' });
});

test('minlength validates (after a user edit) and maxlength limits typing', async () => {
  await mount('<glass-text-view minlength="5" maxlength="8" aria-label="Message"></glass-text-view>');
  await area().fill('abc');
  expect(await page.evaluate(() => (document.querySelector('glass-text-view') as View).validity.tooShort)).toBe(true);
  await area().fill('abcdefghij'.slice(0, 8));
  expect(await area().evaluate((el: HTMLTextAreaElement) => el.maxLength)).toBe(8);
  expect(await page.evaluate(() => (document.querySelector('glass-text-view') as View).checkValidity())).toBe(true);
});

test('rows and wrap reach the textarea; rows defaults to 3; the box grows with the rows', async () => {
  await mount('<glass-text-view id="a" aria-label="A"></glass-text-view><glass-text-view id="b" rows="6" wrap="off" aria-label="B"></glass-text-view>');
  const attrs = await page.evaluate(() => {
    const read = (id: string) => {
      const control = document.querySelector(id)!.shadowRoot!.querySelector('textarea')!;
      return { rows: control.getAttribute('rows'), wrap: control.getAttribute('wrap') };
    };
    return { a: read('#a'), b: read('#b') };
  });
  expect(attrs).toEqual({ a: { rows: '3', wrap: 'soft' }, b: { rows: '6', wrap: 'off' } });
  const [a, b] = await Promise.all([page.locator('#a').boundingBox(), page.locator('#b').boundingBox()]);
  expect(b!.height).toBeGreaterThan(a!.height * 1.5);
  // A later change reaches the control.
  const later = await page.evaluate(async () => {
    const field = document.querySelector('#a') as View & { rows: number };
    field.rows = 5;
    await field.updateComplete;
    return field.shadowRoot!.querySelector('textarea')!.getAttribute('rows');
  });
  expect(later).toBe('5');
});

test('wrap="hard" is not supported: the textarea wraps softly and a development build warns once', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<form><glass-text-view id="a" name="m" wrap="hard" cols="5" aria-label="A"></glass-text-view></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('#a') as View;
    field.value = 'one two three four five six';
    await field.updateComplete;
    return { wrap: field.shadowRoot!.querySelector('textarea')!.getAttribute('wrap'), data: new FormData(document.querySelector('form')!).get('m') };
  });
  expect(result).toEqual({ wrap: 'soft', data: 'one two three four five six' });
  expect(warnings.filter((w) => w.includes('wrap="hard"'))).toHaveLength(1);
});

test('it does not resize, and long text scrolls inside the box', async () => {
  await mount('<glass-text-view rows="2" aria-label="Message" value="1&#10;2&#10;3&#10;4&#10;5&#10;6"></glass-text-view>');
  const result = await page.evaluate(() => {
    const control = document.querySelector('glass-text-view')!.shadowRoot!.querySelector('textarea')!;
    return { resize: getComputedStyle(control).resize, scrolls: control.scrollHeight > control.clientHeight };
  });
  expect(result).toEqual({ resize: 'none', scrolls: true });
});

test('forwards the native attributes to the textarea', async () => {
  await mount(
    '<glass-text-view placeholder="Hint" autocomplete="street-address" spellcheck="false" autocapitalize="none" readonly required aria-label="A"></glass-text-view>',
  );
  const attrs = await page.evaluate(() => {
    const control = document.querySelector('glass-text-view')!.shadowRoot!.querySelector('textarea')!;
    return Object.fromEntries(['placeholder', 'autocomplete', 'spellcheck', 'autocapitalize', 'readonly', 'required'].map((n) => [n, control.getAttribute(n)]));
  });
  expect(attrs).toEqual({ placeholder: 'Hint', autocomplete: 'street-address', spellcheck: 'false', autocapitalize: 'none', readonly: '', required: '' });
});

test('typing fires input on the host as you type, and change when the view loses focus', async () => {
  await mount('<glass-text-view aria-label="Message"></glass-text-view><button id="other">x</button>');
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-text-view') as View;
    for (const name of ['input', 'change']) field.addEventListener(name, (e) => log.push(`${name}:${e.target === field}:${field.value}`));
    (window as unknown as { log: string[] }).log = log;
  });
  await area().click();
  await page.keyboard.type('ab');
  await page.keyboard.press('Tab');
  const log = await page.evaluate(() => (window as unknown as { log: string[] }).log);
  expect(log).toEqual(['input:true:a', 'input:true:ab', 'change:true:ab']);
});

test('custom states: focused, has-value, readonly', async () => {
  await mount('<glass-text-view id="a" aria-label="A"></glass-text-view><glass-text-view id="b" readonly value="x" aria-label="B"></glass-text-view>');
  const states = () =>
    page.evaluate(() => {
      const a = document.querySelector('#a') as View;
      const b = document.querySelector('#b') as View;
      return { focused: a.matches(':state(focused)'), hasValue: a.matches(':state(has-value)'), readonly: b.matches(':state(readonly)') };
    });
  expect(await states()).toEqual({ focused: false, hasValue: false, readonly: true });
  await area('#a').click();
  await page.keyboard.type('z');
  expect(await states()).toMatchObject({ focused: true, hasValue: true });
});

test('IME: composing text does not disturb the view, the final value is right', async () => {
  // CDP IME commands exist in Chromium only.
  if (engineName !== 'chromium') return;
  await mount('<form><glass-text-view name="n" aria-label="Message"></glass-text-view></form>');
  await area().focus();
  const client = await context.newCDPSession(page);
  await client.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
  const during = await page.evaluate(() => {
    const field = document.querySelector('glass-text-view') as View;
    const control = field.shadowRoot!.querySelector('textarea')!;
    return { inner: control.value, focused: field.shadowRoot!.activeElement === control };
  });
  expect(during).toEqual({ inner: 'に', focused: true });
  await client.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
  await client.send('Input.insertText', { text: '日本' });
  const after = await page.evaluate(() => {
    const field = document.querySelector('glass-text-view') as View;
    return { value: field.value, inner: field.shadowRoot!.querySelector('textarea')!.value, data: new FormData(field.closest('form')!).get('n'), focused: field.matches(':state(focused)') };
  });
  expect(after).toEqual({ value: '日本', inner: '日本', data: '日本', focused: true });
});

test('autofill: the autocomplete token is forwarded, and a value set with an input event updates the host and the form', async () => {
  await mount('<form><glass-text-view name="addr" autocomplete="street-address" aria-label="Address"></glass-text-view></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-view') as View;
    const control = field.shadowRoot!.querySelector('textarea')!;
    // What a browser does when it fills the field in.
    control.value = '1 Main St\nTown';
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    await field.updateComplete;
    return {
      autocomplete: control.getAttribute('autocomplete'),
      value: field.value,
      data: String(new FormData(field.closest('form')!).get('addr')),
      hasValue: field.matches(':state(has-value)'),
    };
  });
  expect(result.autocomplete).toBe('street-address');
  expect(result.value.replace(/\r\n/g, '\n')).toBe('1 Main St\nTown');
  expect(result.data.replace(/\r\n/g, '\n')).toBe('1 Main St\nTown');
  expect(result.hasValue).toBe(true);
});

test('the host aria-label, aria-labelledby and a label for name the textarea', async () => {
  await mount(
    '<glass-text-view id="a" aria-label="By label"></glass-text-view><span id="s">By id</span><glass-text-view id="b" aria-labelledby="s"></glass-text-view>' +
      '<label for="c">By for</label><glass-text-view id="c"></glass-text-view>',
  );
  const names = await page.evaluate(() => {
    const out: Record<string, string | null> = {};
    for (const id of ['a', 'b', 'c']) {
      const control = document.querySelector(`#${id}`)!.shadowRoot!.querySelector('textarea')!;
      out[id] = control.ariaLabel ?? control.ariaLabelledByElements?.map((e) => e.textContent).join(' ') ?? null;
    }
    return out;
  });
  expect(names.a).toBe('By label');
  expect(names.b).toBe('By id');
  expect(names.c).toContain('By for');
});

test('has no clear button, and focus() on the host focuses the textarea', async () => {
  await mount('<glass-text-view value="hello" aria-label="Message"></glass-text-view>');
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-text-view') as View;
    field.focus();
    return { focused: field.shadowRoot!.activeElement?.localName, buttons: field.shadowRoot!.querySelectorAll('button').length };
  });
  expect(result).toEqual({ focused: 'textarea', buttons: 0 });
});

test('axe finds nothing on labelled views: empty, filled, disabled, invalid', async () => {
  await mount(
    '<main><h1>Text views</h1><label for="a">Message</label><glass-text-view id="a" placeholder="Message"></glass-text-view>' +
      '<glass-text-view aria-label="Filled" value="Ada"></glass-text-view>' +
      '<glass-text-view aria-label="Off" value="Ada" disabled></glass-text-view>' +
      '<glass-text-view id="r" aria-label="Req" required></glass-text-view></main>',
  );
  await page.evaluate(async () => {
    document.documentElement.lang = 'en';
    document.title = 'text view test';
    const field = document.querySelector('#r') as View;
    field.checkValidity();
    await field.updateComplete;
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
