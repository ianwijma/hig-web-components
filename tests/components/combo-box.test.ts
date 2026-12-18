// glass-combo-box (S25): form, free text, list keys, aria-activedescendant, filter, chevron, RTL, a11y.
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
      lib: { entry: fileURLToPath(new URL('./combo-box-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Combo = HTMLElement & { value: string; updateComplete: Promise<unknown>; checkValidity(): boolean };

const FRUIT = '<option>Apple</option><option value="apricot-value">Apricot</option><option label="Banana split">Banana</option><option disabled>Blueberry</option><option>Cherry</option>';

async function mount(attributes = '', options = FRUIT, wrapper = (inner: string) => inner) {
  await page.evaluate(
    async ([html]) => {
      window.glassComboBox.defineAll();
      document.body.innerHTML = html!;
      await Promise.all([...document.querySelectorAll('glass-combo-box')].map((e) => (e as Combo).updateComplete));
    },
    [wrapper(`<glass-combo-box aria-label="Fruit" toggle-label="Show suggestions" ${attributes}>${options}</glass-combo-box>`)],
  );
}

const input = () => page.locator('glass-combo-box input');
const chevron = () => page.locator('glass-combo-box button.chevron');

async function state() {
  return page.evaluate(async () => {
    const host = document.querySelector('glass-combo-box') as Combo;
    await host.updateComplete;
    const root = host.shadowRoot!;
    const inner = root.querySelector('input')!;
    const active = (inner as HTMLInputElement & { ariaActiveDescendantElement: Element | null }).ariaActiveDescendantElement;
    return {
      role: inner.getAttribute('role'),
      expanded: inner.getAttribute('aria-expanded'),
      active: active?.textContent?.trim() ?? null,
      options: [...root.querySelectorAll('[role="option"]')].map((o) => o.textContent!.trim()),
      shown: root.querySelector('glass-suggestion-popup')!.matches(':popover-open'),
      value: host.value,
      inner: inner.value,
      focus: root.activeElement?.localName ?? null,
    };
  });
}

/** Records the native events that reach the host into `window.log`. */
async function record() {
  await page.evaluate(() => {
    const log: string[] = [];
    const host = document.querySelector('glass-combo-box') as Combo;
    host.addEventListener('input', (e) => log.push(`input:${(e as InputEvent).inputType ?? ''}`));
    host.addEventListener('change', () => log.push('change'));
    (window as unknown as { log: string[] }).log = log;
  });
}
const events = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

test('renders a combobox input with the list closed; the option children are not drawn', async () => {
  await mount();
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-combo-box')!;
    const inner = host.shadowRoot!.querySelector('input')!;
    return {
      type: inner.type,
      role: inner.getAttribute('role'),
      autocomplete: inner.getAttribute('aria-autocomplete'),
      expanded: inner.getAttribute('aria-expanded'),
      optionBox: host.querySelector('option')!.getBoundingClientRect().height,
      chevronTab: host.shadowRoot!.querySelector('button.chevron')!.getAttribute('tabindex'),
    };
  });
  expect(result).toEqual({ type: 'text', role: 'combobox', autocomplete: 'list', expanded: 'false', optionBox: 0, chevronTab: '-1' });
});

test('is a form control: free text is the value; reset goes back to the default; restore puts the state back', async () => {
  await mount('name="fruit" value="Apple"', FRUIT, (inner) => `<form>${inner}</form>`);
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('fruit'))).toBe('Apple');
  await input().fill('kiwi');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('fruit'))).toBe('kiwi');
  expect((await state()).shown).toBe(false);
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const host = document.querySelector('glass-combo-box') as Combo & { formStateRestoreCallback(s: string, m: string): void };
    await host.updateComplete;
    const reset = { data: new FormData(form).get('fruit'), value: host.value };
    host.formStateRestoreCallback('Cherry', 'restore');
    await host.updateComplete;
    return { reset, restored: new FormData(form).get('fruit'), inner: host.shadowRoot!.querySelector('input')!.value };
  });
  expect(after).toEqual({ reset: { data: 'Apple', value: 'Apple' }, restored: 'Cherry', inner: 'Cherry' });
});

test('required and empty is invalid; a typed text is valid', async () => {
  await mount('required', FRUIT, (inner) => `<form>${inner}</form>`);
  expect(await page.evaluate(() => (document.querySelector('glass-combo-box') as Combo).checkValidity())).toBe(false);
  await input().fill('x');
  expect(await page.evaluate(() => (document.querySelector('glass-combo-box') as Combo).checkValidity())).toBe(true);
});

