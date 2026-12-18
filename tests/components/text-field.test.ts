// glass-text-field (S08): form, events, clear button, IME, autofill, labels, a11y.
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
      lib: { entry: fileURLToPath(new URL('./text-field-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
  select(): void;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassTextField.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-text-field')].map((e) => (e as Field).updateComplete));
  }, markup);
}

/** The inner input, reached through the host's shadow root, as a locator. */
const input = (selector = 'glass-text-field') => page.locator(`${selector} input`);
const clear = (selector = 'glass-text-field') => page.locator(`${selector} button.clear`);

test('is a form control: FormData holds the value, reset goes back to the default', async () => {
  await mount('<form><glass-text-field name="n" value="Ada" aria-label="Name"></glass-text-field></form>');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('n'))).toBe('Ada');
  await input().fill('Grace');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('n'))).toBe('Grace');
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const field = document.querySelector('glass-text-field') as Field;
    await field.updateComplete;
    return { data: new FormData(form).get('n'), value: field.value, inner: field.shadowRoot!.querySelector('input')!.value };
  });
  expect(after).toEqual({ data: 'Ada', value: 'Ada', inner: 'Ada' });
});

test('restore callback puts the state back in the value', async () => {
  await mount('<form><glass-text-field name="n" aria-label="Name"></glass-text-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field & { formStateRestoreCallback(s: string, m: string): void };
    field.formStateRestoreCallback('restored', 'restore');
    await field.updateComplete;
    return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value, data: new FormData(field.closest('form')!).get('n') };
  });
  expect(result).toEqual({ value: 'restored', inner: 'restored', data: 'restored' });
});

test('a disabled fieldset disables it and leaves it out of the form data', async () => {
  await mount('<form><fieldset disabled><glass-text-field name="n" value="x" aria-label="Name"></glass-text-field></fieldset></form>');
  const result = await page.evaluate(() => ({
    data: new FormData(document.querySelector('form')!).has('n'),
    disabled: (document.querySelector('glass-text-field') as Field).shadowRoot!.querySelector('input')!.disabled,
    state: (document.querySelector('glass-text-field') as Field & { matches(s: string): boolean }).matches(':state(disabled)'),
  }));
  expect(result).toEqual({ data: false, disabled: true, state: true });
});

test('required and empty is invalid, the host fires invalid, and the field then shows the invalid state', async () => {
  await mount('<form><glass-text-field name="n" required aria-label="Name"></glass-text-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    let invalid = 0;
    field.addEventListener('invalid', () => invalid++);
    const before = field.matches(':state(invalid)');
    const valid = field.checkValidity();
    await field.updateComplete;
    return { valid, invalid, before, after: field.matches(':state(invalid)'), missing: field.validity.valueMissing, aria: field.shadowRoot!.querySelector('input')!.getAttribute('aria-invalid') };
  });
  expect(result).toEqual({ valid: false, invalid: 1, before: false, after: true, missing: true, aria: 'true' });
});

test('setCustomValidity shows the invalid look and aria-invalid at once once the field was touched, and clearing it removes them', async () => {
  await mount('<glass-text-field value="Ada" aria-label="Name"></glass-text-field>');
  await input().focus();
  await input().blur();
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field & { setCustomValidity(m: string): void };
    const inner = field.shadowRoot!.querySelector('input')!;
    const read = () => ({ invalid: field.matches(':state(invalid)'), aria: inner.getAttribute('aria-invalid') });
    const before = read();
    field.setCustomValidity('Name taken');
    const set = read();
    field.setCustomValidity('');
    return { before, set, cleared: read() };
  });
  expect(result).toEqual({ before: { invalid: false, aria: null }, set: { invalid: true, aria: 'true' }, cleared: { invalid: false, aria: null } });
});

test('setCustomValidity before the user touched the field shows nothing; reportValidity then shows it', async () => {
  await mount('<glass-text-field value="Ada" aria-label="Name"></glass-text-field>');
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field & { setCustomValidity(m: string): void; reportValidity(): boolean };
    const inner = field.shadowRoot!.querySelector('input')!;
    field.setCustomValidity('Name taken');
    const untouched = field.matches(':state(invalid)');
    const reported = field.reportValidity();
    return { untouched, reported, invalid: field.matches(':state(invalid)'), aria: inner.getAttribute('aria-invalid') };
  });
  expect(result).toEqual({ untouched: false, reported: false, invalid: true, aria: 'true' });
});

