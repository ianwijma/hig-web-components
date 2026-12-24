// glass-command-palette (S31, C4-21): search, keyboard, running a command, shortcut, focus, place, settings, renderers, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassCommandPalette, GlassListRow } from '../../packages/core/src/index';
import { forceCoarsePointer } from './coarse-pointer';

setDefaultTimeout(30_000);

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';
const DESKTOP: BrowserContextOptions = { viewport: { width: 1000, height: 800 } };
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };

let browser: Browser;
let context: BrowserContext | undefined;
let page: Page;
let code: string;
let errors: string[] = [];
let warnings: string[] = [];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./command-palette-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(engineName === 'chromium' ? { args: ['--disable-gpu-rasterization'] } : {});
});
afterAll(async () => {
  await browser?.close();
});

async function openPage(options: BrowserContextOptions = DESKTOP): Promise<void> {
  await context?.close();
  context = await browser.newContext(options);
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  errors = [];
  warnings = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning' && !message.text().startsWith('Lit is in dev mode')) warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}
beforeEach(() => openPage());
afterEach(async () => {
  expect(errors).toEqual([]);
  await context?.close();
  context = undefined;
});

const ROWS = `
  <glass-list-section><span slot="header">File</span>
    <glass-list-row value="new" keywords="create add">New document<glass-kbd slot="trailing" keys="mod+n"></glass-kbd></glass-list-row>
    <glass-list-row value="open">Open…<span slot="subtitle">From this device</span></glass-list-row>
    <glass-list-row value="print" disabled>Print</glass-list-row>
  </glass-list-section>
  <glass-list-section><span slot="header">View</span>
    <glass-list-row value="zoom">Zoom in</glass-list-row>
    <glass-list-row>Résumé mode</glass-list-row>
  </glass-list-section>`;

const markup = (attributes = '', rows = ROWS): string =>
  `<button id="opener" type="button" commandfor="p" command="--show">Commands</button><input id="text">
   <glass-command-palette id="p" aria-label="Commands" ${attributes}>${rows}</glass-command-palette>`;

/** Puts markup on the page and logs the events of the palette and the clicks that rows get. */
async function mount(html = markup()): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassPalette.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    const palette = document.getElementById('p') as GlassCommandPalette;
    for (const name of ['cancel', 'close', 'input', 'change']) {
      palette.addEventListener(name, () => log.push(name === 'close' ? `close:${palette.returnValue}` : name === 'input' ? `input:${palette.query}` : name));
    }
    for (const row of palette.querySelectorAll<GlassListRow>('glass-list-row')) row.addEventListener('click', () => log.push(`click:${row.itemValue}`));
    await palette.updateComplete;
  }, html);
}

const log = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]);
const call = <T>(fn: (el: GlassCommandPalette) => T): Promise<Awaited<T>> => page.evaluate(`(${fn.toString()})(document.getElementById('p'))`) as Promise<Awaited<T>>;

async function opened(): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.getElementById('p') as GlassCommandPalette;
    const dialog = el.shadowRoot!.querySelector('dialog')!;
    return el.open && dialog.open && getComputedStyle(dialog).opacity === '1' && dialog.getAnimations().length === 0;
  });
}
async function show(): Promise<void> {
  await page.click('#opener');
  await opened();
}
async function closed(): Promise<string> {
  await page.waitForFunction(() => {
    const el = document.getElementById('p') as GlassCommandPalette;
    return !el.open && !el.shadowRoot!.querySelector('dialog')!.open;
  });
  return call((el) => el.returnValue);
}
/** The native input: its combobox state, and the row that `aria-activedescendant` names. */
const combobox = (): Promise<{ role: string | null; expanded: string | null; active: string | null; controls: string | null; label: string | null; focused: boolean }> =>
  page.evaluate(() => {
    const el = document.getElementById('p') as GlassCommandPalette;
    const field = el.shadowRoot!.querySelector('glass-search-field')!;
    const input = field.shadowRoot!.querySelector('input')! as HTMLInputElement & { ariaActiveDescendantElement: GlassListRow | null; ariaControlsElements: Element[] | null };
    return {
      role: input.getAttribute('role'),
      expanded: input.getAttribute('aria-expanded'),
      active: input.ariaActiveDescendantElement?.itemValue ?? null,
      controls: input.ariaControlsElements?.[0]?.getAttribute('role') ?? null,
      label: input.getAttribute('aria-label'),
      focused: field.shadowRoot!.activeElement === input,
    };
  });
