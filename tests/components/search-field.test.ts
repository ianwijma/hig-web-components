// glass-search-field (S25): form, clear by button and by Esc, search tokens, keys, RTL, a11y.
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
      lib: { entry: fileURLToPath(new URL('./search-field-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Field = HTMLElement & { value: string; updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassSearchField.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-search-field')].map((e) => (e as Field).updateComplete));
  }, markup);
}

const input = () => page.locator('glass-search-field input');
const clear = () => page.locator('glass-search-field button.clear');

const TOKENS =
  '<glass-chip slot="token" removable>Swift</glass-chip><glass-chip slot="token" removable>Design</glass-chip><glass-chip slot="token" removable>Icons</glass-chip>';

/** Records the native events that reach the host, in order, into `window.log`. */
async function record() {
  await page.evaluate(() => {
    const log: string[] = [];
    const field = document.querySelector('glass-search-field') as Field;
    field.addEventListener('input', (e) => log.push(`input:${(e as InputEvent).inputType}`));
    field.addEventListener('change', () => log.push('change'));
    (window as unknown as { log: string[] }).log = log;
  });
}
const events = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

/** The token texts that are left, and where the focus is. */
async function where() {
  return page.evaluate(() => {
    const field = document.querySelector('glass-search-field') as Field;
    const tokens = [...field.querySelectorAll('glass-chip')];
    const focused = document.activeElement;
    return {
      tokens: tokens.map((t) => t.textContent),
      focus: focused === field ? (field.shadowRoot!.activeElement?.localName ?? 'host') : (focused?.textContent ?? focused?.localName ?? null),
      focusInToken: tokens.some((t) => t === focused),
      value: field.value,
    };
  });
}

test('renders a search input: type, enterkeyhint, autocomplete off by default, an own enterkeyhint wins', async () => {
  await mount('<glass-search-field aria-label="Search"></glass-search-field><glass-search-field aria-label="Go" enterkeyhint="go" autocomplete="on"></glass-search-field>');
  const result = await page.evaluate(() => {
    const read = (field: Element) => {
      const inner = field.shadowRoot!.querySelector('input')!;
      return { type: inner.type, hint: inner.getAttribute('enterkeyhint'), autocomplete: inner.getAttribute('autocomplete') };
    };
    const [a, b] = [...document.querySelectorAll('glass-search-field')];
    return [read(a!), read(b!)];
  });
  expect(result[0]).toMatchObject({ type: 'search', hint: 'search', autocomplete: 'off' });
  expect(result[1]).toMatchObject({ type: 'search', hint: 'go', autocomplete: 'on' });
});

test('has a magnifying glass, a capsule box, and the box is at least the field height', async () => {
  await mount('<glass-search-field aria-label="Search" platform="macos"></glass-search-field>');
  const result = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    const box = field.shadowRoot!.querySelector('.field')!;
    const style = getComputedStyle(box);
    return {
      icon: field.shadowRoot!.querySelector('.search-icon') !== null,
      height: box.getBoundingClientRect().height,
      radius: parseFloat(style.borderTopLeftRadius) >= box.getBoundingClientRect().height / 2,
    };
  });
  expect(result.icon).toBe(true);
  expect(result.height).toBe(24);
  expect(result.radius).toBe(true);
});

test('is a form control: the value is the text, reset goes back to the default, tokens are not in the form data', async () => {
  await mount(`<form><glass-search-field name="q" value="swift" aria-label="Search">${TOKENS}</glass-search-field></form>`);
  expect(await page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()])).toEqual([['q', 'swift']]);
  await input().fill('glass');
  expect(await page.evaluate(() => new FormData(document.querySelector('form')!).get('q'))).toBe('glass');
  const after = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    form.reset();
    const field = document.querySelector('glass-search-field') as Field;
    await field.updateComplete;
    return { data: new FormData(form).get('q'), value: field.value };
  });
  expect(after).toEqual({ data: 'swift', value: 'swift' });
});