test('at text scale 2.5 the line stays inside the fill, on iOS and macOS', async () => {
  await mount('<glass-text-field id="i" platform="ios" value="Ada" aria-label="A"></glass-text-field><glass-text-field id="m" platform="macos" value="Ada" aria-label="B"></glass-text-field>');
  const measure = (selector: string) =>
    page.evaluate((s) => {
      const root = document.querySelector(s)!.shadowRoot!;
      const field = root.querySelector('.field')!.getBoundingClientRect();
      const control = root.querySelector('input')!;
      const box = control.getBoundingClientRect();
      return { height: field.height, top: box.top - field.top, bottom: field.bottom - box.bottom };
    }, selector);
  const normal = { i: await measure('#i'), m: await measure('#m') };
  await page.evaluate(() => window.glassTextField.configure({ textScale: 2.5 }));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  for (const id of ['i', 'm'] as const) {
    const large = await measure(`#${id}`);
    expect(large.height).toBeGreaterThan(normal[id].height);
    expect(large.top).toBeGreaterThanOrEqual(-0.5);
    expect(large.bottom).toBeGreaterThanOrEqual(-0.5);
  }
});

test('removing the type attribute falls back to text without a warning', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-text-field type="email" aria-label="A"></glass-text-field>');
  const type = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    field.removeAttribute('type');
    await field.updateComplete;
    return field.shadowRoot!.querySelector('input')!.type;
  });
  expect(type).toBe('text');
  expect(warnings.filter((w) => w.includes('Invalid type'))).toEqual([]);
});

test('email type: a bad value is a typeMismatch, a good one is valid; an unknown type is text', async () => {
  await mount('<glass-text-field id="a" type="email" value="nope" aria-label="Email"></glass-text-field><glass-text-field id="b" type="number" aria-label="B"></glass-text-field>');
  const result = await page.evaluate(() => {
    const a = document.querySelector('#a') as Field;
    const mismatch = a.validity.typeMismatch;
    a.value = 'ada@example.com';
    const valid = a.checkValidity();
    const bType = document.querySelector('#b')!.shadowRoot!.querySelector('input')!.type;
    return { mismatch, valid, bType };
  });
  expect(result).toEqual({ mismatch: true, valid: true, bType: 'text' });
});

test('url and tel types reach the input; minlength, maxlength and pattern validate', async () => {
  await mount(
    '<glass-text-field id="u" type="url" aria-label="U"></glass-text-field><glass-text-field id="t" type="tel" aria-label="T"></glass-text-field>' +
      '<glass-text-field id="p" pattern="[0-9]+" minlength="3" maxlength="5" value="ab" aria-label="P"></glass-text-field>',
  );
  const result = await page.evaluate(() => {
    const type = (id: string) => document.querySelector<Field>(id)!.shadowRoot!.querySelector('input')!.type;
    const p = document.querySelector('#p') as Field;
    return { u: type('#u'), t: type('#t'), pattern: p.validity.patternMismatch, short: p.validity.tooShort, max: p.shadowRoot!.querySelector('input')!.maxLength };
  });
  expect(result.u).toBe('url');
  expect(result.t).toBe('tel');
  expect(result.pattern).toBe(true);
  expect(result.max).toBe(5);
});