/** The values of the rows that are drawn, and the one that is highlighted. */
const shown = (): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<GlassListRow>('glass-list-row')].filter((row) => row.getClientRects().length > 0).map((row) => row.itemValue));
const headers = (): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll('[slot="header"]')].filter((header) => header.getClientRects().length > 0).map((header) => header.textContent!));
const active = async (): Promise<string | null> => (await combobox()).active;
/** Types and waits until the palette has filtered. */
async function type(text: string): Promise<void> {
  await page.keyboard.type(text);
  await call((el) => el.updateComplete.then(() => new Promise((resolve) => requestAnimationFrame(resolve))));
}

// Open, close, focus

test('a button opens it: modal, the focus is in the search field, all commands show and the first one is active', async () => {
  await mount();
  await show();
  expect(await call((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
  expect(await combobox()).toEqual({ role: 'combobox', expanded: 'true', active: 'new', controls: 'listbox', label: 'Commands', focused: true });
  expect(await shown()).toEqual(['new', 'open', 'print', 'zoom', 'Résumé mode']);
  expect(await headers()).toEqual(['File', 'View']);
});

test('Esc closes it with an empty returnValue, and the focus goes back to the opener', async () => {
  await mount();
  await page.focus('#opener');
  await page.keyboard.press('Enter');
  await opened();
  await page.keyboard.press('Escape');
  expect(await closed()).toBe('');
  expect(await log()).toEqual(['cancel', 'close:']);
  await page.waitForFunction(() => document.activeElement?.id === 'opener');
});

test('Esc clears the text first, then closes; the query is empty at the next open', async () => {
  await mount();
  await show();
  await type('zoom');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (document.getElementById('p') as GlassCommandPalette).query === '');
  expect(await call((el) => el.open)).toBe(true);
  await type('open');
  await call((el) => el.close());
  await closed();
  await show();
  expect(await call((el) => el.query)).toBe('');
  expect((await shown()).length).toBe(5);
});

test('a click on the page behind closes it, closedby="none" keeps it; a prevented cancel keeps it', async () => {
  await mount();
  await show();
  await page.mouse.click(20, 780);
  expect(await closed()).toBe('');
  await mount(markup('closedby="none"'));
  await show();
  await page.mouse.click(20, 780);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect(await call((el) => el.open)).toBe(true);
  await mount();
  await show();
  await call((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  expect(await call((el) => el.open)).toBe(true);
});

// Search

test('typing filters on every word, in the title, the subtitle, the keywords and the header; the input event is native', async () => {
  await mount();
  await show();
  await type('zoo');
  expect(await shown()).toEqual(['zoom']);
  expect(await headers()).toEqual(['View']);
  expect(await active()).toBe('zoom');
  expect(await log()).toEqual(['input:z', 'input:zo', 'input:zoo']);
  for (const [query, result] of [
    ['device', ['open']],
    ['CREATE', ['new']],
    ['document new', ['new']],
    ['view', ['zoom', 'Résumé mode']],
    ['resume', ['Résumé mode']],
    ['   ', ['new', 'open', 'print', 'zoom', 'Résumé mode']],
  ] as const) {
    await page.evaluate(async (q) => {
      const el = document.getElementById('p') as GlassCommandPalette;
      el.query = q;
      await el.updateComplete;
    }, query);
    expect(await shown()).toEqual([...result]);
  }
});

test('the result is announced in the dialog when the typing pauses: the count, or that there is none, and never twice in a row', async () => {
  await mount();
  await show();
  await call((el) => {
    // Every text the live region gets, wherever the announcer puts it.
    const said: string[] = [];
    (window as unknown as { __said: string[] }).__said = said;
    new MutationObserver((records) => {
      for (const { target, addedNodes } of records) {
        if (target instanceof Element && target.matches('dialog > [data-glass-announcer="polite"]')) for (const node of addedNodes) said.push(node.textContent!);
      }
    }).observe(el.shadowRoot!, { childList: true, subtree: true, characterData: true });
  });
  const said = (): Promise<string[]> => page.evaluate(() => (window as unknown as { __said: string[] }).__said);
  const pause = (): Promise<void> => page.waitForTimeout(900);
  await type('zo');
  await pause();
  expect(await said()).toEqual(['Results: 1']);
  await type('om');
  await pause();
  expect(await said()).toEqual(['Results: 1']);
  await type('xy');
  await pause();
  expect(await said()).toEqual(['Results: 1', 'No results']);
  await page.keyboard.press('Escape');
  await call((el) => {
    el.countLabel = '{count} gevonden';
    el.insertAdjacentHTML('beforeend', '<b slot="empty">Nothing here</b>');
  });
  await type('view');
  await pause();
  await type('q');
  await pause();
  expect((await said()).slice(2)).toEqual(['2 gevonden', 'Nothing here']);
  // Nothing is said about a search that was closed.
  await page.keyboard.press('Backspace');
  await call((el) => el.close());
  await pause();
  expect((await said()).length).toBe(4);
});

test('no match: the list goes, "No results" shows, Enter does nothing; empty-label and the empty slot replace it', async () => {
  await mount();
  await show();
  await type('xyz');
  expect(await shown()).toEqual([]);
  expect(await combobox()).toMatchObject({ expanded: 'false', active: null });
  const status = (): Promise<string> => call((el) => el.shadowRoot!.querySelector<HTMLElement>('.empty')!.innerText.trim());
  expect(await status()).toBe('No results');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  expect(await call((el) => el.open)).toBe(true);
  await call((el) => {
    el.emptyLabel = 'Niets gevonden';
    return el.updateComplete;
  });
  expect(await status()).toBe('Niets gevonden');
  await call((el) => el.insertAdjacentHTML('beforeend', '<b slot="empty" id="own">Nothing here</b>'));
  expect(await page.evaluate(() => document.getElementById('own')!.getClientRects().length)).toBe(1);
});

test('filter="none" shows what the app puts in; new rows make the first one active, a moved highlight stays', async () => {
  await mount(markup('filter="none"', '<glass-list-row value="a">Alpha</glass-list-row><glass-list-row value="b">Beta</glass-list-row>'));
  await show();
  await type('zzz');
  expect(await shown()).toEqual(['a', 'b']);
  await call((el) => el.insertAdjacentHTML('afterbegin', '<glass-list-row value="top">Top hit</glass-list-row>'));
  await page.waitForFunction(() => document.querySelector('[value="top"]')!.getAttribute('aria-selected') === 'true');
  expect(await active()).toBe('top');
  await page.keyboard.press('ArrowDown');
  await call((el) => el.insertAdjacentHTML('afterbegin', '<glass-list-row value="later">Later</glass-list-row>'));
  await page.waitForTimeout(50);
  expect(await active()).toBe('a');
  await call((el) => el.querySelector('[value="a"]')!.remove());
  await page.waitForFunction(() => document.querySelector('[value="later"]')!.getAttribute('aria-selected') === 'true');
  expect(await page.evaluate(() => document.querySelectorAll('[aria-selected="true"]').length)).toBe(1);
});

test('a row or section that the app hid stays hidden, and the search does not touch the attribute', async () => {
  await mount();
  await call((el) => el.querySelector('[value="new"]')!.setAttribute('hidden', ''));
  await show();
  expect(await shown()).toEqual(['open', 'print', 'zoom', 'Résumé mode']);
  await type('n');
  expect(await shown()).not.toContain('new');
  expect(await call((el) => [...el.querySelectorAll<HTMLElement>('glass-list-row')].filter((row) => row.hidden).length)).toBe(1);
  await call((el) => {
    el.query = '';
    el.querySelectorAll<HTMLElement>('glass-list-section')[1]!.hidden = true;
  });
  await page.waitForFunction(() => document.querySelector('[value="zoom"]')!.getClientRects().length === 0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await active()).toBe('open');
});

// Keyboard and pointer

test('the arrows skip disabled commands and stop at the ends; Home and End stay in the text; the focus never leaves the field', async () => {
  await mount();
  await show();
  await page.keyboard.press('ArrowUp');
  expect(await active()).toBe('new');
  const seen: (string | null)[] = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('ArrowDown');
    seen.push(await active());
  }
  expect(seen).toEqual(['open', 'zoom', 'Résumé mode', 'Résumé mode']);
  await page.keyboard.press('Home');
  expect(await active()).toBe('Résumé mode');
  await page.keyboard.press('PageUp');
  expect(await active()).toBe('new');
  await page.keyboard.press('PageDown');
  expect(await active()).toBe('Résumé mode');
  expect((await combobox()).focused).toBe(true);
  expect(await page.evaluate(() => document.querySelectorAll('[aria-selected="true"]').length)).toBe(1);
});

test('a long list scrolls to the active command, and back to its start for a new query', async () => {
  await mount(markup('', Array.from({ length: 60 }, (_, i) => `<glass-list-row value="${i}">Command ${i}</glass-list-row>`).join('')));
  await show();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowDown');
  const inView = (): Promise<boolean> =>
    call((el) => {
      const list = el.shadowRoot!.querySelector('.list')!.getBoundingClientRect();
      const row = el.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
      return row.height > 0 && row.top >= list.top - 1 && row.bottom <= list.bottom + 1;
    });
  expect(await active()).toBe('30');
  expect(await inView()).toBe(true);
  expect(await call((el) => el.shadowRoot!.querySelector('.list')!.scrollTop)).toBeGreaterThan(100);
  await type('5');
  expect(await active()).toBe('5');
  expect(await call((el) => el.shadowRoot!.querySelector('.list')!.scrollTop)).toBe(0);
  const box = (await call((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().toJSON())) as DOMRect;
  expect(box.bottom).toBeLessThanOrEqual(800 - 20);
});

test('Enter runs the active command: one click on the row, then a close with its value and no cancel', async () => {
  await mount();
  await show();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  expect(await closed()).toBe('open');
  expect(await log()).toEqual(['click:open', 'close:open']);
  await show();
  await type('mode');
  await page.keyboard.press('Enter');
  expect(await closed()).toBe('Résumé mode');
});

test('a close listener can read the query, and one that sets a query for the next open keeps it', async () => {
  await mount();
  await call((el) => el.addEventListener('close', () => (window as unknown as { __log: string[] }).__log.push(`query:${el.query}`)));
  await show();
  await type('zoom');
  await page.keyboard.press('Enter');
  await closed();
  expect(await log()).toContain('query:zoom');
  await call((el) => el.addEventListener('close', () => (el.query = 'open'), { once: true }));
  await show();
  await page.keyboard.press('Enter');
  await closed();
  await page.waitForTimeout(30);
  expect(await call((el) => el.query)).toBe('open');
});

test('a held Enter that opened the palette does not run the first command', async () => {
  await mount();
  await page.focus('#opener');
  await page.keyboard.down('Enter');
  await opened();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await call((el) => el.open)).toBe(true);
  expect(await log()).toEqual([]);
});

test('a click runs a command and keeps the focus in the field; a disabled one does nothing, a prevented click keeps it open', async () => {
  await mount();
  await show();
  await page.click('[value="print"]', { force: true });
  expect(await call((el) => el.open)).toBe(true);
  expect(await log()).toEqual([]);
  expect((await combobox()).focused).toBe(true);
  await call((el) => el.querySelector('[value="open"]')!.addEventListener('click', (event) => event.preventDefault(), { once: true }));
  await page.click('[value="open"]');
  await page.waitForTimeout(100);
  expect(await call((el) => el.open)).toBe(true);
  await page.click('[value="open"]');
  expect(await closed()).toBe('open');
});

test('the pointer moves the highlight only when it moves', async () => {
  await mount();
  await show();
  const box = (await page.locator('[value="zoom"]').boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 5);
  await page.mouse.move(box.x + 40, box.y + 8);
  expect(await active()).toBe('zoom');
  await page.keyboard.press('ArrowUp');
  expect(await active()).toBe('open');
  await page.waitForTimeout(100);
  expect(await active()).toBe('open');
});

test('Enter while an input method composes does not run a command', async () => {
  await mount();
  await show();
  await page.evaluate(() => {
    const input = document.getElementById('p')!.shadowRoot!.querySelector('glass-search-field')!.shadowRoot!.querySelector('input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true, cancelable: true }));
  });
  expect(await log()).toEqual([]);
  expect(await call((el) => el.open)).toBe(true);
});

test('a command that opens another dialog: the palette closes, the dialog opens and the focus ends at the opener of the palette', async () => {
  await mount(`${markup()}<glass-alert id="a" heading="Sure?"><button value="ok">OK</button></glass-alert>`);
  await call((el) => el.querySelector('[value="new"]')!.addEventListener('click', () => void (document.getElementById('a') as unknown as { show(): Promise<boolean> }).show()));
  await page.focus('#opener');
  await page.keyboard.press('Enter');
  await opened();
  await page.keyboard.press('Enter');
  expect(await closed()).toBe('new');
  await page.waitForFunction(() => (document.getElementById('a') as unknown as { open: boolean }).open);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (document.getElementById('a') as unknown as { open: boolean }).open)).toBe(true);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'opener');
});

test('during the exit nothing runs a second time: not Enter, not a click on a row', async () => {
  await mount();
  await show();
  await page.evaluate(() => {
    const el = document.getElementById('p') as GlassCommandPalette;
    const input = el.shadowRoot!.querySelector('glass-search-field')!.shadowRoot!.querySelector('input')!;
    const enter = (): boolean => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
    enter();
    // The dialog still shows: the fade has only started.
    if (el.open || !el.shadowRoot!.querySelector('dialog')!.open) throw new Error('not in the exit');
    enter();
    el.querySelector<HTMLElement>('[value="open"]')!.click();
  });
  expect(await closed()).toBe('new');
  expect(await log()).toEqual(['click:new', 'close:new']);
});

test('opened again during the exit: the query is empty, and nothing is left behind after the close', async () => {
  await mount();
  await show();
  await type('zoom');
  await page.evaluate(async () => {
    const el = document.getElementById('p') as GlassCommandPalette;
    void el.close();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await el.show();
    await el.updateComplete;
  });
  await opened();
  expect(await call((el) => el.query)).toBe('');
  expect((await shown()).length).toBe(5);
  await call((el) => el.close());
  await closed();
  // A keyboard tracker that is still running writes the inset again when the visual viewport changes.
  expect(await call((el) => el.style.getPropertyValue('--glass-env-keyboard-inset'))).toBe('');
  await page.evaluate(() => {
    Object.defineProperty(visualViewport!, 'height', { value: 100, configurable: true });
    visualViewport!.dispatchEvent(new Event('resize'));
  });
  expect(await call((el) => el.style.getPropertyValue('--glass-env-keyboard-inset'))).toBe('');
});

test('rows that were defined before the palette become its options', async () => {
  await page.evaluate((html) => {
    document.body.innerHTML = html;
    window.glassPalette.defineRows();
  }, markup());
  await page.evaluate(() => document.querySelector<GlassListRow>('glass-list-row')!.updateComplete);
  await page.evaluate(async () => {
    window.glassPalette.defineAll();
    await (document.getElementById('p') as GlassCommandPalette).updateComplete;
    await Promise.all([...document.querySelectorAll<GlassListRow>('glass-list-row, glass-list-section')].map((row) => row.updateComplete));
  });
  await show();
  const roles = await page.evaluate(() =>
    ['glass-list-row', 'glass-list-section'].map((tag) => [
      ...new Set([...document.querySelectorAll(tag)].map((el) => `${(el as unknown as { internals: ElementInternals }).internals.role} ${el.matches(':state(selectable)')}`)),
    ]),
  );
  expect(roles).toEqual([['option true'], ['group false']]);
});

test('rows that arrive do not move a list the user is scrolling; a new query goes back to the start', async () => {
  await mount(markup('filter="none"', Array.from({ length: 60 }, (_, i) => `<glass-list-row value="${i}">Command ${i}</glass-list-row>`).join('')));
  await show();
  const scrollTop = (): Promise<number> => call((el) => el.shadowRoot!.querySelector('.list')!.scrollTop);
  await call(async (el) => {
    el.shadowRoot!.querySelector('.list')!.scrollTop = 300;
    el.insertAdjacentHTML('beforeend', '<glass-list-row value="late">Late</glass-list-row>');
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(await scrollTop()).toBe(300);
  await type('c');
  expect(await scrollTop()).toBe(0);
});

test('loading: no "No results" and the list is busy; when it ends the result is what is there', async () => {
  await mount(markup('filter="none"', '<glass-list-row value="a">Alpha</glass-list-row>'));
  await show();
  await call((el) => {
    el.loading = true;
    el.querySelector('[value="a"]')!.remove();
  });
  await type('zz');
  const seen = (): Promise<unknown[]> => call((el) => [el.shadowRoot!.querySelector('.empty') !== null, el.shadowRoot!.querySelector('.list')!.getAttribute('aria-busy')]);
  expect(await seen()).toEqual([false, 'true']);
  await call((el) => {
    el.loading = false;
    return el.updateComplete;
  });
  expect(await seen()).toEqual([true, null]);
});

// Shortcut

test('a keydown without a key (the autofill of Chrome sends one) is ignored', async () => {
  await mount(markup('shortcut="ctrl+k"'));
  await page.evaluate(() => document.getElementById('text')!.dispatchEvent(new Event('keydown', { bubbles: true })));
  expect(await call((el) => el.open)).toBe(false);
});

test('the shortcut opens and closes it, from a text field too, and is off without the attribute', async () => {
  await mount(markup('shortcut="ctrl+k"'));
  await page.focus('#text');
  await page.keyboard.press('Control+k');
  await opened();
  await page.keyboard.press('Control+k');
  await closed();
  await page.waitForFunction(() => document.activeElement?.id === 'text');
  await page.keyboard.press('Control+Shift+k');
  await call((el) => {
    el.shortcut = '';
    return el.updateComplete;
  });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(100);
  expect(await call((el) => el.open)).toBe(false);
});

test('a shortcut that the page handled is left alone; one without a modifier does not open while the user types', async () => {
  await mount(markup('shortcut="/"'));
  await page.focus('#text');
  await page.keyboard.press('/');
  expect(await page.inputValue('#text')).toBe('/');
  await page.focus('#opener');
  await page.evaluate(() => document.getElementById('opener')!.addEventListener('keydown', (event) => event.preventDefault(), { once: true }));
  await page.keyboard.press('/');
  await page.waitForTimeout(50);
  expect(await call((el) => el.open)).toBe(false);
  await page.keyboard.press('/');
  await opened();
  expect(await call((el) => el.query)).toBe('');
});

test('the shortcut stacks on a modal that has the focus, and never closes one', async () => {
  await mount(`${markup('shortcut="ctrl+k"')}<glass-sheet id="s" aria-label="Mail"><button id="in">In</button></glass-sheet>`);
  await page.evaluate(() => (document.getElementById('s') as unknown as { show(): Promise<boolean> }).show());
  await page.waitForFunction(() => document.activeElement?.id === 'in');
  await page.keyboard.press('Control+k');
  await opened();
  expect(await page.evaluate(() => (document.getElementById('s') as unknown as { open: boolean }).open)).toBe(true);
  await page.keyboard.press('Escape');
  await closed();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })));
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => ['s', 'p'].map((id) => (document.getElementById(id) as unknown as { open: boolean }).open))).toEqual([true, false]);
});

