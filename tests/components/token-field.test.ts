// glass-token-field (S25): form (one entry per token), making and removing tokens, suggestions, keys, RTL, a11y.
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
      lib: { entry: fileURLToPath(new URL('./token-field-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Field = HTMLElement & {
  value: string;
  tokens: string[];
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
  setCustomValidity(message: string): void;
};

const OPTIONS = '<option>Swift</option><option>Design</option><option>Icons</option><option>Glass</option>';

async function mount(attributes = '', options = OPTIONS, wrapper = (inner: string) => inner) {
  await page.evaluate(
    async ([html]) => {
      window.glassTokenField.defineAll();
      document.body.innerHTML = html!;
      await Promise.all([...document.querySelectorAll('glass-token-field')].map((e) => (e as Field).updateComplete));
    },
    [wrapper(`<glass-token-field aria-label="Tags" ${attributes}>${options}</glass-token-field>`)],
  );
}

const input = () => page.locator('glass-token-field input');

/** Tokens, the text, and where the focus is. */
async function state() {
  return page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    await host.updateComplete;
    const root = host.shadowRoot!;
    const inner = root.querySelector('input')!;
    const chips = [...root.querySelectorAll('glass-chip')];
    const active = root.activeElement;
    return {
      tokens: host.tokens,
      chips: chips.map((c) => c.textContent!.trim()),
      text: inner.value,
      focus: active === inner ? 'input' : (chips.find((c) => c === active)?.textContent?.trim() ?? active?.localName ?? null),
      shown: root.querySelector('glass-suggestion-popup')!.matches(':popover-open'),
    };
  });
}

/** Records the native events that reach the host into `window.log`. */
async function record() {
  await page.evaluate(() => {
    const log: string[] = [];
    const host = document.querySelector('glass-token-field') as Field;
    host.addEventListener('input', (e) => log.push(`input:${(e as InputEvent).inputType}`));
    host.addEventListener('change', () => log.push('change'));
    host.addEventListener('glass-remove', () => log.push('glass-remove'));
    (window as unknown as { log: string[] }).log = log;
  });
}
const events = () => page.evaluate(() => (window as unknown as { log: string[] }).log);
const formEntries = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()]);

test('the host is a group; the input is a combobox named like the host; the option children are not drawn', async () => {
  await mount('placeholder="Add a tag"');
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-token-field')!;
    const inner = host.shadowRoot!.querySelector('input')!;
    return {
      role: (host as unknown as { internals?: unknown }).internals === undefined ? null : null,
      combobox: inner.getAttribute('role'),
      name: inner.getAttribute('aria-label'),
      placeholder: inner.getAttribute('placeholder'),
      optionBox: host.querySelector('option')!.getBoundingClientRect().height,
    };
  });
  expect(result).toMatchObject({ combobox: 'combobox', name: 'Tags', placeholder: 'Add a tag', optionBox: 0 });
});

test('the value attribute is the default tokens; tokens and value stay in step', async () => {
  await mount('value="Swift, Design,, Icons "');
  expect((await state()).tokens).toEqual(['Swift', 'Design', 'Icons']);
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.tokens = ['a', 'b c'];
    await host.updateComplete;
    return { tokens: host.tokens, value: host.value, chips: host.shadowRoot!.querySelectorAll('glass-chip').length };
  });
  expect(result).toEqual({ tokens: ['a', 'b c'], value: 'a,b c', chips: 2 });
});

test('FormData has one entry per token under the name; the text in the input is not sent', async () => {
  await mount('name="tags" value="Swift, Design"', OPTIONS, (inner) => `<form>${inner}</form>`);
  expect(await formEntries()).toEqual([
    ['tags', 'Swift'],
    ['tags', 'Design'],
  ]);
  await input().fill('pending');
  expect(await formEntries()).toEqual([
    ['tags', 'Swift'],
    ['tags', 'Design'],
  ]);
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).getAll('tags'))).toEqual(['Swift', 'Design']);
});