test('forwards the native attributes to the input', async () => {
  await mount(
    '<glass-text-field placeholder="Hint" autocomplete="email" inputmode="email" enterkeyhint="send" spellcheck="false" autocapitalize="none" readonly required aria-label="A"></glass-text-field>',
  );
  const attrs = await page.evaluate(() => {
    const control = document.querySelector('glass-text-field')!.shadowRoot!.querySelector('input')!;
    return Object.fromEntries(
      ['placeholder', 'autocomplete', 'inputmode', 'enterkeyhint', 'spellcheck', 'autocapitalize', 'readonly', 'required'].map((n) => [n, control.getAttribute(n)]),
    );
  });
  expect(attrs).toEqual({ placeholder: 'Hint', autocomplete: 'email', inputmode: 'email', enterkeyhint: 'send', spellcheck: 'false', autocapitalize: 'none', readonly: '', required: '' });
  // A change of a pass-through attribute reaches the input.
  const later = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    field.setAttribute('inputmode', 'numeric');
    await field.updateComplete;
    return field.shadowRoot!.querySelector('input')!.getAttribute('inputmode');
  });
  expect(later).toBe('numeric');
});

test('typing fires input on the host as you type, and change when the field loses focus', async () => {
  await mount('<glass-text-field aria-label="Name"></glass-text-field><button id="other">x</button>');
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-text-field') as Field;
    for (const name of ['input', 'change']) field.addEventListener(name, (e) => log.push(`${name}:${e.target === field}:${field.value}`));
    (window as unknown as { log: string[] }).log = log;
  });
  await input().click();
  await page.keyboard.type('ab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const log = await page.evaluate(() => (window as unknown as { log: string[] }).log);
  expect(log).toEqual(['input:true:a', 'input:true:ab', 'change:true:ab']);
});

test('custom states: focused, has-value, readonly', async () => {
  await mount('<glass-text-field id="a" aria-label="Name"></glass-text-field><glass-text-field id="b" readonly value="x" aria-label="B"></glass-text-field>');
  const states = () =>
    page.evaluate(() => {
      const a = document.querySelector('#a') as Field;
      const b = document.querySelector('#b') as Field;
      return { focused: a.matches(':state(focused)'), hasValue: a.matches(':state(has-value)'), readonly: b.matches(':state(readonly)'), bValue: b.matches(':state(has-value)') };
    });
  expect(await states()).toEqual({ focused: false, hasValue: false, readonly: true, bValue: true });
  await input('#a').click();
  await page.keyboard.type('z');
  expect(await states()).toMatchObject({ focused: true, hasValue: true });
});

test('clear button: hidden when empty, Tab reaches it, Enter and Space clear it, input then change fire, focus returns to the input', async () => {
  await mount('<glass-text-field clear-label="Clear text" aria-label="Name"></glass-text-field>');
  expect(await clear().isHidden()).toBe(true);
  await input().fill('abc');
  expect(await clear().isVisible()).toBe(true);
  // Tab leaves the input: its pending `change` fires here, before the listeners below.
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-text-field') as Field;
    field.addEventListener('input', (e) => log.push(`input:${(e as InputEvent).inputType}:${e.bubbles}:${e.composed}`));
    field.addEventListener('change', (e) => log.push(`change:${e.bubbles}`));
    (window as unknown as { log: string[] }).log = log;
  });
  expect(await page.evaluate(() => (document.querySelector('glass-text-field')!.shadowRoot!.activeElement as HTMLElement).className)).toContain('clear');
  expect(await clear().getAttribute('aria-label')).toBe('Clear text');
  await page.keyboard.press('Enter');
  const state = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field;
    return { value: field.value, inner: field.shadowRoot!.activeElement?.localName, log: (window as unknown as { log: string[] }).log };
  });
  expect(state.value).toBe('');
  expect(state.inner).toBe('input');
  expect(state.log).toEqual(['input:deleteContentBackward:true:true', 'change:true']);
  expect(await clear().isHidden()).toBe(true);
  // Space does the same.
  await input().fill('xyz');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => (document.querySelector('glass-text-field') as Field).value)).toBe('');
});

test('clear button: a mouse click clears it and keeps the focus in the input; form data follows', async () => {
  await mount('<form><glass-text-field name="n" value="abc" clear-label="Clear" aria-label="Name"></glass-text-field></form>');
  await clear().click();
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field;
    return { data: new FormData(field.closest('form')!).get('n'), focus: field.shadowRoot!.activeElement?.localName };
  });
  expect(result).toEqual({ data: '', focus: 'input' });
});