test('removed from the page: no shortcut, no listener left', async () => {
  await mount(markup('shortcut="ctrl+k"'));
  await show();
  await call((el) => {
    (window as unknown as { __gone: Element }).__gone = el;
    el.remove();
  });
  // A listener that is left would take the key (`preventDefault()`), whether or not the palette can still open.
  const taken = (): Promise<boolean> =>
    page.evaluate(() => {
      const event = new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true });
      document.body.dispatchEvent(event);
      return event.defaultPrevented;
    });
  expect(await taken()).toBe(false);
  // Put back it listens again, so the check above can fail.
  await page.evaluate(() => document.body.append((window as unknown as { __gone: GlassCommandPalette }).__gone));
  expect(await taken()).toBe(true);
});

// Names, axe

test('named by aria-label or aria-labelledby: the dialog, the field and the list', async () => {
  await mount();
  await show();
  await page.getByRole('dialog', { name: 'Commands' }).waitFor();
  await mount(markup().replace('aria-label="Commands"', 'aria-labelledby="t"') + '<h2 id="t">Alle opdrachten</h2>');
  await show();
  expect((await combobox()).label).toBe('Alle opdrachten');
  expect(await call((el) => el.shadowRoot!.querySelector('[role="listbox"]')!.getAttribute('aria-label'))).toBe('Alle opdrachten');
  expect(warnings).toEqual([]);
});