test('a value set after connect and before the first render is kept', async () => {
  const result = await page.evaluate(async () => {
    window.glassComboBox.defineAll();
    const host = document.createElement('glass-combo-box') as Combo;
    document.body.append(host);
    host.value = 'early';
    await host.updateComplete;
    return { value: host.value, inner: host.shadowRoot!.querySelector('input')!.value };
  });
  expect(result).toEqual({ value: 'early', inner: 'early' });
});

test('ArrowDown on an empty input opens the full list on the first option; focus stays in the input', async () => {
  await mount();
  await input().focus();
  await input().press('ArrowDown');
  expect(await state()).toMatchObject({
    shown: true,
    expanded: 'true',
    active: 'Apple',
    focus: 'input',
    options: ['Apple', 'Apricot', 'Banana split', 'Cherry'],
  });
  await input().press('ArrowDown');
  expect((await state()).active).toBe('Apricot');
  await input().press('ArrowUp');
  expect((await state()).active).toBe('Apple');
});

test('Alt+ArrowDown on an empty input opens the full list without an active option; Alt+ArrowUp closes', async () => {
  await mount();
  await input().press('Alt+ArrowDown');
  expect(await state()).toMatchObject({ shown: true, active: null, options: ['Apple', 'Apricot', 'Banana split', 'Cherry'] });
  await input().press('Alt+ArrowUp');
  expect((await state()).shown).toBe(false);
});

test('Enter accepts the active option: the text is its label, input then change fire once, the list stays closed', async () => {
  await mount('name="fruit"', FRUIT, (inner) => `<form>${inner}</form>`);
  await input().press('ArrowDown');
  await input().press('ArrowDown');
  await record();
  await input().press('Enter');
  expect(await events()).toEqual(['input:insertReplacementText', 'change']);
  expect(await state()).toMatchObject({ shown: false, expanded: 'false', value: 'Apricot', inner: 'Apricot', active: null });
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('fruit'))).toBe('Apricot');
});

test('a click on an option accepts it and keeps the focus in the input', async () => {
  await mount();
  await input().press('ArrowDown');
  await record();
  await page.locator('glass-combo-box [role="option"]', { hasText: 'Cherry' }).click();
  expect(await events()).toEqual(['input:insertReplacementText', 'change']);
  expect(await state()).toMatchObject({ shown: false, value: 'Cherry', focus: 'input' });
});

test('prefix filter: typing narrows the list, case ignored; no match closes it; the text stays free', async () => {
  await mount();
  await input().focus();
  // Typed with real keys: the list opens while the typing goes on, and no typed letter is lost.
  await page.keyboard.type('ap');
  expect(await state()).toMatchObject({ value: 'ap', options: ['Apple', 'Apricot'] });
  await input().pressSequentially('R');
  expect((await state()).options).toEqual(['Apricot']);
  await input().pressSequentially('zz');
  expect(await state()).toMatchObject({ shown: false, value: 'apRzz' });
});

test('filter="none" lists everything whatever is typed', async () => {
  await mount('filter="none"');
  await input().fill('zzz');
  expect(await state()).toMatchObject({ shown: true, options: ['Apple', 'Apricot', 'Banana split', 'Cherry'] });
  expect(await page.evaluate(() => document.querySelector('glass-combo-box')!.shadowRoot!.querySelector('input')!.getAttribute('aria-autocomplete'))).toBe('none');
});

test('Escape closes the list and keeps the text; with the list closed it clears the text and fires input then change', async () => {
  await mount('value="Apr"');
  await input().focus();
  await input().press('ArrowDown');
  await input().press('Escape');
  expect(await state()).toMatchObject({ shown: false, value: 'Apr' });
  await record();
  await input().press('Escape');
  expect(await events()).toEqual(['input:deleteContentBackward', 'change']);
  expect(await state()).toMatchObject({ value: '', inner: '', shown: false });
});

test('Escape on a text with no match clears it and leaves the list closed', async () => {
  await mount();
  await input().focus();
  await input().fill('xyz');
  expect(await state()).toMatchObject({ shown: false });
  await input().press('Escape');
  expect(await state()).toMatchObject({ value: '', inner: '', shown: false });
});

test('Tab closes the list without accepting', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().press('Tab');
  expect(await state()).toMatchObject({ shown: false, value: '' });
});