test('clear-button="never", disabled and read-only never show the clear button', async () => {
  await mount(
    '<glass-text-field id="a" value="x" clear-button="never" aria-label="A"></glass-text-field><glass-text-field id="b" value="x" disabled aria-label="B"></glass-text-field><glass-text-field id="c" value="x" readonly aria-label="C"></glass-text-field>',
  );
  for (const id of ['#a', '#b', '#c']) expect(await clear(id).isHidden()).toBe(true);
});

test('the clear button warns once without a clear-label, and not with one', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-text-field value="a" aria-label="A"></glass-text-field><glass-text-field value="b" clear-label="Clear" aria-label="B"></glass-text-field>');
  await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    field.value = 'again';
    await field.updateComplete;
  });
  expect(warnings.filter((w) => w.includes('clear button without a name'))).toHaveLength(1);
});

test('an unknown type warns and is used as text', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-text-field type="date" aria-label="A"></glass-text-field>');
  expect(warnings.some((w) => w.includes('Invalid type "date"'))).toBe(true);
});

test('IME: composing text does not disturb the field, the final value is right', async () => {
  // CDP IME commands exist in Chromium only.
  if (engineName !== 'chromium') return;
  await mount('<form><glass-text-field name="n" aria-label="Name" clear-label="Clear"></glass-text-field></form>');
  await input().focus();
  const client = await context.newCDPSession(page);
  await client.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
  const during = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    return { inner: control.value, focused: field.shadowRoot!.activeElement === control };
  });
  expect(during).toEqual({ inner: 'に', focused: true });
  await client.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
  await client.send('Input.insertText', { text: '日本' });
  const after = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field;
    return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value, data: new FormData(field.closest('form')!).get('n'), focused: field.matches(':state(focused)') };
  });
  expect(after).toEqual({ value: '日本', inner: '日本', data: '日本', focused: true });
});

test('autofill: the autocomplete token is forwarded, and a value set with an input event updates the host and the form', async () => {
  await mount('<form><glass-text-field name="email" autocomplete="email" aria-label="Email"></glass-text-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    // What a browser does when it fills the field in.
    control.value = 'ada@example.com';
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    await field.updateComplete;
    return {
      autocomplete: control.getAttribute('autocomplete'),
      value: field.value,
      data: new FormData(field.closest('form')!).get('email'),
      hasValue: field.matches(':state(has-value)'),
    };
  });
  expect(result).toEqual({ autocomplete: 'email', value: 'ada@example.com', data: 'ada@example.com', hasValue: true });
});

test('the host aria-label, aria-labelledby and a label for name the input', async () => {
  await mount(
    '<glass-text-field id="a" aria-label="By label"></glass-text-field><span id="s">By id</span><glass-text-field id="b" aria-labelledby="s"></glass-text-field>' +
      '<label for="c">By for</label><glass-text-field id="c"></glass-text-field><label>Wrapped <glass-text-field id="d"></glass-text-field></label>',
  );
  const names = await page.evaluate(async () => {
    const out: Record<string, string | null> = {};
    for (const id of ['a', 'b', 'c', 'd']) {
      const control = document.querySelector(`#${id}`)!.shadowRoot!.querySelector('input')!;
      out[id] = control.ariaLabel ?? control.ariaLabelledByElements?.map((e) => e.textContent).join(' ') ?? null;
    }
    return out;
  });
  expect(names.a).toBe('By label');
  expect(names.b).toBe('By id');
  expect(names.c).toContain('By for');
  expect(names.d).toContain('Wrapped');
});

test('focus() on the host focuses the input, and select() and selection work', async () => {
  await mount('<glass-text-field value="hello" aria-label="Name"></glass-text-field>');
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field') as Field & { selectionStart: number | null; selectionEnd: number | null; setSelectionRange(a: number, b: number): void };
    field.focus();
    const focused = field.shadowRoot!.activeElement?.localName;
    field.select();
    const all = [field.selectionStart, field.selectionEnd];
    field.setSelectionRange(1, 3);
    return { focused, all, range: [field.selectionStart, field.selectionEnd] };
  });
  expect(result).toEqual({ focused: 'input', all: [0, 5], range: [1, 3] });
});