test('axe clean with results, with text and without results', async () => {
  await mount();
  await show();
  const violations = async (): Promise<string[]> => {
    const results = await new AxeBuilder({ page }).include('#p').disableRules(['color-contrast']).analyze();
    return results.violations.map((v) => `${v.id}: ${v.nodes.map((node) => node.target.join(' ')).join(', ')}`);
  };
  expect(await violations()).toEqual([]);
  await type('zoom');
  expect(await violations()).toEqual([]);
  await type('zzz');
  expect(await violations()).toEqual([]);
});

// Place and looks

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
}
const dialogBox = (): Promise<Rect> => call((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().toJSON()) as Promise<Rect>;

test('macOS: 640 wide, centred, in the upper part of the window, and the field stays where it is while the list changes', async () => {
  await mount();
  await show();
  const box = await dialogBox();
  expect(Math.round(box.width)).toBe(640);
  expect(Math.round(box.left)).toBe(180);
  expect(Math.round(box.top)).toBe(144);
  await type('zzz');
  expect((await dialogBox()).top).toBe(box.top);
  expect(await call((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!, '::backdrop').backgroundColor)).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
});

/** The height of the search row and of a command, and the room round the commands. */
const sizes = (): Promise<number[]> =>
  call((el) => {
    const height = (element: Element): number => Math.round(element.getBoundingClientRect().height);
    return [
      height(el.shadowRoot!.querySelector('.field')!),
      height(el.querySelector('[value="new"]')!),
      parseFloat(getComputedStyle(el.shadowRoot!.querySelector('.list')!).paddingLeft),
    ];
  });

for (const [platform, expected] of [['ios', [56, 48, 8]], ['macos', [52, 36, 8]]] as const) {
  test(`${platform}: the sizes of the search row and a command`, async () => {
    await mount(markup(`platform="${platform}"`));
    await show();
    expect(await sizes()).toEqual([...expected]);
  });
}

test('with a finger every command is at least 44 high, also in the macOS look', async () => {
  await openPage(PHONE);
  await mount(markup('platform="macos"'));
  await forceCoarsePointer(page, '#p');
  await show();
  const heights = await call((el) => [...el.querySelectorAll('glass-list-row')].map((row) => row.getBoundingClientRect().height));
  expect(heights.length).toBe(5);
  for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
  // A tap at the very edge of the row runs it.
  const box = (await page.locator('[value="zoom"]').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 1);
  expect(await closed()).toBe('zoom');
});

test('a phone: at the top edge with a margin, inside the safe area, and above the on-screen keyboard', async () => {
  await openPage(PHONE);
  await mount(markup('', Array.from({ length: 60 }, (_, i) => `<glass-list-row>Command ${i}</glass-list-row>`).join('')));
  await show();
  const box = await dialogBox();
  expect([box.left, box.top, box.width].map(Math.round)).toEqual([8, 8, 374]);
  await call((el) => el.style.setProperty('--glass-env-keyboard-inset', '500px'));
  expect(Math.round((await dialogBox()).bottom)).toBe(844 - 500 - 8);
  await page.evaluate(() => document.documentElement.style.setProperty('--glass-env-safe-area-inset-top', '47px'));
  expect(Math.round((await dialogBox()).top)).toBe(47);
});

test('right to left: the icon side, the title and the shortcut mirror', async () => {
  await mount(markup('dir="rtl"'));
  await show();
  const [title, shortcut] = await call((el) => {
    const row = el.querySelector('[value="new"]')!;
    return [row.shadowRoot!.querySelector('.title')!.getBoundingClientRect().right, row.querySelector('glass-kbd')!.getBoundingClientRect().left].map((x) => x - row.getBoundingClientRect().left);
  });
  const width = await call((el) => el.querySelector('[value="new"]')!.getBoundingClientRect().width);
  expect(title!).toBeGreaterThan(width - 40);
  expect(shortcut!).toBeLessThan(40);
});

test('full motion scales in, Reduce Motion and motion="none" do not', async () => {
  for (const motion of ['full', 'reduced', 'none']) {
    await mount(markup(`motion="${motion}"`));
    const scales = await call(async (el) => {
      const seen = new Set<string>();
      await el.show();
      const dialog = el.shadowRoot!.querySelector('dialog')!;
      for (let i = 0; i < 12; i++) {
        seen.add(getComputedStyle(dialog).scale);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return seen.size;
    });
    if (motion === 'full') expect(scales).toBeGreaterThan(1);
    else expect(scales).toBe(1);
  }
});

// Settings at the four steps of D: P1, and the renderers

async function look(): Promise<{ platform: string; row: string; motion: string; level: string; renderer: string }> {
  await show();
  await page.waitForFunction(() => (document.getElementById('p')!.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string | null }).activeRenderer !== null);
  return page.evaluate(() => {
    const host = document.getElementById('p')!;
    const surface = host.shadowRoot!.querySelector('glass-surface')!;
    const pick = (element: Element, prefix: string, names: string[]): string => names.find((name) => element.matches(`:state(${prefix}-${name})`)) ?? '';
    return {
      platform: pick(host, 'platform', ['ios', 'macos']),
      row: pick(host.querySelector('glass-list-row')!, 'platform', ['ios', 'macos']),
      motion: pick(host.querySelector('glass-list-row')!, 'motion', ['full', 'reduced', 'none']),
      level: pick(surface, 'glass-level', ['frosted', 'thick', 'regular', 'thin', 'clear']),
      renderer: (surface as unknown as { activeRenderer: string }).activeRenderer,
    };
  });
}

for (const [setting, attribute, key, own, area, global, fallback] of [
  ['platform', 'platform', 'platform', 'ios', 'macos', 'ios', 'macos'],
  ['platform', 'platform', 'row', 'ios', 'macos', 'ios', 'macos'],
  ['motion', 'motion', 'motion', 'none', 'reduced', 'none', 'full'],
  ['glassLevel', 'glass-level', 'level', 'thin', 'thick', 'frosted', 'regular'],
  ['renderer', 'renderer', 'renderer', 'svg', 'css', 'svg', 'css'],
] as const) {
  test(`${setting} (${key}) from the component, the area, configure() and the default`, async () => {
    // The svg renderer is Chromium only; the other engines step down to css.
    const seen = (value: string): string => (value === 'svg' && engineName !== 'chromium' ? 'css' : value);
    const inArea = (areaAttributes: string, ownAttributes = ''): string => `<glass-config ${areaAttributes}>${markup(ownAttributes)}</glass-config>`;
    await mount(inArea(''));
    expect((await look())[key]).toBe(fallback);
    await page.evaluate(([name, value]) => window.glassPalette.configure({ [name]: value }), [setting, global] as const);
    await mount(inArea(''));
    expect((await look())[key]).toBe(seen(global));
    await mount(inArea(`${attribute}="${area}"`));
    expect((await look())[key]).toBe(seen(area));
    await mount(inArea(`${attribute}="${area}"`, `${attribute}="${own}"`));
    expect((await look())[key]).toBe(seen(own));
  });
}

test('switching the renderer and the level live keeps the query, the active command and the focus', async () => {
  await mount();
  await show();
  await type('o');
  await page.keyboard.press('ArrowDown');
  const before = [await shown(), await combobox()];
  // svg is Chromium only. WebGL steps down where the engine has none (headless Firefox), to svg in Chromium and css elsewhere.
  const fallback = engineName === 'chromium' ? 'svg' : 'css';
  const webgl = await page.evaluate(() => document.createElement('canvas').getContext('webgl2') !== null);
  if (engineName === 'chromium') expect(webgl).toBe(true);
  const resolved: Record<string, string> = { svg: fallback, webgl: webgl ? 'webgl' : fallback, css: 'css' };
  for (const renderer of ['svg', 'webgl', 'css']) {
    for (const level of ['clear', 'frosted']) {
      await page.evaluate(
        async ([r, l]) => {
          const el = document.getElementById('p') as GlassCommandPalette;
          window.glassPalette.setGlassBackdrop({ type: 'linear', angle: 90, stops: [[0, '#ff0000'], [1, '#0000ff']] } as never);
          el.setAttribute('renderer', r);
          el.setAttribute('glass-level', l);
          await el.updateComplete;
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        },
        [renderer, level] as const,
      );
      await page.waitForFunction(
        (name) => (document.getElementById('p')!.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string }).activeRenderer === name,
        resolved[renderer]!,
      );
      expect([await shown(), await combobox()]).toEqual(before);
    }
  }
});

test('on the clear level the text is light in light mode, in the field and in the rows', async () => {
  await mount(markup('glass-level="clear"'));
  await show();
  const colours = await call((el) => [
    getComputedStyle(el.shadowRoot!.querySelector('glass-search-field')!.shadowRoot!.querySelector('input')!).color,
    getComputedStyle(el.querySelector('glass-list-row')!).color,
  ]);
  for (const colour of colours) expect(colour).toMatch(/255, 255, 255|color\(srgb 1 1 1/);
});

test('an invalid filter warns, a palette without a name warns', async () => {
  await mount(markup('filter="fuzzy"').replace('aria-label="Commands"', ''));
  await show();
  expect(warnings.some((w) => /Invalid filter "fuzzy"/.test(w))).toBe(true);
  expect(warnings.some((w) => /<glass-command-palette> has no accessible name/.test(w))).toBe(true);
});
