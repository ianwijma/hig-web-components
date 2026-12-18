// SuggestionListController (S25): the editable combobox keys, aria-activedescendant, the filter and the options source.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassSuggestionTest } from './suggestion-list-fixture';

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
      lib: { entry: fileURLToPath(new URL('./suggestion-list-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

const FRUIT = `
  <option>Apple</option>
  <option value="apricot-value">Apricot</option>
  <option label="Banana split">Banana</option>
  <option disabled>Blueberry</option>
  <option>Cherry</option>`;

/** Mounts one field with the given attributes and options, and waits for the first render. */
async function mount(attributes = '', options = FRUIT) {
  await page.evaluate(
    async ([attrs, children]) => {
      window.glassSuggestion.defineAll();
      document.body.innerHTML = `<glass-suggestion-test ${attrs}>${children}</glass-suggestion-test>`;
      await (document.querySelector('glass-suggestion-test') as GlassSuggestionTest).updateComplete;
    },
    [attributes, options] as const,
  );
}

const input = () => page.locator('glass-suggestion-test input');

/** What the input and the list say now. */
async function state() {
  return page.evaluate(async () => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    await host.updateComplete;
    const inner = host.shadowRoot!.querySelector('input')!;
    const popup = host.shadowRoot!.querySelector('glass-suggestion-popup')!;
    const active = (inner as HTMLInputElement & { ariaActiveDescendantElement: Element | null }).ariaActiveDescendantElement;
    return {
      role: inner.getAttribute('role'),
      autocomplete: inner.getAttribute('aria-autocomplete'),
      expanded: inner.getAttribute('aria-expanded'),
      controls: (inner as HTMLInputElement & { ariaControlsElements: readonly Element[] | null }).ariaControlsElements?.[0]?.getAttribute('role') ?? null,
      active: active?.textContent?.trim() ?? null,
      activeIsOption: active?.getAttribute('role') ?? null,
      options: [...host.shadowRoot!.querySelectorAll('[role="option"]')].map((o) => o.textContent!.trim()),
      selected: [...host.shadowRoot!.querySelectorAll('[role="option"][aria-selected="true"]')].map((o) => o.textContent!.trim()),
      shown: popup.matches(':popover-open'),
      value: inner.value,
      log: host.log,
      focused: host.shadowRoot!.activeElement === inner,
    };
  });
}

test('the input is a combobox with the list closed: role, aria-autocomplete, aria-expanded false, controls the listbox', async () => {
  await mount();
  const s = await state();
  expect(s.role).toBe('combobox');
  expect(s.autocomplete).toBe('list');
  expect(s.expanded).toBe('false');
  expect(s.controls).toBe('listbox');
  expect(s.active).toBeNull();
  expect(s.shown).toBe(false);
});

test('reads the option children: label attribute or text, disabled skipped; value attribute or label', async () => {
  await mount();
  await input().press('ArrowDown');
  const s = await state();
  expect(s.options).toEqual(['Apple', 'Apricot', 'Banana split', 'Cherry']);
  await input().press('ArrowDown');
  await input().press('ArrowDown');
  await input().press('Enter');
  const after = await state();
  expect(after.log).toEqual(['accept:Banana split']);
  expect(after.value).toBe('Banana split');
});

test('ArrowDown opens on the first option and then moves to the next; ArrowUp moves back; focus stays on the input', async () => {
  await mount();
  await input().focus();
  await input().press('ArrowDown');
  let s = await state();
  expect(s).toMatchObject({ expanded: 'true', shown: true, active: 'Apple', activeIsOption: 'option', selected: ['Apple'], focused: true });
  await input().press('ArrowDown');
  s = await state();
  expect(s.active).toBe('Apricot');
  expect(s.selected).toEqual(['Apricot']);
  await input().press('ArrowUp');
  expect((await state()).active).toBe('Apple');
  // At the ends it stays.
  await input().press('ArrowUp');
  expect((await state()).active).toBe('Apple');
  for (let i = 0; i < 6; i++) await input().press('ArrowDown');
  expect((await state()).active).toBe('Cherry');
});

test('an input method composing text does not open or filter the list until the composition ends', async () => {
  await mount();
  await input().focus();
  const during = await page.evaluate(() => {
    const inner = document.querySelector('glass-suggestion-test')!.shadowRoot!.querySelector('input')!;
    inner.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true }));
    inner.value = 'ap';
    inner.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', isComposing: true, bubbles: true, composed: true }));
    return document.querySelector('glass-suggestion-test')!.shadowRoot!.querySelector('glass-suggestion-popup')!.matches(':popover-open');
  });
  expect(during).toBe(false);
  await page.evaluate(() => {
    const inner = document.querySelector('glass-suggestion-test')!.shadowRoot!.querySelector('input')!;
    inner.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true }));
  });
  expect(await state()).toMatchObject({ shown: true, options: ['Apple', 'Apricot'] });
});

