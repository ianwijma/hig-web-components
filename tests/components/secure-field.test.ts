// glass-secure-field (S08): form, events, reveal button, IME, autofill, labels, a11y.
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
      lib: { entry: fileURLToPath(new URL('./secure-field-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Field = HTMLElement & {
  value: string;
  reveal: boolean;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSecureField.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-secure-field')].map((e) => (e as Field).updateComplete));
  }, markup);
}

/** The inner input, reached through the host's shadow root, as a locator. */
const input = (selector = 'glass-secure-field') => page.locator(`${selector} input`);
const reveal = (selector = 'glass-secure-field') => page.locator(`${selector} button.reveal`);

test('is a form control: FormData holds the value, reset goes back to the default', async () => {
  await mount('<form><glass-secure-field name="p" value="one" aria-label="Password"></glass-secure-field></form>');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('p'))).toBe('one');
  await input().fill('two');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('p'))).toBe('two');
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const field = document.querySelector('glass-secure-field') as Field;
    await field.updateComplete;
    return { data: new FormData(form).get('p'), value: field.value, inner: field.shadowRoot!.querySelector('input')!.value };
  });
  expect(after).toEqual({ data: 'one', value: 'one', inner: 'one' });
});

test('the password is not saved for session restore, a restore does not bring it back, autofill still sets it', async () => {
  await mount('<form><glass-secure-field name="p" value="secret" aria-label="Password"></glass-secure-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-secure-field') as Field & {
      formState(): unknown;
      formStateRestoreCallback(s: string, m: string): void;
    };
    const saved = field.formState();
    field.value = '';
    field.formStateRestoreCallback('restored', 'restore');
    await field.updateComplete;
    const restored = { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value };
    field.formStateRestoreCallback('filled', 'autocomplete');
    await field.updateComplete;
    return { saved, restored, autofilled: field.value, data: new FormData(field.closest('form')!).get('p') };
  });
  expect(result).toEqual({ saved: null, restored: { value: '', inner: '' }, autofilled: 'filled', data: 'filled' });
});

test('a disabled fieldset disables it and leaves it out of the form data', async () => {
  await mount('<form><fieldset disabled><glass-secure-field name="p" value="x" aria-label="Password"></glass-secure-field></fieldset></form>');
  const result = await page.evaluate(() => ({
    data: new FormData(document.querySelector('form')!).has('p'),
    disabled: (document.querySelector('glass-secure-field') as Field).shadowRoot!.querySelector('input')!.disabled,
    state: (document.querySelector('glass-secure-field') as Field).matches(':state(disabled)'),
  }));
  expect(result).toEqual({ data: false, disabled: true, state: true });
});

test('required and empty is invalid, the host fires invalid, and the field then shows the invalid state', async () => {
  await mount('<form><glass-secure-field name="p" required aria-label="Password"></glass-secure-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-secure-field') as Field;
    let invalid = 0;
    field.addEventListener('invalid', () => invalid++);
    const valid = field.checkValidity();
    await field.updateComplete;
    return { valid, invalid, after: field.matches(':state(invalid)'), missing: field.validity.valueMissing };
  });
  expect(result).toEqual({ valid: false, invalid: 1, after: true, missing: true });
});

test('wraps a password input; autocomplete is current-password unless the author set one', async () => {
  await mount('<glass-secure-field id="a" aria-label="A"></glass-secure-field><glass-secure-field id="b" autocomplete="new-password" aria-label="B"></glass-secure-field>');
  const result = await page.evaluate(() => {
    const control = (id: string) => document.querySelector(id)!.shadowRoot!.querySelector('input')!;
    return { type: control('#a').type, a: control('#a').getAttribute('autocomplete'), b: control('#b').getAttribute('autocomplete') };
  });
  expect(result).toEqual({ type: 'password', a: 'current-password', b: 'new-password' });
});

test('typing fires input on the host as you type, and change when the field loses focus', async () => {
  await mount('<glass-secure-field aria-label="Password"></glass-secure-field><button id="other">x</button>');
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-secure-field') as Field;
    for (const name of ['input', 'change']) field.addEventListener(name, (e) => log.push(`${name}:${e.target === field}:${field.value}`));
    (window as unknown as { log: string[] }).log = log;
  });
  await input().click();
  await page.keyboard.type('ab');
  // The reveal button has no label here and is in the tab order: leave through it, then on.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const log = await page.evaluate(() => (window as unknown as { log: string[] }).log);
  expect(log).toEqual(['input:true:a', 'input:true:ab', 'change:true:ab']);
});