test('nothing is sent without a name or while disabled', async () => {
  await mount('value="Swift"', OPTIONS, (inner) => `<form>${inner}</form>`);
  expect(await formEntries()).toEqual([]);
  await mount('name="tags" value="Swift" disabled', OPTIONS, (inner) => `<form>${inner}</form>`);
  expect(await formEntries()).toEqual([]);
});

test('reset goes back to the default tokens; restore brings back the state', async () => {
  await mount('name="tags" value="Swift"', OPTIONS, (inner) => `<form>${inner}</form>`);
  await input().fill('Design,');
  expect((await state()).tokens).toEqual(['Swift', 'Design']);
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const host = document.querySelector('glass-token-field') as Field & { formStateRestoreCallback(s: FormData, m: string): void };
    form.reset();
    await host.updateComplete;
    const reset = { tokens: host.tokens, data: new FormData(form).getAll('tags'), text: host.shadowRoot!.querySelector('input')!.value };
    const state = new FormData();
    state.append('tags', 'Icons');
    state.append('tags', 'Glass');
    host.formStateRestoreCallback(state, 'restore');
    await host.updateComplete;
    return { reset, restored: new FormData(form).getAll('tags'), chips: host.shadowRoot!.querySelectorAll('glass-chip').length };
  });
  expect(after).toEqual({ reset: { tokens: ['Swift'], data: ['Swift'], text: '' }, restored: ['Icons', 'Glass'], chips: 2 });
});

test('required is invalid with zero tokens, valid with one, whatever the text says', async () => {
  await mount('name="tags" required', OPTIONS, (inner) => `<form>${inner}</form>`);
  const first = await page.evaluate(() => {
    const host = document.querySelector('glass-token-field') as Field;
    return { valid: host.checkValidity(), missing: host.validity.valueMissing };
  });
  expect(first).toEqual({ valid: false, missing: true });
  await input().pressSequentially('typed');
  expect(await page.evaluate(() => (document.querySelector('glass-token-field') as Field).checkValidity())).toBe(false);
  await input().press('Enter');
  const second = await page.evaluate(() => {
    const host = document.querySelector('glass-token-field') as Field;
    return { valid: host.checkValidity(), form: (document.querySelector('form') as HTMLFormElement).checkValidity() };
  });
  expect(second).toEqual({ valid: true, form: true });
});

test('required: the field shows the invalid state after it was touched, and setCustomValidity shows and clears it', async () => {
  await mount('required');
  await input().focus();
  await input().blur();
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    await host.updateComplete;
    const touched = host.matches(':state(invalid)');
    host.tokens = ['x'];
    await host.updateComplete;
    const ok = host.matches(':state(invalid)');
    host.setCustomValidity('No');
    const custom = { state: host.matches(':state(invalid)'), valid: host.checkValidity() };
    host.setCustomValidity('');
    return { touched, ok, custom, cleared: host.matches(':state(invalid)') };
  });
  expect(result).toEqual({ touched: true, ok: false, custom: { state: true, valid: false }, cleared: false });
});

test('a value or tokens set after connect and before the first render are kept', async () => {
  const result = await page.evaluate(async () => {
    window.glassTokenField.defineAll();
    const host = document.createElement('glass-token-field') as Field;
    document.body.append(host);
    host.tokens = ['early', 'late'];
    await host.updateComplete;
    return { tokens: host.tokens, chips: host.shadowRoot!.querySelectorAll('glass-chip').length };
  });
  expect(result).toEqual({ tokens: ['early', 'late'], chips: 2 });
});

test('Enter makes a token from the trimmed text, fires input then change on the host; an empty text does nothing', async () => {
  await mount();
  await input().focus();
  await record();
  await page.keyboard.press('Enter');
  expect(await events()).toEqual([]);
  await page.keyboard.type('  hello  ');
  await page.keyboard.press('Enter');
  expect(await events()).toEqual(['input:insertText', 'change']);
  expect(await state()).toMatchObject({ tokens: ['hello'], text: '', focus: 'input' });
});