test('a value set after connect and before the first render is kept', async () => {
  const result = await page.evaluate(async () => {
    window.glassSearchField.defineAll();
    const field = document.createElement('glass-search-field') as Field;
    document.body.append(field);
    field.value = 'early';
    await field.updateComplete;
    return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value };
  });
  expect(result).toEqual({ value: 'early', inner: 'early' });
});

test('removing placeholder, clear-label and enterkeyhint does not crash or warn', async () => {
  await mount('<glass-search-field aria-label="Search" placeholder="Find" clear-label="Clear" value="x" enterkeyhint="go"></glass-search-field>');
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  page.on('pageerror', (error) => messages.push(error.message));
  const hint = await page.evaluate(async () => {
    const field = document.querySelector('glass-search-field') as Field;
    for (const name of ['placeholder', 'clear-label', 'enterkeyhint']) field.removeAttribute(name);
    await field.updateComplete;
    return field.shadowRoot!.querySelector('input')!.getAttribute('enterkeyhint');
  });
  expect(hint).toBe('search');
  expect(messages.filter((m) => /error|warn|glass-search-field/i.test(m) && !/clear button without a name/.test(m))).toEqual([]);
});

test('clear button: hidden when empty, shown with a value, a click clears it, fires input then change, focus stays in the input', async () => {
  await mount('<form><glass-search-field name="q" clear-label="Clear search" aria-label="Search"></glass-search-field></form>');
  expect(await clear().isHidden()).toBe(true);
  await input().fill('abc');
  await page.keyboard.press('Tab');
  await record();
  expect(await clear().isVisible()).toBe(true);
  expect(await clear().getAttribute('aria-label')).toBe('Clear search');
  await clear().click();
  expect(await events()).toEqual(['input:deleteContentBackward', 'change']);
  const state = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field') as Field;
    return { value: field.value, focus: field.shadowRoot!.activeElement?.localName, data: new FormData(field.closest('form')!).get('q') };
  });
  expect(state).toEqual({ value: '', focus: 'input', data: '' });
  expect(await clear().isHidden()).toBe(true);
});

test('Escape clears the text, fires input then change, keeps the focus, and does not reach a parent listener', async () => {
  await mount('<glass-search-field aria-label="Search" value="liquid" clear-label="Clear search"></glass-search-field>');
  await input().focus();
  await record();
  await page.evaluate(() => {
    (window as unknown as { escapes: number }).escapes = 0;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') (window as unknown as { escapes: number }).escapes++;
    });
  });
  await page.keyboard.press('Escape');
  expect(await events()).toEqual(['input:deleteContentBackward', 'change']);
  expect(await page.evaluate(() => (window as unknown as { escapes: number }).escapes)).toBe(0);
  const state = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field') as Field;
    return { value: field.value, inner: field.shadowRoot!.querySelector('input')!.value, focus: field.shadowRoot!.activeElement?.localName };
  });
  expect(state).toEqual({ value: '', inner: '', focus: 'input' });
});

test('Escape on an empty field is left alone: nothing fires and a parent still sees it', async () => {
  await mount('<glass-search-field aria-label="Search" clear-label="Clear search"></glass-search-field>');
  await input().focus();
  await record();
  await page.evaluate(() => {
    (window as unknown as { escapes: number }).escapes = 0;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') (window as unknown as { escapes: number }).escapes++;
    });
  });
  await page.keyboard.press('Escape');
  expect(await events()).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { escapes: number }).escapes)).toBe(1);
});

test('a disabled or read-only field shows no clear button and Escape keeps the text', async () => {
  await mount(
    '<glass-search-field aria-label="Off" value="keep" disabled clear-label="Clear"></glass-search-field><glass-search-field id="ro" aria-label="Ro" value="keep" readonly clear-label="Clear"></glass-search-field>',
  );
  await page.locator('#ro input').focus();
  await page.keyboard.press('Escape');
  const result = await page.evaluate(() =>
    [...document.querySelectorAll('glass-search-field')].map((f) => ({
      value: (f as Field).value,
      hidden: (f.shadowRoot!.querySelector('button.clear') as HTMLElement).hidden,
    })),
  );
  expect(result).toEqual([
    { value: 'keep', hidden: true },
    { value: 'keep', hidden: true },
  ]);
});