test('reveal button: hidden when empty, Tab reaches it, Space toggles type and aria-pressed, the value is kept', async () => {
  await mount('<form><glass-secure-field name="p" reveal-label="Show password" aria-label="Password"></glass-secure-field></form>');
  expect(await reveal().isHidden()).toBe(true);
  await input().fill('s3cret');
  expect(await reveal().isVisible()).toBe(true);
  expect(await reveal().getAttribute('aria-label')).toBe('Show password');
  expect(await reveal().getAttribute('aria-pressed')).toBe('false');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => (document.querySelector('glass-secure-field')!.shadowRoot!.activeElement as HTMLElement).className)).toContain('reveal');
  await page.keyboard.press('Space');
  const shown = await page.evaluate(() => {
    const field = document.querySelector('glass-secure-field') as Field;
    return {
      type: field.shadowRoot!.querySelector('input')!.type,
      inner: field.shadowRoot!.querySelector('input')!.value,
      value: field.value,
      reflect: field.hasAttribute('reveal'),
      data: new FormData(field.closest('form')!).get('p'),
      focus: (field.shadowRoot!.activeElement as HTMLElement).className,
    };
  });
  expect(shown).toMatchObject({ type: 'text', inner: 's3cret', value: 's3cret', reflect: true, data: 's3cret' });
  expect(shown.focus).toContain('reveal');
  expect(await reveal().getAttribute('aria-pressed')).toBe('true');
  await page.keyboard.press('Enter');
  expect(await input().getAttribute('type')).toBe('password');
  expect(await reveal().getAttribute('aria-pressed')).toBe('false');
});

test('reveal button: a mouse click toggles it and keeps the focus and the caret in the input', async () => {
  await mount('<glass-secure-field value="abcdef" reveal-label="Show" aria-label="Password"></glass-secure-field>');
  await page.evaluate(() => {
    const control = document.querySelector('glass-secure-field')!.shadowRoot!.querySelector('input')!;
    control.focus();
    control.setSelectionRange(2, 2);
  });
  await reveal().click();
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-secure-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    return { type: control.type, focus: field.shadowRoot!.activeElement?.localName, caret: control.selectionStart };
  });
  expect(result).toEqual({ type: 'text', focus: 'input', caret: 2 });
});

test('the reveal attribute can be set from outside, and a form reset hides the text again', async () => {
  await mount('<form><glass-secure-field name="p" value="one" reveal reveal-label="Show" aria-label="Password"></glass-secure-field></form>');
  expect(await input().getAttribute('type')).toBe('text');
  const after = await page.evaluate(async () => {
    const field = document.querySelector('glass-secure-field') as Field;
    field.closest('form')!.reset();
    await field.updateComplete;
    return { type: field.shadowRoot!.querySelector('input')!.type, reveal: field.reveal, attr: field.hasAttribute('reveal'), pressed: field.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed') };
  });
  expect(after).toEqual({ type: 'password', reveal: false, attr: false, pressed: 'false' });
});

test('reveal-button="never" and disabled never show the reveal button; there is no clear button', async () => {
  await mount(
    '<glass-secure-field id="a" value="x" reveal-button="never" aria-label="A"></glass-secure-field><glass-secure-field id="b" value="x" disabled aria-label="B"></glass-secure-field>' +
      '<glass-secure-field id="c" value="x" reveal-label="Show" aria-label="C"></glass-secure-field>',
  );
  for (const id of ['#a', '#b']) expect(await reveal(id).isHidden()).toBe(true);
  expect(await page.locator('glass-secure-field#c button').count()).toBe(1);
});

test('the reveal button warns once without a reveal-label, and not with one', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-secure-field value="a" aria-label="A"></glass-secure-field><glass-secure-field value="b" reveal-label="Show" aria-label="B"></glass-secure-field>');
  await page.evaluate(async () => {
    const field = document.querySelector('glass-secure-field') as Field;
    field.value = 'again';
    await field.updateComplete;
  });
  expect(warnings.filter((w) => w.includes('reveal button without a name'))).toHaveLength(1);
});