test('ArrowUp opens on the last option', async () => {
  await mount();
  await input().press('ArrowUp');
  expect(await state()).toMatchObject({ expanded: 'true', active: 'Cherry' });
});

test('Alt+ArrowDown opens without an active option; Alt+ArrowUp closes', async () => {
  await mount();
  await input().press('Alt+ArrowDown');
  expect(await state()).toMatchObject({ expanded: 'true', shown: true, active: null });
  await input().press('Alt+ArrowUp');
  expect(await state()).toMatchObject({ expanded: 'false', shown: false });
});

test('Enter accepts the active option and closes; the host gets accept once', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().press('ArrowDown');
  await input().press('Enter');
  const s = await state();
  expect(s).toMatchObject({ expanded: 'false', shown: false, value: 'Apricot', active: null });
  expect(s.log).toEqual(['accept:apricot-value']);
});

test('Enter without an active option does nothing to the list and is not consumed', async () => {
  await mount();
  const result = await page.evaluate(async () => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    const inner = host.shadowRoot!.querySelector('input')!;
    inner.focus();
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, composed: true });
    inner.dispatchEvent(event);
    return { prevented: event.defaultPrevented, log: host.log };
  });
  expect(result).toEqual({ prevented: false, log: [] });
});

test('Escape closes an open list and keeps the text; with the list closed it asks the host to clear', async () => {
  await mount();
  await input().fill('ap');
  expect((await state()).shown).toBe(true);
  await input().press('Escape');
  let s = await state();
  expect(s).toMatchObject({ shown: false, expanded: 'false', value: 'ap', log: [] });
  await input().press('Escape');
  s = await state();
  expect(s).toMatchObject({ value: '', log: ['clear'] });
});

test('Tab closes the list without accepting', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().press('ArrowDown');
  await input().press('Tab');
  const s = await state();
  expect(s).toMatchObject({ shown: false, expanded: 'false', value: '', log: [] });
});

test('Home and End stay in the text: the list does not move and the keys are not consumed', async () => {
  await mount();
  await input().press('ArrowDown');
  const result = await page.evaluate(() => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    const inner = host.shadowRoot!.querySelector('input')!;
    return ['Home', 'End'].map((key) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true });
      inner.dispatchEvent(event);
      return event.defaultPrevented;
    });
  });
  expect(result).toEqual([false, false]);
  expect((await state()).active).toBe('Apple');
});

test('typing opens the list with the prefix matches (case and accents ignored) and clears the active option', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().pressSequentially('A');
  let s = await state();
  expect(s).toMatchObject({ shown: true, active: null, options: ['Apple', 'Apricot'] });
  await input().pressSequentially('PR');
  s = await state();
  expect(s.options).toEqual(['Apricot']);
  await input().pressSequentially('x');
  s = await state();
  expect(s).toMatchObject({ shown: false, expanded: 'false' });
  // An empty text matches every option: only a text with no match closes the list.
  await input().fill('');
  expect((await state()).options).toEqual(['Apple', 'Apricot', 'Banana split', 'Cherry']);
  expect((await state()).shown).toBe(true);
});

test('ArrowDown and Alt+ArrowDown on an empty input open the full list', async () => {
  await mount();
  await input().press('Alt+ArrowDown');
  expect(await state()).toMatchObject({ shown: true, active: null, options: ['Apple', 'Apricot', 'Banana split', 'Cherry'] });
  await input().press('Escape');
  await input().press('ArrowDown');
  expect(await state()).toMatchObject({ shown: true, active: 'Apple' });
});

test('a prefix is not a substring: "pple" matches nothing', async () => {
  await mount();
  await input().fill('pple');
  expect(await state()).toMatchObject({ shown: false, options: [] });
});

test('filter="none" lists everything while typing and sets aria-autocomplete none', async () => {
  await mount('filter="none"');
  expect((await state()).autocomplete).toBe('none');
  await input().fill('zzz');
  const s = await state();
  expect(s).toMatchObject({ shown: true, options: ['Apple', 'Apricot', 'Banana split', 'Cherry'] });
});