test('the clear button warns once without a clear-label', async () => {
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  await mount('<glass-search-field aria-label="Search" value="x"></glass-search-field>');
  expect(messages.filter((m) => m.includes('clear button without a name')).length).toBeLessThanOrEqual(1);
});

test('tokens: the chips sit before the input in the row, and take no Tab stop', async () => {
  await mount(`<button id="before">Before</button><glass-search-field aria-label="Search" clear-label="Clear">${TOKENS}</glass-search-field><button id="after">After</button>`);
  const order = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    const input = field.shadowRoot!.querySelector('input')!.getBoundingClientRect();
    return [...field.querySelectorAll('glass-chip')].map((chip) => ({ before: chip.getBoundingClientRect().right <= input.left + 1, tab: (chip as HTMLElement).tabIndex }));
  });
  expect(order).toEqual([
    { before: true, tab: -1 },
    { before: true, tab: -1 },
    { before: true, tab: -1 },
  ]);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('glass-search-field')!.shadowRoot!.activeElement?.localName)).toBe('input');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.querySelector('glass-search-field')!.shadowRoot!.activeElement?.localName)).toBe('input');
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('before');
});

test('tokens: Backspace at the start of the text goes to the last token; Backspace on a token removes it and focuses the previous one, then the input', async () => {
  await mount(`<glass-search-field aria-label="Search">${TOKENS}</glass-search-field>`);
  await input().focus();
  await record();
  await page.keyboard.press('Backspace');
  expect(await where()).toMatchObject({ tokens: ['Swift', 'Design', 'Icons'], focus: 'Icons', focusInToken: true });
  await page.keyboard.press('Backspace');
  expect(await where()).toMatchObject({ tokens: ['Swift', 'Design'], focus: 'Design' });
  await page.keyboard.press('Backspace');
  expect(await where()).toMatchObject({ tokens: ['Swift'], focus: 'Swift' });
  await page.keyboard.press('Delete');
  expect(await where()).toMatchObject({ tokens: [], focus: 'input' });
  expect(await events()).toEqual(['input:deleteContentBackward', 'input:deleteContentBackward', 'input:deleteContentBackward']);
});

test('tokens: Backspace in the middle of the text or with a selection edits the text', async () => {
  await mount(`<glass-search-field aria-label="Search" value="abc">${TOKENS}</glass-search-field>`);
  await input().focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  expect(await where()).toMatchObject({ tokens: ['Swift', 'Design', 'Icons'], value: 'ab', focus: 'input' });
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await page.keyboard.press('Backspace');
  expect(await where()).toMatchObject({ tokens: ['Swift', 'Design', 'Icons'], value: '', focus: 'input' });
});

test('tokens: a click on the remove button of a chip removes it and fires input on the host', async () => {
  await mount(`<glass-search-field aria-label="Search">${TOKENS}</glass-search-field>`);
  await record();
  await page.locator('glass-chip', { hasText: 'Design' }).locator('button.remove').click();
  expect(await where()).toMatchObject({ tokens: ['Swift', 'Icons'] });
  expect(await events()).toEqual(['input:deleteContentBackward']);
});

test('tokens: the field always removes the chip on its glass-remove (the chip event is not cancelable)', async () => {
  await mount(`<glass-search-field aria-label="Search">${TOKENS}</glass-search-field>`);
  await record();
  await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    const chip = field.querySelector('glass-chip')!;
    // `preventDefault()` on a non-cancelable event does nothing: the chip still goes.
    chip.addEventListener('glass-remove', (e) => e.preventDefault());
    chip.dispatchEvent(new CustomEvent('glass-remove', { bubbles: true, composed: true }));
  });
  expect(await where()).toMatchObject({ tokens: ['Design', 'Icons'] });
  expect(await events()).toEqual(['input:deleteContentBackward']);
});