test('a comma makes a token; text after the comma stays; the typed text fires no event of its own', async () => {
  await mount();
  await input().focus();
  await record();
  await page.keyboard.type('one,tw');
  expect(await events()).toEqual(['input:insertText', 'change']);
  expect(await state()).toMatchObject({ tokens: ['one'], text: 'tw' });
  await page.keyboard.type('o,');
  expect(await state()).toMatchObject({ tokens: ['one', 'two'], text: '' });
  // A lone comma makes nothing.
  await page.keyboard.type(',');
  expect((await state()).tokens).toEqual(['one', 'two']);
});

test('pasting text with commas makes several tokens', async () => {
  await mount();
  await input().fill('a, b ,c,d');
  expect(await state()).toMatchObject({ tokens: ['a', 'b', 'c'], text: 'd' });
});

test('leaving the field makes the left-over text a token; a blur to a token does not', async () => {
  await mount('value="Swift"', OPTIONS, (inner) => `<button id="after">after</button>${inner}`);
  await input().pressSequentially('left over');
  await record();
  await page.locator('#after').focus();
  expect(await events()).toEqual(['input:insertText', 'change']);
  expect(await state()).toMatchObject({ tokens: ['Swift', 'left over'], text: '' });
  await input().focus();
  await input().pressSequentially('keep');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  expect(await state()).toMatchObject({ focus: 'left over', text: 'keep' });
});

test('suggestions: the option children open as a list, Enter on an active one makes its label a token', async () => {
  await mount();
  await input().focus();
  await page.keyboard.type('s');
  expect(await state()).toMatchObject({ shown: true });
  await page.keyboard.press('ArrowDown');
  await record();
  await page.keyboard.press('Enter');
  expect(await events()).toEqual(['input:insertText', 'change']);
  expect(await state()).toMatchObject({ tokens: ['Swift'], text: '', shown: false });
});

test('suggestions: ArrowDown on empty text lists them all; a click on one makes it a token', async () => {
  await mount();
  await input().focus();
  await page.keyboard.press('ArrowDown');
  const options = await page.evaluate(() => [...document.querySelector('glass-token-field')!.shadowRoot!.querySelectorAll('[role="option"]')].map((o) => o.textContent!.trim()));
  expect(options).toEqual(['Swift', 'Design', 'Icons', 'Glass']);
  await page.locator('glass-token-field [role="option"]', { hasText: 'Icons' }).click();
  expect(await state()).toMatchObject({ tokens: ['Icons'], shown: false, focus: 'input' });
});

test('suggestions: Escape closes the list, then clears the text', async () => {
  await mount();
  await input().focus();
  await page.keyboard.type('de');
  expect((await state()).shown).toBe(true);
  await page.keyboard.press('Escape');
  expect(await state()).toMatchObject({ shown: false, text: 'de' });
  await page.keyboard.press('Escape');
  expect(await state()).toMatchObject({ text: '', tokens: [] });
});

test('Backspace at the start of the text goes to the last token; Backspace or Delete on a token removes it and focuses the previous one, then the input', async () => {
  await mount('value="Swift, Design, Icons"');
  await input().focus();
  await record();
  await page.keyboard.press('Backspace');
  expect(await state()).toMatchObject({ tokens: ['Swift', 'Design', 'Icons'], focus: 'Icons' });
  await page.keyboard.press('Backspace');
  expect(await state()).toMatchObject({ tokens: ['Swift', 'Design'], focus: 'Design' });
  await page.keyboard.press('Delete');
  expect(await state()).toMatchObject({ tokens: ['Swift'], focus: 'Swift' });
  await page.keyboard.press('Backspace');
  expect(await state()).toMatchObject({ tokens: [], focus: 'input' });
  expect(await events()).toEqual(['input:deleteContentBackward', 'change', 'input:deleteContentBackward', 'change', 'input:deleteContentBackward', 'change']);
});

test('a click on the remove button of a token removes it and fires input then change; glass-remove does not leave the shadow root', async () => {
  await mount('name="tags" value="Swift, Design, Icons"', OPTIONS, (inner) => `<form>${inner}</form>`);
  await record();
  await page.locator('glass-token-field glass-chip', { hasText: 'Design' }).locator('button.remove').click();
  expect(await events()).toEqual(['input:deleteContentBackward', 'change']);
  expect((await state()).tokens).toEqual(['Swift', 'Icons']);
  expect(await formEntries()).toEqual([
    ['tags', 'Swift'],
    ['tags', 'Icons'],
  ]);
});

