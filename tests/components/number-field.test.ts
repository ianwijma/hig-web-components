// glass-number-field (S08): form, validity, locale overlay, events, autofill, a11y.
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
      lib: { entry: fileURLToPath(new URL('./number-field-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassNumberField.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-number-field')].map((e) => (e as Field).updateComplete));
  }, markup);
}

const input = (selector = 'glass-number-field') => page.locator(`${selector} input`);
const overlay = (selector = 'glass-number-field') => page.locator(`${selector} .formatted`);

test('is a form control: FormData holds the plain number, reset goes back to the default', async () => {
  await mount('<form><glass-number-field name="n" value="1234.5" lang="de-DE" aria-label="Amount"></glass-number-field></form>');
  const data = () => page.evaluate(() => new FormData(document.querySelector('form')!).get('n'));
  expect(await data()).toBe('1234.5');
  await input().fill('42');
  expect(await data()).toBe('42');
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const field = document.querySelector('glass-number-field') as Field;
    await field.updateComplete;
    return { data: new FormData(form).get('n'), value: field.value, inner: field.shadowRoot!.querySelector('input')!.value };
  });
  expect(after).toEqual({ data: '1234.5', value: '1234.5', inner: '1234.5' });
});

test('the inner control is a number input and gets min, max and step', async () => {
  await mount('<glass-number-field min="1" max="10" step="0.5" aria-label="A"></glass-number-field>');
  const attrs = await page.evaluate(() => {
    const control = document.querySelector('glass-number-field')!.shadowRoot!.querySelector('input')!;
    return { type: control.type, min: control.min, max: control.max, step: control.step };
  });
  expect(attrs).toEqual({ type: 'number', min: '1', max: '10', step: '0.5' });
  const later = await page.evaluate(async () => {
    const field = document.querySelector('glass-number-field') as Field & { max: string };
    field.max = '20';
    await field.updateComplete;
    return field.shadowRoot!.querySelector('input')!.max;
  });
  expect(later).toBe('20');
});

test('validity comes from the control: rangeUnderflow, rangeOverflow, required', async () => {
  await mount(
    '<glass-number-field id="a" min="5" max="10" value="1" aria-label="A"></glass-number-field><glass-number-field id="b" min="5" max="10" value="11" aria-label="B"></glass-number-field>' +
      '<form><glass-number-field id="c" required aria-label="C"></glass-number-field></form>',
  );
  const result = await page.evaluate(async () => {
    const get = (id: string) => document.querySelector(id) as Field;
    const c = get('#c');
    let invalid = 0;
    c.addEventListener('invalid', () => invalid++);
    const cValid = c.checkValidity();
    return { under: get('#a').validity.rangeUnderflow, over: get('#b').validity.rangeOverflow, cValid, invalid, missing: c.validity.valueMissing };
  });
  expect(result).toEqual({ under: true, over: true, cValid: false, invalid: 1, missing: true });
});

test('de-DE: 1234.5 shows 1.234,5 when blurred, the raw number on focus, and FormData keeps 1234.5', async () => {
  await mount('<form><glass-number-field name="n" value="1234.5" lang="de-DE" aria-label="Amount"></glass-number-field></form>');
  expect(await overlay().isVisible()).toBe(true);
  expect(await overlay().textContent()).toBe('1.234,5');
  expect(await overlay().getAttribute('aria-hidden')).toBe('true');
  expect(await page.evaluate(() => (document.querySelector('glass-number-field') as Field).matches(':state(formatted)'))).toBe(true);
  // The native text is transparent while blurred.
  expect(await input().evaluate((el) => getComputedStyle(el).color)).toBe('rgba(0, 0, 0, 0)');
  await input().focus();
  expect(await overlay().isVisible()).toBe(false);
  expect(await input().inputValue()).toBe('1234.5');
  expect(await input().evaluate((el) => getComputedStyle(el).color)).not.toBe('rgba(0, 0, 0, 0)');
  await page.keyboard.press('Tab');
  expect(await overlay().isVisible()).toBe(true);
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('n'))).toBe('1234.5');
});