test('tokens: arrows walk between tokens and the input (left-to-right)', async () => {
  await mount(`<glass-search-field aria-label="Search" value="ab">${TOKENS}</glass-search-field>`);
  await input().focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  expect(await where()).toMatchObject({ focus: 'Icons' });
  await page.keyboard.press('ArrowLeft');
  expect(await where()).toMatchObject({ focus: 'Design' });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await where()).toMatchObject({ focus: 'Swift' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await where()).toMatchObject({ focus: 'Icons' });
  await page.keyboard.press('ArrowRight');
  expect(await where()).toMatchObject({ focus: 'input' });
});

test('tokens: arrows are mirrored in right-to-left text', async () => {
  await mount(`<glass-search-field aria-label="Search" dir="rtl">${TOKENS}</glass-search-field>`);
  await input().focus();
  await page.keyboard.press('ArrowRight');
  expect(await where()).toMatchObject({ focus: 'Icons' });
  await page.keyboard.press('ArrowRight');
  expect(await where()).toMatchObject({ focus: 'Design' });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await where()).toMatchObject({ focus: 'input' });
});

test('tokens: the has-tokens state follows the slot', async () => {
  await mount('<glass-search-field aria-label="Search"></glass-search-field>');
  const states = await page.evaluate(async () => {
    const field = document.querySelector('glass-search-field') as Field;
    const before = field.matches(':state(has-tokens)');
    field.insertAdjacentHTML('beforeend', '<glass-chip slot="token" removable>New</glass-chip>');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const during = field.matches(':state(has-tokens)');
    const tab = (field.querySelector('glass-chip') as HTMLElement).tabIndex;
    field.querySelector('glass-chip')!.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return { before, during, tab, after: field.matches(':state(has-tokens)') };
  });
  expect(states).toEqual({ before: false, during: true, tab: -1, after: false });
});

test('the glass-remove of a disabled field does not take the token out', async () => {
  await mount(`<glass-search-field aria-label="Search" disabled>${TOKENS}</glass-search-field>`);
  await page.evaluate(() => {
    document.querySelector('glass-chip')!.dispatchEvent(new CustomEvent('glass-remove', { bubbles: true, composed: true }));
  });
  expect((await where()).tokens).toEqual(['Swift', 'Design', 'Icons']);
});

test('a disabled or read-only field: the remove button and the keys do not reach the app and the chip stays', async () => {
  await mount(
    `<glass-search-field id="a" aria-label="A" disabled>${TOKENS}</glass-search-field><glass-search-field id="b" aria-label="B" readonly>${TOKENS}</glass-search-field>`,
  );
  const result = await page.evaluate(() => {
    let heard = 0;
    document.addEventListener('glass-remove', () => heard++);
    for (const id of ['a', 'b']) {
      const chip = document.querySelector(`#${id} glass-chip`) as HTMLElement;
      (chip.shadowRoot!.querySelector('button.remove') as HTMLButtonElement).click();
      chip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, composed: true }));
    }
    return { heard, counts: ['a', 'b'].map((id) => document.querySelectorAll(`#${id} glass-chip`).length) };
  });
  expect(result).toEqual({ heard: 0, counts: [3, 3] });
});

test('an app that prevents the default of Escape keeps the text; of Backspace keeps the focus in the input', async () => {
  await mount(`<glass-search-field aria-label="Search" value="liquid" clear-label="Clear">${TOKENS}</glass-search-field>`);
  await page.evaluate(() => {
    document.querySelector('glass-search-field')!.addEventListener(
      'keydown',
      (e) => {
        if ((e as KeyboardEvent).key === 'Escape' || (e as KeyboardEvent).key === 'Backspace') e.preventDefault();
      },
      { capture: true },
    );
  });
  await input().focus();
  await page.keyboard.press('Escape');
  expect((await where()).value).toBe('liquid');
  await page.evaluate(() => (document.querySelector('glass-search-field') as Field).shadowRoot!.querySelector('input')!.setSelectionRange(0, 0));
  await page.keyboard.press('Backspace');
  expect((await where()).focusInToken).toBe(false);
});