test('the chevron toggles the list, keeps the focus in the input and is not a Tab stop; it has the toggle-label', async () => {
  await mount();
  expect(await chevron().getAttribute('aria-label')).toBe('Show suggestions');
  await chevron().click();
  expect(await state()).toMatchObject({ shown: true, expanded: 'true', focus: 'input', options: ['Apple', 'Apricot', 'Banana split', 'Cherry'] });
  await chevron().click();
  expect((await state()).shown).toBe(false);
  await input().focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement === null || document.activeElement.localName !== 'glass-combo-box')).toBe(true);
});

test('a press outside closes the list', async () => {
  await mount();
  await input().press('ArrowDown');
  await page.mouse.click(5, 500);
  expect((await state()).shown).toBe(false);
});

test('options added while open update the list', async () => {
  await mount();
  await input().press('ArrowDown');
  await page.evaluate(async () => {
    const host = document.querySelector('glass-combo-box') as Combo;
    host.insertAdjacentHTML('beforeend', '<option>Date</option>');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await host.updateComplete;
  });
  expect((await state()).options).toEqual(['Apple', 'Apricot', 'Banana split', 'Cherry', 'Date']);
});

test('a disabled or read-only combo box never opens, and its chevron is disabled', async () => {
  await mount('disabled value="Apple"');
  await page.evaluate(() => (document.querySelector('glass-combo-box')!.shadowRoot!.querySelector('input') as HTMLInputElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true })));
  expect((await state()).shown).toBe(false);
  await mount('readonly value="Apple"');
  await input().press('ArrowDown');
  expect((await state()).shown).toBe(false);
  expect(await chevron().isDisabled()).toBe(true);
});

test('a disabled chevron looks disabled: dimmed in a read-only field, grey (GrayText) in forced colours', async () => {
  await mount('readonly value="Apple"');
  const opacity = await page.evaluate(() => getComputedStyle(document.querySelector('glass-combo-box')!.shadowRoot!.querySelector('.chevron')!).opacity);
  expect(Number(opacity)).toBeLessThan(1);
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('disabled value="Apple"');
  const colors = await page.evaluate(() => {
    const button = document.querySelector('glass-combo-box')!.shadowRoot!.querySelector('.chevron') as HTMLElement;
    const probe = Object.assign(document.createElement('span'), { style: 'color: GrayText' });
    document.body.append(probe);
    return { chevron: getComputedStyle(button).color, gray: getComputedStyle(probe).color };
  });
  expect(colors.chevron).toBe(colors.gray);
});

test('an app that prevents the default of Escape keeps the text', async () => {
  await mount('value="Apple"');
  await page.evaluate(() => {
    document.querySelector('glass-combo-box')!.addEventListener('keydown', (e) => e.preventDefault(), { capture: true });
  });
  await input().focus();
  await input().press('Escape');
  expect((await state()).inner).toBe('Apple');
});

test('removing placeholder, filter and toggle-label does not crash', async () => {
  await mount('placeholder="Fruit" filter="none"');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(async () => {
    const host = document.querySelector('glass-combo-box') as Combo;
    for (const name of ['placeholder', 'filter', 'toggle-label']) host.removeAttribute(name);
    await host.updateComplete;
  });
  await input().press('ArrowDown');
  expect(errors).toEqual([]);
  expect((await state()).shown).toBe(true);
});

test('the host aria-label names the input and the listbox', async () => {
  await mount();
  await input().press('ArrowDown');
  const names = await page.evaluate(() => {
    const root = document.querySelector('glass-combo-box')!.shadowRoot!;
    return [root.querySelector('input')!.getAttribute('aria-label'), root.querySelector('[role="listbox"]')!.getAttribute('aria-label')];
  });
  expect(names).toEqual(['Fruit', 'Fruit']);
});

test('right-to-left: the chevron sits on the inline-end (the left)', async () => {
  await mount('dir="rtl" value="x"');
  const left = await page.evaluate(() => {
    const root = document.querySelector('glass-combo-box')!.shadowRoot!;
    return root.querySelector('button.chevron')!.getBoundingClientRect().left < root.querySelector('input')!.getBoundingClientRect().left;
  });
  expect(left).toBe(true);
});

test('axe finds nothing on a combo box, closed and open', async () => {
  await mount('', FRUIT, (inner) => `<main><h1>Combo box</h1>${inner}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'combo box test';
  });
  const closed = await new AxeBuilder({ page }).analyze();
  expect(closed.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  await input().press('ArrowDown');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-combo-box')!.shadowRoot!.querySelector('glass-suggestion-popup')!).opacity === '1');
  const open = await new AxeBuilder({ page }).analyze();
  expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