test('the shown value is never rounded and follows the locale', async () => {
  await mount(
    '<glass-number-field id="a" value="0.123456789" lang="en-US" aria-label="A"></glass-number-field><glass-number-field id="b" value="-1234567.25" lang="en-US" aria-label="B"></glass-number-field>',
  );
  expect(await overlay('#a').textContent()).toBe('0.123456789');
  expect(await overlay('#b').textContent()).toBe('-1,234,567.25');
  await page.evaluate(async () => {
    const a = document.querySelector('#a') as Field;
    a.setAttribute('lang', 'fr-FR');
    await a.updateComplete;
  });
  expect((await overlay('#a').textContent())!.replace(/\s/g, '')).toBe('0,123456789');
});

test('ar-EG: right-to-left locale digits and separators, overlay at the inline-start', async () => {
  await mount('<glass-number-field dir="rtl" lang="ar-EG" value="1234.5" aria-label="Amount" style="inline-size: 300px"></glass-number-field>');
  const expected = await page.evaluate(() => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 20 }).format(1234.5));
  expect(await overlay().textContent()).toBe(expected);
  expect(expected).not.toBe('1,234.5');
  // Inline-start in RTL is the right side of the field.
  const [field, shown] = await Promise.all([page.locator('glass-number-field .field').boundingBox(), overlay().boundingBox()]);
  expect(shown!.x + shown!.width).toBeGreaterThan(field!.x + field!.width / 2);
});

test('format="none", an empty field and a field with no number show no overlay', async () => {
  await mount(
    '<glass-number-field id="a" format="none" value="1234.5" lang="de-DE" aria-label="A"></glass-number-field><glass-number-field id="b" aria-label="B" placeholder="0"></glass-number-field>',
  );
  expect(await page.locator('#a .formatted').count()).toBe(0);
  expect(await input('#a').evaluate((el) => getComputedStyle(el).color)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await overlay('#b').isVisible()).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('#b') as Field).matches(':state(formatted)'))).toBe(false);
});

test('typing updates the plain value; the overlay follows after blur; input fires as you type, change on blur', async () => {
  await mount('<glass-number-field lang="de-DE" aria-label="Amount"></glass-number-field><button>x</button>');
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-number-field') as Field;
    for (const name of ['input', 'change']) field.addEventListener(name, (e) => log.push(`${name}:${e.target === field}:${field.value}`));
    (window as unknown as { log: string[] }).log = log;
  });
  await input().click();
  await page.keyboard.type('1234.5');
  await page.keyboard.press('Tab');
  const log = await page.evaluate(() => (window as unknown as { log: string[] }).log);
  expect(log.at(-1)).toBe('change:true:1234.5');
  expect(log.filter((l) => l.startsWith('input')).length).toBeGreaterThan(0);
  expect(await overlay().textContent()).toBe('1.234,5');
});

test('ArrowUp and ArrowDown step the value, the native spinner is hidden', async () => {
  await mount('<glass-number-field value="4" step="2" aria-label="A"></glass-number-field>');
  await input().focus();
  await page.keyboard.press('ArrowUp');
  expect(await page.evaluate(() => (document.querySelector('glass-number-field') as Field).value)).toBe('6');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => (document.querySelector('glass-number-field') as Field).value)).toBe('2');
  // `appearance: textfield` is what removes the spinner arrows.
  expect(await input().evaluate((el) => getComputedStyle(el).appearance)).toBe('textfield');
});

test('autofill: a value set with an input event updates the host and the form', async () => {
  await mount('<form><glass-number-field name="n" autocomplete="off" lang="de-DE" aria-label="N"></glass-number-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-number-field') as Field;
    const control = field.shadowRoot!.querySelector('input')!;
    control.value = '99.5';
    control.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
    await field.updateComplete;
    return { autocomplete: control.getAttribute('autocomplete'), value: field.value, data: new FormData(field.closest('form')!).get('n'), shown: field.shadowRoot!.querySelector('.formatted')!.textContent };
  });
  expect(result).toEqual({ autocomplete: 'off', value: '99.5', data: '99.5', shown: '99,5' });
});

test('the host aria-label names the input', async () => {
  await mount('<glass-number-field aria-label="Quantity" value="3"></glass-number-field>');
  const name = await page.evaluate(() => document.querySelector('glass-number-field')!.shadowRoot!.querySelector('input')!.ariaLabel);
  expect(name).toBe('Quantity');
});