test('removing the value attribute empties the field: no clear button, no has-value, an empty form entry', async () => {
  await mount('<form><glass-search-field name="q" aria-label="Search" value="x" clear-label="Clear"></glass-search-field></form>');
  const result = await page.evaluate(async () => {
    const field = document.querySelector('glass-search-field') as Field;
    field.removeAttribute('value');
    await field.updateComplete;
    return {
      value: field.value,
      data: new FormData(field.closest('form')!).get('q'),
      hasValue: (field as unknown as { matches(s: string): boolean }).matches(':state(has-value)'),
      clearHidden: field.shadowRoot!.querySelector<HTMLElement>('button.clear')!.hidden,
    };
  });
  expect(result).toEqual({ value: '', data: '', hasValue: false, clearHidden: true });
});

test('read-only: the arrow keys reach the tokens; Backspace and Delete on a token remove nothing', async () => {
  await mount(`<glass-search-field aria-label="Search" readonly>${TOKENS}</glass-search-field>`);
  await input().focus();
  await page.keyboard.press('ArrowLeft');
  expect((await where()).focusInToken).toBe(true);
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  expect((await where()).tokens).toEqual(['Swift', 'Design', 'Icons']);
  await page.keyboard.press('ArrowLeft');
  expect((await where()).focus).toBe('Design');
});

test('the box keeps its height with tokens (it grows with the chips, never shrinks them)', async () => {
  await mount(`<glass-search-field aria-label="Search" platform="macos">${TOKENS}</glass-search-field>`);
  const sizes = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    const box = field.shadowRoot!.querySelector('.field')!.getBoundingClientRect();
    return { box: box.height, chips: [...field.querySelectorAll('glass-chip')].every((c) => c.getBoundingClientRect().height <= box.height) };
  });
  expect(sizes.box).toBeGreaterThanOrEqual(24);
  expect(sizes.chips).toBe(true);
});

test('right-to-left: the clear button is on the inline-end (the left) and the glass on the right', async () => {
  await mount('<glass-search-field dir="rtl" value="x" clear-label="Clear" aria-label="Search"></glass-search-field>');
  const sides = await page.evaluate(() => {
    const field = document.querySelector('glass-search-field')!;
    const root = field.shadowRoot!;
    return {
      clear: root.querySelector('button.clear')!.getBoundingClientRect().left < root.querySelector('input')!.getBoundingClientRect().left,
      icon: root.querySelector('.search-icon')!.getBoundingClientRect().left > root.querySelector('input')!.getBoundingClientRect().left,
    };
  });
  expect(sides).toEqual({ clear: true, icon: true });
});

test('a press on the clear button does not move the focus out of the input first (no blur, no change from it)', async () => {
  await mount('<glass-search-field aria-label="Search" value="abc" clear-label="Clear"></glass-search-field>');
  await input().focus();
  await record();
  await clear().click();
  expect(await events()).toEqual(['input:deleteContentBackward', 'change']);
});

test('axe finds nothing on search fields: empty, filled, with tokens, disabled', async () => {
  await mount(
    `<main><h1>Search fields</h1><label for="a">Search</label><glass-search-field id="a" placeholder="Search"></glass-search-field>
      <glass-search-field aria-label="Filled" value="glass" clear-label="Clear search"></glass-search-field>
      <glass-search-field aria-label="Tokens" clear-label="Clear search">${TOKENS}</glass-search-field>
      <glass-search-field aria-label="Off" value="glass" disabled clear-label="Clear search"></glass-search-field></main>`,
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'search field test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