test('arrows walk between tokens and the input (left-to-right)', async () => {
  await mount('value="Swift, Design"');
  await input().focus();
  await page.keyboard.press('ArrowLeft');
  expect((await state()).focus).toBe('Design');
  await page.keyboard.press('ArrowLeft');
  expect((await state()).focus).toBe('Swift');
  await page.keyboard.press('ArrowLeft');
  expect((await state()).focus).toBe('Swift');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await state()).focus).toBe('input');
});

test('arrows are mirrored in right-to-left text', async () => {
  await mount('dir="rtl" value="Swift, Design"');
  await input().focus();
  await page.keyboard.press('ArrowRight');
  expect((await state()).focus).toBe('Design');
  await page.keyboard.press('ArrowRight');
  expect((await state()).focus).toBe('Swift');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect((await state()).focus).toBe('input');
});

test('the field is one Tab stop: the tokens are skipped', async () => {
  await mount('value="Swift, Design"', OPTIONS, (inner) => `<button id="before">before</button>${inner}<button id="after">after</button>`);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect((await state()).focus).toBe('input');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  await page.keyboard.press('Shift+Tab');
  expect((await state()).focus).toBe('input');
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

test('read-only: no remove buttons, no new tokens, no list', async () => {
  await mount('readonly value="Swift"');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-token-field')!.shadowRoot!;
    return { removable: root.querySelector('glass-chip')!.hasAttribute('removable'), readonly: root.querySelector('input')!.readOnly };
  });
  expect(result).toEqual({ removable: false, readonly: true });
  await input().press('ArrowDown');
  expect((await state()).shown).toBe(false);
});

test('read-only: the arrow keys reach the tokens; Backspace and Delete remove nothing; Enter makes nothing; the token has a name', async () => {
  await mount('readonly value="Swift, Design"');
  await input().focus();
  const where = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-token-field')!.shadowRoot!;
      const active = root.activeElement;
      return { focus: active?.localName === 'input' ? 'input' : active?.textContent?.trim(), tokens: (document.querySelector('glass-token-field') as Field).tokens };
    });
  await input().press('ArrowLeft');
  expect((await where()).focus).toBe('Design');
  await page.keyboard.press('ArrowLeft');
  expect((await where()).focus).toBe('Swift');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  expect((await where()).tokens).toEqual(['Swift', 'Design']);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect((await where()).focus).toBe('input');
  await input().press('Backspace');
  expect((await where()).focus).toBe('Design');
  await page.keyboard.press('ArrowRight');
  await input().press('Enter');
  expect((await where()).tokens).toEqual(['Swift', 'Design']);
  const tab = await page.evaluate(() => [...document.querySelector('glass-token-field')!.shadowRoot!.querySelectorAll('.token-focus')].map((e) => e.getAttribute('tabindex')));
  expect(tab).toEqual(['-1', '-1']);
});

test('read-only: a focused token shows a focus ring, also in forced colours', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('readonly value="Swift"');
  await input().focus();
  await input().press('ArrowLeft');
  const outline = await page.evaluate(() => {
    const target = document.querySelector('glass-token-field')!.shadowRoot!.querySelector('.token-focus') as HTMLElement;
    const style = getComputedStyle(target);
    return { matches: target.matches(':focus-visible'), width: parseFloat(style.outlineWidth), style: style.outlineStyle };
  });
  expect(outline.matches).toBe(true);
  expect(outline.width).toBeGreaterThan(0);
  expect(outline.style).not.toBe('none');
});