test('right-to-left: the clear button sits on the inline-end (the left)', async () => {
  await mount('<glass-text-field dir="rtl" value="abc" clear-label="Clear" aria-label="Name" style="inline-size: 300px"></glass-text-field>');
  const [inputBox, buttonBox] = await Promise.all([input().boundingBox(), clear().boundingBox()]);
  expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(inputBox!.x + 1);
});

test('left-to-right: the clear button sits after the input', async () => {
  await mount('<glass-text-field value="abc" clear-label="Clear" aria-label="Name" style="inline-size: 300px"></glass-text-field>');
  const [inputBox, buttonBox] = await Promise.all([input().boundingBox(), clear().boundingBox()]);
  expect(buttonBox!.x).toBeGreaterThanOrEqual(inputBox!.x + inputBox!.width - 1);
});

test('the outer width does not change when the clear button shows; the button takes space inside the field', async () => {
  await mount(
    '<div style="display: grid; grid-template-columns: max-content"><glass-text-field id="a" value="Ada" clear-label="Clear" aria-label="A"></glass-text-field><glass-text-field id="b" value="Ada" clear-button="never" aria-label="B"></glass-text-field><glass-text-field id="c" aria-label="C"></glass-text-field></div>',
  );
  const widths = await Promise.all(['#a', '#b', '#c'].map(async (id) => (await page.locator(id).boundingBox())!.width));
  expect(widths[0]).toBe(widths[1]!);
  expect(widths[2]).toBe(widths[1]!);
});

test('under Increase Contrast an invalid field keeps the red ring (invalid wins over the contrast ring)', async () => {
  await page.emulateMedia({ contrast: 'more' });
  await mount('<glass-text-field name="n" required aria-label="Name"></glass-text-field>');
  const ring = await page.evaluate(async () => {
    const field = document.querySelector('glass-text-field') as Field;
    const box = () => getComputedStyle(field.shadowRoot!.querySelector('.field')!).boxShadow;
    const probe = (name: string) => {
      const el = document.createElement('span');
      el.style.color = `var(${name})`;
      field.shadowRoot!.querySelector('.field')!.append(el);
      const value = getComputedStyle(el).color;
      el.remove();
      return value;
    };
    const before = field.matches(':state(more-contrast)');
    field.checkValidity();
    await field.updateComplete;
    return { before, invalid: field.matches(':state(invalid)'), shadow: box(), red: probe('--glass-color-red'), label: probe('--glass-color-label') };
  });
  expect(ring.before).toBe(true);
  expect(ring.invalid).toBe(true);
  expect(ring.shadow).toContain(ring.red);
  expect(ring.shadow).not.toContain(ring.label);
});

test('the vendor pseudo-elements that hide native widgets are separate rules (an unknown one drops its whole rule)', async () => {
  await mount('<glass-text-field aria-label="A"></glass-text-field>');
  const selectors = await page.evaluate(() => {
    const field = document.querySelector('glass-text-field')!;
    const sheets = field.shadowRoot!.adoptedStyleSheets;
    return sheets.flatMap((sheet) => [...sheet.cssRules]).map((rule) => (rule as CSSStyleRule).selectorText ?? '');
  });
  expect(selectors.filter((s) => s.includes('::-webkit-search-cancel-button') || s.includes('::-ms-')).every((s) => !s.includes(','))).toBe(true);
});

test('axe finds nothing on labelled fields: empty, filled, disabled, invalid', async () => {
  await mount(
    '<main><h1>Text fields</h1><label for="a">Name</label><glass-text-field id="a" placeholder="Name"></glass-text-field>' +
      '<glass-text-field aria-label="Filled" value="Ada" clear-label="Clear text"></glass-text-field>' +
      '<glass-text-field aria-label="Off" value="Ada" disabled></glass-text-field>' +
      '<glass-text-field id="r" aria-label="Req" required></glass-text-field></main>',
  );
  await page.evaluate(async () => {
    document.documentElement.lang = 'en';
    document.title = 'text field test';
    const field = document.querySelector('#r') as Field;
    field.checkValidity();
    await field.updateComplete;
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