test('options added, changed and removed while open update the list', async () => {
  await mount();
  await input().press('ArrowDown');
  await page.evaluate(async () => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    host.insertAdjacentHTML('beforeend', '<option>Date</option>');
    host.querySelector('option')!.textContent = 'Avocado';
    await new Promise((resolve) => setTimeout(resolve, 0));
    await host.updateComplete;
  });
  expect((await state()).options).toEqual(['Avocado', 'Apricot', 'Banana split', 'Cherry', 'Date']);
  await page.evaluate(async () => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    for (const option of [...host.querySelectorAll('option')]) option.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await host.updateComplete;
  });
  expect(await state()).toMatchObject({ options: [], shown: false, expanded: 'false' });
});

test('a click on an option accepts it and keeps the focus in the input', async () => {
  await mount();
  await input().press('ArrowDown');
  await page.locator('glass-suggestion-test [role="option"]', { hasText: 'Cherry' }).click();
  const s = await state();
  expect(s).toMatchObject({ shown: false, value: 'Cherry', log: ['accept:Cherry'], focused: true });
});

test('a press outside closes the list; a press in the input does not', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().click();
  expect((await state()).shown).toBe(true);
  await page.mouse.click(5, 400);
  expect((await state()).shown).toBe(false);
});

test('losing the focus closes the list', async () => {
  await mount();
  await input().press('ArrowDown');
  await input().blur();
  expect((await state()).shown).toBe(false);
});

test('a disabled host keeps the list closed and ignores the keys', async () => {
  await mount('off');
  await input().press('ArrowDown');
  await input().fill('a');
  expect(await state()).toMatchObject({ shown: false, expanded: 'false', active: null });
});

test('turning the list off while open closes it', async () => {
  await mount();
  await input().press('ArrowDown');
  await page.evaluate(async () => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    host.off = true;
    await host.updateComplete;
  });
  expect((await state()).shown).toBe(false);
});

test('the listbox has the name of the input', async () => {
  await mount();
  const name = await page.evaluate(() => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    return host.shadowRoot!.querySelector('[role="listbox"]')!.getAttribute('aria-label');
  });
  expect(name).toBe('Fruit');
});

test('the popup is a popover next to the input, as wide as the input at least, never a sheet', async () => {
  await page.setViewportSize({ width: 360, height: 640 });
  await mount();
  await input().press('ArrowDown');
  const box = await page.evaluate(() => {
    const host = document.querySelector('glass-suggestion-test') as GlassSuggestionTest;
    const popup = host.shadowRoot!.querySelector('glass-suggestion-popup')!.getBoundingClientRect();
    const field = host.shadowRoot!.querySelector('input')!.getBoundingClientRect();
    return {
      presentation: host.shadowRoot!.querySelector('glass-suggestion-popup')!.getAttribute('data-glass-presentation'),
      below: popup.top >= field.bottom - 1,
      // The layout width: the open motion scales the box, so the bounding box is smaller while it runs.
      wide: (host.shadowRoot!.querySelector('glass-suggestion-popup') as HTMLElement).offsetWidth >= field.width - 1,
      narrow: popup.width < 360,
    };
  });
  expect(box).toEqual({ presentation: 'popover', below: true, wide: true, narrow: true });
});

test('removing the host while open leaves nothing behind: a later press on the document does not throw', async () => {
  await mount();
  await input().press('ArrowDown');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(() => document.querySelector('glass-suggestion-test')!.remove());
  await page.mouse.click(5, 400);
  await page.keyboard.press('ArrowDown');
  expect(errors).toEqual([]);
});

test('has no axe violations, closed and open', async () => {
  await mount('', FRUIT);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'suggestion list test';
    document.body.innerHTML = `<main><h1>Suggestions</h1>${document.body.innerHTML}</main>`;
  });
  await state();
  const closed = await new AxeBuilder({ page }).analyze();
  expect(closed.violations.map((v) => v.id)).toEqual([]);
  await input().press('ArrowDown');
  // Axe reads colours: wait for the open fade to end.
  await page.waitForFunction(() => {
    const host = document.querySelector('glass-suggestion-test')!;
    return getComputedStyle(host.shadowRoot!.querySelector('glass-suggestion-popup')!).opacity === '1';
  });
  const open = await new AxeBuilder({ page }).analyze();
  expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html + n.any.map((a) => a.message).join()).join(' | ')}`)).toEqual([]);
});