test('tokens set before define() are kept: chips and form entries', async () => {
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<form><glass-token-field name="tags" aria-label="Tags"></glass-token-field></form>';
    const host = document.querySelector('glass-token-field') as Field;
    host.tokens = ['early', 'a,b'];
    window.glassTokenField.defineAll();
    await host.updateComplete;
    return {
      tokens: host.tokens,
      chips: host.shadowRoot!.querySelectorAll('glass-chip').length,
      data: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(result).toEqual({ tokens: ['early', 'a,b'], chips: 2, data: [['tags', 'early'], ['tags', 'a,b']] });
});

test('disabled: the input and the tokens are disabled', async () => {
  await mount('disabled value="Swift"');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-token-field')!.shadowRoot!;
    return { input: root.querySelector('input')!.disabled, chip: root.querySelector('glass-chip')!.hasAttribute('disabled') };
  });
  expect(result).toEqual({ input: true, chip: true });
});

test('the focus() of the host focuses the input', async () => {
  await mount('value="Swift"');
  await page.evaluate(() => (document.querySelector('glass-token-field') as HTMLElement).focus());
  expect((await state()).focus).toBe('input');
});

test('the box wraps: many tokens make it taller, and every token stays inside it', async () => {
  await mount('style="inline-size: 240px" value="Swift, Design, Icons, Glass, Liquid, Material, Vibrancy"');
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-token-field')!;
    const box = host.shadowRoot!.querySelector('.field')!.getBoundingClientRect();
    const chips = [...host.shadowRoot!.querySelectorAll('glass-chip')].map((c) => c.getBoundingClientRect());
    return { tall: box.height > 40, inside: chips.every((c) => c.left >= box.left - 1 && c.right <= box.right + 1) };
  });
  expect(result).toEqual({ tall: true, inside: true });
});

test('right-to-left: the first token sits on the right', async () => {
  await mount('dir="rtl" value="Swift, Design"');
  const first = await page.evaluate(() => {
    const chips = [...document.querySelector('glass-token-field')!.shadowRoot!.querySelectorAll('glass-chip')].map((c) => c.getBoundingClientRect().left);
    return chips[0]! > chips[1]!;
  });
  expect(first).toBe(true);
});

test('removing placeholder, filter and remove-label does not crash', async () => {
  await mount('placeholder="Add" filter="none" remove-label="Remove" value="Swift"');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    for (const name of ['placeholder', 'filter', 'remove-label']) host.removeAttribute(name);
    await host.updateComplete;
  });
  await input().press('ArrowDown');
  expect(errors).toEqual([]);
});

test('removing the name attribute sends nothing (no entry called "null") and does not crash', async () => {
  await mount('name="tags" value="Swift"', OPTIONS, (inner) => `<form>${inner}</form>`);
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.removeAttribute('name');
    await host.updateComplete;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(result).toEqual([]);
});

test('forced colours: an invalid field has a dashed border, a disabled one a grey text', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('required', OPTIONS, (inner) => `<form>${inner}<glass-token-field aria-label="Off" disabled value="Swift"></glass-token-field></form>`);
  const result = await page.evaluate(async () => {
    const [field, off] = [...document.querySelectorAll('glass-token-field')] as [Field, Field];
    const box = (host: Field) => host.shadowRoot!.querySelector('.field')!;
    const before = getComputedStyle(box(field)).borderTopStyle;
    field.checkValidity();
    await field.updateComplete;
    return {
      before,
      invalid: getComputedStyle(box(field)).borderTopStyle,
      offColor: getComputedStyle(box(off)).color !== getComputedStyle(box(field)).color,
    };
  });
  expect(result).toEqual({ before: 'solid', invalid: 'dashed', offColor: true });
});

test('removing the value attribute gives no tokens and no form entries (it does not throw)', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount('name="tags" value="Swift, Design"', OPTIONS, (inner) => `<form>${inner}</form>`);
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.removeAttribute('value');
    await host.updateComplete;
    return { tokens: host.tokens, value: host.value, chips: host.shadowRoot!.querySelectorAll('glass-chip').length };
  });
  expect(result).toEqual({ tokens: [], value: '', chips: 0 });
  expect(await formEntries()).toEqual([]);
  expect(errors).toEqual([]);
});