test('a bad input ("1e") is cleared by form.reset() and by a value set, and no longer blocks the form', async () => {
  await mount('<form><glass-number-field name="n" aria-label="Amount"></glass-number-field></form>');
  await input().click();
  await page.keyboard.type('1e');
  expect(await page.evaluate(() => (document.querySelector('glass-number-field') as Field).validity.badInput)).toBe(true);
  const afterReset = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const field = document.querySelector('glass-number-field') as Field;
    form.reset();
    await field.updateComplete;
    const inner = field.shadowRoot!.querySelector('input')!;
    return { shown: inner.value, badInput: inner.validity.badInput, valid: form.checkValidity() };
  });
  expect(afterReset).toEqual({ shown: '', badInput: false, valid: true });
  // Typing again and then setting the value from code clears it too.
  await input().click();
  await page.keyboard.type('1e');
  const afterSet = await page.evaluate(async () => {
    const field = document.querySelector('glass-number-field') as Field;
    field.value = '';
    await field.updateComplete;
    const inner = field.shadowRoot!.querySelector('input')!;
    return { badInput: inner.validity.badInput, valid: field.checkValidity() };
  });
  expect(afterSet).toEqual({ badInput: false, valid: true });
});

test('a value that is not a number is sanitized like a native number input: empty value, empty form value, no overlay', async () => {
  await mount(
    '<form><glass-number-field id="a" name="a" value="abc" aria-label="A"></glass-number-field><glass-number-field id="b" name="b" value="0x10" aria-label="B"></glass-number-field><glass-number-field id="c" name="c" value=" 12" aria-label="C"></glass-number-field><glass-number-field id="d" name="d" value="7" aria-label="D"></glass-number-field></form>',
  );
  const result = await page.evaluate(async () => {
    const data = new FormData(document.querySelector('form')!);
    const d = document.querySelector('#d') as Field;
    d.value = 'abc';
    await d.updateComplete;
    const read = (id: string) => {
      const field = document.querySelector(id) as Field;
      return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value, form: new FormData(field.closest('form')!).get(id.slice(1)), overlay: field.shadowRoot!.querySelector<HTMLElement>('.formatted')!.hidden };
    };
    return { data: ['a', 'b', 'c'].map((n) => data.get(n)), a: read('#a'), b: read('#b'), c: read('#c'), d: read('#d') };
  });
  expect(result.data).toEqual(['', '', '']);
  for (const key of ['a', 'b', 'c', 'd'] as const) expect(result[key]).toEqual({ value: '', inner: '', form: '', overlay: true });
});

test('a large number is formatted exactly, not rounded through a double', async () => {
  await mount('<glass-number-field value="9007199254740993" lang="en-US" aria-label="Big"></glass-number-field>');
  expect(await overlay().textContent()).toBe('9,007,199,254,740,993');
});

test('the overlay follows a later lang change on a <glass-config> ancestor and on the field', async () => {
  await mount('<glass-config lang="en-US"><glass-number-field value="1234.5" aria-label="A"></glass-number-field></glass-config>');
  expect(await overlay().textContent()).toBe('1,234.5');
  await page.evaluate(async () => {
    document.querySelector('glass-config')!.setAttribute('lang', 'de-DE');
    await (document.querySelector('glass-number-field') as Field).updateComplete;
  });
  expect(await overlay().textContent()).toBe('1.234,5');
  await page.evaluate(async () => {
    const field = document.querySelector('glass-number-field') as Field;
    field.setAttribute('lang', 'en-US');
    await field.updateComplete;
  });
  expect(await overlay().textContent()).toBe('1,234.5');
});

test('the outer width does not depend on the value: a valid, an invalid and an empty field are as wide', async () => {
  await mount(
    '<div style="display: grid; grid-template-columns: max-content"><glass-number-field id="a" aria-label="A"></glass-number-field><glass-number-field id="b" value="11" max="10" aria-label="B"></glass-number-field><glass-number-field id="c" value="1234.5" aria-label="C"></glass-number-field></div>',
  );
  const widths = await Promise.all(['#a', '#b', '#c'].map(async (id) => (await page.locator(id).boundingBox())!.width));
  expect(widths[1]).toBe(widths[0]!);
  expect(widths[2]).toBe(widths[0]!);
});

test('axe finds nothing on labelled number fields', async () => {
  await mount(
    '<main><h1>Number fields</h1><label for="a">Amount</label><glass-number-field id="a" lang="de-DE" value="1234.5"></glass-number-field>' +
      '<glass-number-field aria-label="Empty" placeholder="0"></glass-number-field>' +
      '<glass-number-field aria-label="Off" value="3" disabled></glass-number-field></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'number field test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