test('IME: composing text does not disturb the field, the final value is right', async () => {
  // CDP IME commands exist in Chromium only.
  if (engineName !== 'chromium') return;
  await mount('<form><glass-secure-field name="p" aria-label="Password" reveal-label="Show"></glass-secure-field></form>');
  await input().focus();
  const client = await context.newCDPSession(page);
  await client.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
  const during = await page.evaluate(() => {
    const field = document.querySelector('glass-secure-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    return { inner: control.value, focused: field.shadowRoot!.activeElement === control };
  });
  expect(during).toEqual({ inner: 'に', focused: true });
  await client.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
  await client.send('Input.insertText', { text: '日本' });
  const after = await page.evaluate(() => {
    const field = document.querySelector('glass-secure-field') as Field;
    return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value, data: new FormData(field.closest('form')!).get('p'), focused: field.matches(':state(focused)') };
  });
  expect(after).toEqual({ value: '日本', inner: '日本', data: '日本', focused: true });
});

test('autofill: a value set with an input event updates the host and the form', async () => {
  await mount('<form><glass-secure-field name="p" aria-label="Password"></glass-secure-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-secure-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    // What a browser does when it fills the field in.
    control.value = 'saved-secret';
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    await field.updateComplete;
    return { value: field.value, data: new FormData(field.closest('form')!).get('p'), hasValue: field.matches(':state(has-value)') };
  });
  expect(result).toEqual({ value: 'saved-secret', data: 'saved-secret', hasValue: true });
});

test('the host aria-label, aria-labelledby and a label for name the input', async () => {
  await mount(
    '<glass-secure-field id="a" aria-label="By label"></glass-secure-field><span id="s">By id</span><glass-secure-field id="b" aria-labelledby="s"></glass-secure-field>' +
      '<label for="c">By for</label><glass-secure-field id="c"></glass-secure-field>',
  );
  const names = await page.evaluate(() => {
    const out: Record<string, string | null> = {};
    for (const id of ['a', 'b', 'c']) {
      const control = document.querySelector(`#${id}`)!.shadowRoot!.querySelector('input')!;
      out[id] = control.ariaLabel ?? control.ariaLabelledByElements?.map((e) => e.textContent).join(' ') ?? null;
    }
    return out;
  });
  expect(names.a).toBe('By label');
  expect(names.b).toBe('By id');
  expect(names.c).toContain('By for');
});

test('right-to-left: the reveal button sits on the inline-end (the left)', async () => {
  await mount('<glass-secure-field dir="rtl" value="abc" reveal-label="Show" aria-label="Password" style="inline-size: 300px"></glass-secure-field>');
  const [inputBox, buttonBox] = await Promise.all([input().boundingBox(), reveal().boundingBox()]);
  expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(inputBox!.x + 1);
});

test('left-to-right: the reveal button sits after the input', async () => {
  await mount('<glass-secure-field value="abc" reveal-label="Show" aria-label="Password" style="inline-size: 300px"></glass-secure-field>');
  const [inputBox, buttonBox] = await Promise.all([input().boundingBox(), reveal().boundingBox()]);
  expect(buttonBox!.x).toBeGreaterThanOrEqual(inputBox!.x + inputBox!.width - 1);
});

test('axe finds nothing on labelled fields: empty, filled, revealed, disabled, invalid', async () => {
  await mount(
    '<main><h1>Secure fields</h1><label for="a">Password</label><glass-secure-field id="a" placeholder="Password"></glass-secure-field>' +
      '<glass-secure-field aria-label="Filled" value="secret" reveal-label="Show password"></glass-secure-field>' +
      '<glass-secure-field aria-label="Shown" value="secret" reveal reveal-label="Show password"></glass-secure-field>' +
      '<glass-secure-field aria-label="Off" value="secret" disabled></glass-secure-field>' +
      '<glass-secure-field id="r" aria-label="Req" required></glass-secure-field></main>',
  );
  await page.evaluate(async () => {
    document.documentElement.lang = 'en';
    document.title = 'secure field test';
    const field = document.querySelector('#r') as Field;
    field.checkValidity();
    await field.updateComplete;
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