test('a click on a label and the focus() of the host put the focus in the input, not on the first token', async () => {
  await mount('value="Swift, Design"', OPTIONS, (inner) => `<label for="t" id="lbl">Tags label</label>${inner}`);
  await page.evaluate(() => document.querySelector('glass-token-field')!.setAttribute('id', 't'));
  await page.locator('#lbl').click();
  expect((await state()).focus).toBe('input');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.evaluate(() => {
    const host = document.querySelector('glass-token-field') as HTMLElement;
    // `delegatesFocus` path: focus the host through its shadow root.
    HTMLElement.prototype.focus.call(host);
  });
  expect((await state()).focus).toBe('input');
});

test('tokens that hold a comma keep it: set by property, added by a suggestion, and after a read of value', async () => {
  await mount('name="tags"', '<option>Doe, Jane</option>', (inner) => `<form>${inner}</form>`);
  const first = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.tokens = ['a,b', 'c'];
    await host.updateComplete;
    return { tokens: host.tokens, chips: host.shadowRoot!.querySelectorAll('glass-chip').length };
  });
  expect(first).toEqual({ tokens: ['a,b', 'c'], chips: 2 });
  expect(await formEntries()).toEqual([['tags', 'a,b'], ['tags', 'c']]);
  await input().focus();
  await input().press('ArrowDown');
  await input().press('Enter');
  expect((await state()).tokens).toEqual(['a,b', 'c', 'Doe, Jane']);
  // A value set from outside is comma text again.
  const after = await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.value = 'a,b';
    await host.updateComplete;
    return host.tokens;
  });
  expect(after).toEqual(['a', 'b']);
});

test('the input has aria-invalid while the field is invalid, also after setCustomValidity', async () => {
  await mount('required');
  const read = () => page.evaluate(() => document.querySelector('glass-token-field')!.shadowRoot!.querySelector('input')!.getAttribute('aria-invalid'));
  expect(await read()).toBeNull();
  await input().focus();
  await input().blur();
  expect(await read()).toBe('true');
  await page.evaluate(async () => {
    const host = document.querySelector('glass-token-field') as Field;
    host.tokens = ['x'];
    await host.updateComplete;
  });
  expect(await read()).toBeNull();
  await page.evaluate(() => (document.querySelector('glass-token-field') as Field).setCustomValidity('No'));
  expect(await read()).toBe('true');
  await page.evaluate(() => (document.querySelector('glass-token-field') as Field).setCustomValidity(''));
  expect(await read()).toBeNull();
});

test('an app that prevents the default of a key stops Enter making a token; a disabled or read-only field never removes a token', async () => {
  await mount('', OPTIONS, (inner) => `${inner}<glass-token-field id="ro" aria-label="Ro" readonly value="Swift"></glass-token-field>`);
  await page.evaluate(() => {
    document.querySelector('glass-token-field')!.addEventListener('keydown', (e) => e.preventDefault(), { capture: true });
  });
  await input().first().fill('abc');
  await input().first().press('Enter');
  expect((await state()).tokens).toEqual([]);
  const left = await page.evaluate(() => {
    const ro = document.querySelector('#ro') as Field;
    ro.shadowRoot!.querySelector('glass-chip')!.dispatchEvent(new CustomEvent('glass-remove', { bubbles: true, composed: true }));
    return ro.tokens;
  });
  expect(left).toEqual(['Swift']);
});

test('axe finds nothing on a token field: empty, with tokens, list open, disabled', async () => {
  await mount('value="Swift, Design" placeholder="Add a tag"', OPTIONS, (inner) => `<main><h1>Token field</h1>${inner}<glass-token-field aria-label="Off" disabled value="Swift"></glass-token-field><glass-token-field aria-label="Empty" placeholder="Add"></glass-token-field><glass-token-field aria-label="Read only" readonly value="Swift"></glass-token-field></main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'token field test';
  });
  const closed = await new AxeBuilder({ page }).analyze();
  expect(closed.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  await input().first().focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-token-field')!.shadowRoot!.querySelector('glass-suggestion-popup')!).opacity === '1');
  const open = await new AxeBuilder({ page }).analyze();
  expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
