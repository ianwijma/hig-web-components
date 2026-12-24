// glass-edit-menu in a real browser (S19 C4-08): `browser` inert, `apple` from configure() and live, the element attribute ignored with a
// warning, the macOS menu at the pointer and on the context keys, the page-wide menu without `for` and the `for` scope (S19-7), the items of
// the app only (S19-8: no built-ins, an empty menu does not open and leaves the browser menu alone), the iOS bar above a touch selection, Esc
// keeping the selection, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, beforeAll, describe, expect, test as bunTest } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext | undefined;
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
      lib: { entry: fileURLToPath(new URL('./edit-menu-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
}, 30000);

afterAll(async () => {
  await context?.close();
  await browser?.close();
});

const warnings: string[] = [];

/** Runs a test on a fresh page. With `hasTouch` the page takes real touch input (`page.touchscreen`). */
function test(name: string, run: () => Promise<void>, options: { hasTouch?: boolean } = {}): void {
  bunTest(
    name,
    async () => {
      await context?.close();
      warnings.length = 0;
      context = await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options });
      page = await context.newPage();
      page.on('console', (message) => {
        if (message.type() === 'warning') warnings.push(message.text());
      });
      await page.goto('about:blank');
      await page.addScriptTag({ content: code });
      await run();
    },
    30_000,
  );
}

/** The items of the app: Translate and Copy. The element has none of its own. */
const APP_ITEMS = '<glass-menu-item id="app">Translate</glass-menu-item><glass-menu-item id="copy">Copy</glass-menu-item>';

/** A text area with a selection to work on, static text, an editable region, and the menu of the text area (macOS look unless `attrs` say otherwise). */
function markup(attrs = '', items = APP_ITEMS): string {
  return `<div style="position:relative;block-size:700px;inline-size:900px">
    <textarea id="ta" aria-label="Note" style="position:absolute;left:300px;top:300px;width:300px;height:100px">hello world</textarea>
    <div id="para" tabindex="0" style="position:absolute;left:300px;top:450px;width:300px">Static text here</div>
    <div id="ce" contenteditable="true" style="position:absolute;left:300px;top:520px;width:300px">Editable text</div>
    <glass-edit-menu id="em" for="ta" label="Edit" platform="macos" ${attrs}>${items}</glass-edit-menu>
  </div>`;
}

/** The same page with a menu that has no `for`: it is page-wide. */
const pageWide = (attrs = '', items = APP_ITEMS): string => markup(attrs, items).replace('for="ta" ', '');

async function mount(html = markup()): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassEditMenu.defineAll();
    document.documentElement.lang = 'en';
    document.title = 'Edit menu';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-edit-menu')].map((e) => (e as unknown as { updateComplete: Promise<unknown> }).updateComplete));
  }, html);
}

const apple = (): Promise<void> => page.evaluate(() => window.glassEditMenu.configure({ editMenu: 'apple' }));

const isOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('em')!.matches(':popover-open'));
const waitOpen = (): Promise<unknown> => page.waitForFunction(() => document.getElementById('em')!.matches(':popover-open'));
const waitClosed = (): Promise<unknown> => page.waitForFunction(() => !document.getElementById('em')!.matches(':popover-open'));
const waitFocusId = (id: string): Promise<unknown> => page.waitForFunction((x) => document.activeElement?.id === x, id);
/** The open motion has ended, so a rectangle is the final one. */
const settled = (): Promise<unknown> => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
const rectOf = (id: string): Promise<{ x: number; y: number; width: number; height: number; bottom: number }> =>
  page.evaluate((x) => document.getElementById(x)!.getBoundingClientRect().toJSON(), id);
/** The items that are shown, in order (the chevron of the iOS bar has no id: it is `more`). */
const shown = (): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#em > glass-menu-item')].filter((item) => !item.hidden).map((item) => item.id || 'more'));
/** Which item holds focus: its id, or the name of the chevron. */
const focusedName = (): Promise<string | null> => page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || null);
const selection = (): Promise<[number, number]> => page.evaluate(() => {
  const ta = document.getElementById('ta') as HTMLTextAreaElement;
  return [ta.selectionStart, ta.selectionEnd] as [number, number];
});

/** Focuses the text area and selects a range of it. */
const select = (start: number, end: number): Promise<void> =>
  page.evaluate(([s, e]) => {
    const ta = document.getElementById('ta') as HTMLTextAreaElement;
    ta.focus();
    ta.setSelectionRange(s!, e!);
  }, [start, end]);

/** Selects all the text of the static paragraph (a document selection, outside any text control). */
const selectPara = (): Promise<void> =>
  page.evaluate(() => {
    const para = document.getElementById('para')!;
    para.focus();
    getSelection()!.selectAllChildren(para);
  });

/** Records, per event, whether the last `contextmenu` was cancelled once every listener ran. */
async function watchContextMenu(): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { cancelled: boolean | null };
    w.cancelled = null;
    window.addEventListener('contextmenu', (event) => void (w.cancelled = event.defaultPrevented));
  });
}
const cancelled = (): Promise<boolean | null> => page.evaluate(() => (window as unknown as { cancelled: boolean | null }).cancelled);

/** A touch pointer event on an element. */
const pointer = (type: 'pointerdown' | 'pointerup', pointerType: string, id = 'ta'): Promise<void> =>
  page.evaluate(([t, p, i]) => void document.getElementById(i!)!.dispatchEvent(new PointerEvent(t!, { pointerType: p, bubbles: true, composed: true, isPrimary: true })), [type, pointerType, id]);

// The setting

describe('editMenu', () => {
  test('browser (the default) is inert: no listener on the target or the page, no open, the browser menu is not cancelled', async () => {
    await page.evaluate(() => {
      const added: string[] = [];
      (window as unknown as { added: string[] }).added = added;
      const real = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest: unknown[]) {
        const name = this instanceof Element ? this.id : this === document ? 'document' : '';
        if (['ta', 'para', 'ce', 'document'].includes(name) && ['contextmenu', 'keydown', 'pointerdown', 'pointerup', 'selectionchange'].includes(type)) added.push(`${name}:${type}`);
        return (real as (...a: unknown[]) => void).call(this, type, ...rest);
      } as typeof real;
    });
    await mount();
    await watchContextMenu();
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.keyboard.press('Shift+F10');
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { added: string[] }).added)).toEqual([]);
  });

  test('browser is inert for a page-wide menu too', async () => {
    await page.evaluate(() => {
      const added: string[] = [];
      (window as unknown as { added: string[] }).added = added;
      const real = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest: unknown[]) {
        if (this === document && ['contextmenu', 'keydown', 'pointerdown', 'pointerup', 'selectionchange'].includes(type)) added.push(type);
        return (real as (...a: unknown[]) => void).call(this, type, ...rest);
      } as typeof real;
    });
    await mount(pageWide());
    await watchContextMenu();
    await selectPara();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { added: string[] }).added)).toEqual([]);
  });

  test('apple from configure(): a right click opens the menu at the pointer and cancels the browser menu', async () => {
    await apple();
    await mount();
    await watchContextMenu();
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    const at = { x: box.x + 15, y: box.y + 12 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await waitOpen();
    await settled();
    expect(await cancelled()).toBe(true);
    const rect = await rectOf('em');
    expect(Math.abs(rect.x - at.x)).toBeLessThan(20);
    expect(Math.abs(rect.y - at.y)).toBeLessThan(20);
  });

  test('the setting changes live: apple attaches the listeners, browser removes them again', async () => {
    await mount();
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.waitForTimeout(100);
    expect(await isOpen()).toBe(false);
    await apple();
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.evaluate(() => window.glassEditMenu.configure({ editMenu: 'browser' }));
    await watchContextMenu();
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.waitForTimeout(100);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('an edit-menu attribute on the element is ignored and warns (global only)', async () => {
    await mount(markup('edit-menu="apple"'));
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(warnings.some((text) => text.includes('editMenu is global only'))).toBe(true);
  });

  test('an edit-menu attribute on an area is ignored too', async () => {
    await mount(`<glass-config edit-menu="apple">${markup()}</glass-config>`);
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
  });
});

// macOS

describe('macOS menu', () => {
  test('a right click on static text opens only with a selection', async () => {
    await apple();
    await mount(markup().replace('for="ta"', 'for="para"'));
    await watchContextMenu();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 5, box.y + 8, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
    await selectPara();
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await waitOpen();
    expect(await shown()).toEqual(['app', 'copy']);
  });

  test('Shift+F10 on the target opens the menu with the first item focused, and the ContextMenu key too', async () => {
    await apple();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('app');
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.keyboard.press('ContextMenu');
    await waitOpen();
    await waitFocusId('app');
  });

  test('the items are the app items only, the arrow keys reach them and skip the hidden chevron', async () => {
    await apple();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => [...document.getElementById('em')!.children].map((child) => child.id || 'more'))).toEqual(['app', 'copy', 'more']);
    expect(await shown()).toEqual(['app', 'copy']);
    await waitFocusId('app');
    const seen: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      seen.push(await focusedName());
      await page.keyboard.press('ArrowDown');
    }
    // App, Copy, then the wrap back to the first.
    expect(seen).toEqual(['app', 'copy', 'app']);
  });

  test('Esc closes the menu, returns focus to the target and keeps the selection', async () => {
    await apple();
    await mount();
    await select(2, 7);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.waitForFunction(() => document.activeElement?.localName === 'glass-menu-item');
    await page.keyboard.press('Escape');
    await waitClosed();
    await waitFocusId('ta');
    expect(await selection()).toEqual([2, 7]);
  });

  test('Esc keeps the selection of static text too', async () => {
    await apple();
    await mount(markup().replace('for="ta"', 'for="para"'));
    await selectPara();
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    await waitFocusId('para');
    await page.waitForFunction(() => getSelection()!.toString() === 'Static text here', undefined, { timeout: 3000 });
  });
});

// The target (S19-7)

describe('target: for and page-wide [S19-7]', () => {
  test('without for, a right click on plain page text with a selection opens the menu and cancels the browser menu', async () => {
    await apple();
    await mount(pageWide());
    await watchContextMenu();
    await selectPara();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await waitOpen();
    expect(await cancelled()).toBe(true);
    expect(await shown()).toEqual(['app', 'copy']);
  });

  test('without for, plain page text without a selection leaves the browser menu alone', async () => {
    await apple();
    await mount(pageWide());
    await watchContextMenu();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('without for, a right click in a text area and in a contenteditable opens it', async () => {
    await apple();
    await mount(pageWide());
    await select(0, 5);
    const ta = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(ta.x + 15, ta.y + 12, { button: 'right' });
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    const ce = (await page.locator('#ce').boundingBox())!;
    await page.mouse.click(ce.x + 15, ce.y + 8, { button: 'right' });
    await waitOpen();
  });

  test('without for, Shift+F10 and the ContextMenu key open it for a selection anywhere, not for none', async () => {
    await apple();
    await mount(pageWide());
    await page.evaluate(() => document.getElementById('para')!.focus());
    await page.keyboard.press('Shift+F10');
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    await selectPara();
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('app');
    await page.keyboard.press('Escape');
    await waitClosed();
    await waitFocusId('para');
    await page.keyboard.press('ContextMenu');
    await waitOpen();
  });

  test('with for, a selection outside the target does not open it and the browser menu stays', async () => {
    await apple();
    await mount();
    await watchContextMenu();
    await selectPara();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('with for, a selection outside the target does not open the iOS bar either', async () => {
    await apple();
    await mount(markup().replace('platform="macos"', 'platform="ios"'));
    await pointer('pointerdown', 'mouse');
    await selectPara();
    await pointer('pointerup', 'touch', 'para');
    await page.waitForTimeout(200);
    expect(await isOpen()).toBe(false);
  });

  test('without for, a touch release after selecting page text opens the iOS bar above the selection', async () => {
    await apple();
    await mount(pageWide().replace('platform="macos"', 'platform="ios"'));
    await pointer('pointerdown', 'mouse');
    await selectPara();
    await pointer('pointerup', 'touch', 'para');
    await waitOpen();
    await settled();
    const menu = await rectOf('em');
    const para = await rectOf('para');
    expect(menu.bottom).toBeLessThanOrEqual(para.y + 1);
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('Static text here');
  });

  test('without for, a touch selection in a text area opens the iOS bar', async () => {
    await apple();
    await mount(pageWide().replace('platform="macos"', 'platform="ios"'));
    await pointer('pointerdown', 'mouse');
    await select(0, 5);
    await pointer('pointerup', 'touch');
    await waitOpen();
  });
});

// Items (S19-8)

describe('items of the app [S19-8]', () => {
  test('an empty menu does not open and the contextmenu event is not prevented', async () => {
    await apple();
    await mount(markup('', ''));
    await watchContextMenu();
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.keyboard.press('Shift+F10');
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('a menu whose items are all disabled or hidden does not open and leaves the browser menu alone', async () => {
    await apple();
    await mount(markup('', '<glass-menu-item id="app" disabled>Translate</glass-menu-item><glass-menu-item id="copy" hidden>Copy</glass-menu-item>'));
    await watchContextMenu();
    await select(0, 5);
    const box = (await page.locator('#ta').boundingBox())!;
    await page.mouse.click(box.x + 15, box.y + 12, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('a page-wide empty menu leaves the browser menu alone too', async () => {
    await apple();
    await mount(pageWide('', ''));
    await watchContextMenu();
    await selectPara();
    const box = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  });

  test('a disabled item is hidden, the others show', async () => {
    await apple();
    await mount(markup('', '<glass-menu-item id="app" disabled>Translate</glass-menu-item><glass-menu-item id="copy">Copy</glass-menu-item>'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('copy');
  });

  test('a click on an item reaches the app and closes the menu, and the element does nothing else', async () => {
    await apple();
    await mount();
    await page.evaluate(() => {
      const w = window as unknown as { clicked: string[]; written: number };
      w.clicked = [];
      w.written = 0;
      document.getElementById('copy')!.addEventListener('click', () => void w.clicked.push('copy'));
      // The element must not touch the clipboard or the text.
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => void w.written++, readText: () => void w.written++ }, configurable: true });
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#copy');
    await waitClosed();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => (window as unknown as { clicked: string[] }).clicked)).toEqual(['copy']);
    expect(await page.evaluate(() => (window as unknown as { written: number }).written)).toBe(0);
    expect(await page.evaluate(() => (document.getElementById('ta') as HTMLTextAreaElement).value)).toBe('hello world');
  });

  test('what an item handler does to the text stays: a cut, then typing goes where the app left the caret', async () => {
    await apple();
    await mount();
    await page.evaluate(() => {
      document.getElementById('copy')!.addEventListener('click', () => {
        const ta = document.getElementById('ta') as HTMLTextAreaElement;
        ta.setRangeText('', ta.selectionStart, ta.selectionEnd, 'end');
      });
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#copy');
    await waitClosed();
    await waitFocusId('ta');
    await page.waitForTimeout(100);
    await page.keyboard.type('X');
    expect(await page.evaluate(() => (document.getElementById('ta') as HTMLTextAreaElement).value)).toBe('X world');
  });

  test('a selection an item handler made is not undone', async () => {
    await apple();
    await mount();
    await page.evaluate(() => {
      document.getElementById('app')!.addEventListener('click', () => (document.getElementById('ta') as HTMLTextAreaElement).select());
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('app');
    await page.keyboard.press('Enter');
    await waitClosed();
    await page.waitForTimeout(100);
    expect(await selection()).toEqual([0, 11]);
  });

  test('a page-wide menu dismissed by a click in another field leaves that field usable', async () => {
    await apple();
    await mount(`${pageWide()}<input id="other" aria-label="Other" />`);
    await selectPara();
    const para = (await page.locator('#para').boundingBox())!;
    await page.mouse.click(para.x + 20, para.y + 8, { button: 'right' });
    await waitOpen();
    await settled();
    await page.click('#other');
    await waitClosed();
    await page.waitForTimeout(100);
    await page.keyboard.type('abc');
    expect(await page.locator('#other').inputValue()).toBe('abc');
  });

  test('the built-in items and their label attributes are gone', async () => {
    await apple();
    await mount(markup('cut-label="Knippen" copy-label="Kopieer" paste-label="Plak" select-all-label="Alles"'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    const result = await page.evaluate(() => {
      const em = document.getElementById('em') as HTMLElement & Record<string, unknown>;
      return {
        builtins: document.querySelectorAll('[data-glass-builtin]').length,
        texts: [...em.children].map((child) => child.textContent),
        props: ['cutLabel', 'copyLabel', 'pasteLabel', 'selectAllLabel', 'suppressNativeCallout'].filter((name) => name in em),
        // The attribute stays what the page wrote (it is plain markup), but nothing reads it.
        observed: ((em.constructor as { observedAttributes?: string[] }).observedAttributes ?? []).filter((name) => name.endsWith('-label') && name !== 'close-label'),
      };
    });
    expect(result.builtins).toBe(0);
    expect(result.texts.filter((text) => text)).toEqual(['Translate', 'Copy']);
    expect(result.props).toEqual([]);
    expect(result.observed).toEqual(['more-label']);
  });
});

// iOS

describe('iOS bar [S19-8]', () => {
  const IOS = 'platform="ios"';
  const ios = (): string => markup().replace('platform="macos"', IOS);

  test('a touch release with a selection opens the bar above the selection, without taking focus', async () => {
    await apple();
    await mount(ios());
    // A mouse press first: only the release path may open the bar (the idle path follows touch presses).
    await pointer('pointerdown', 'mouse');
    await select(0, 5);
    await pointer('pointerup', 'touch');
    await waitOpen();
    await settled();
    const menu = await rectOf('em');
    const target = await rectOf('ta');
    // Above the box of the text area (a control gives no rectangle of its text).
    expect(menu.bottom).toBeLessThanOrEqual(target.y + 1);
    expect(menu.width).toBeGreaterThanOrEqual(231);
    expect(menu.height).toBeGreaterThanOrEqual(43);
    expect(menu.height).toBeLessThan(60);
    // The bar is a row: the items share one line.
    const tops = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#em > glass-menu-item:not([hidden])')].map((item) => Math.round(item.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    expect(await page.evaluate(() => document.querySelector('#em [role="menu"], #em')!.shadowRoot!.querySelector('.menu')!.getAttribute('aria-orientation'))).toBe('horizontal');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('ta');
    expect(await selection()).toEqual([0, 5]);
  });

  test('a mouse release does not open the bar', async () => {
    await apple();
    await mount(ios());
    await select(0, 5);
    await pointer('pointerup', 'mouse');
    await page.waitForTimeout(150);
    expect(await isOpen()).toBe(false);
  });

  test('a touch selection that rests for 300 ms opens the bar, not before', async () => {
    await apple();
    await mount(ios());
    await page.focus('#ta');
    await pointer('pointerdown', 'touch');
    await select(0, 5);
    await page.waitForTimeout(100);
    expect(await isOpen()).toBe(false);
    await waitOpen();
  });

  test('a selection after a mouse press does not open the bar', async () => {
    await apple();
    await mount(ios());
    await page.focus('#ta');
    await pointer('pointerdown', 'mouse');
    await select(0, 5);
    await page.waitForTimeout(500);
    expect(await isOpen()).toBe(false);
  });

  test('Left and Right move through the row, the chevron expands it to the vertical menu', async () => {
    await apple();
    await mount(ios());
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('app');
    await page.keyboard.press('ArrowRight');
    expect(await focusedName()).toBe('copy');
    await page.keyboard.press('ArrowDown');
    expect(await focusedName()).toBe('copy');
    await page.keyboard.press('ArrowLeft');
    expect(await focusedName()).toBe('app');
    await page.keyboard.press('ArrowLeft');
    // The chevron is the last item of the row (wrap).
    expect(await focusedName()).toBe('More');
    const bar = await rectOf('em');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('em')!.shadowRoot!.querySelector('.menu')!.getAttribute('aria-orientation') === 'vertical');
    expect(await isOpen()).toBe(true);
    await settled();
    const list = await rectOf('em');
    expect(list.height).toBeGreaterThan(bar.height * 1.5);
    await waitFocusId('app');
    await page.keyboard.press('ArrowDown');
    expect(await focusedName()).toBe('copy');
  });

  test('the chevron has a name from more-label, and the bar has no chevron on macOS', async () => {
    await apple();
    await mount(ios());
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => document.querySelector('#em > glass-menu-item:last-child')!.getAttribute('aria-label'))).toBe('More');
    await page.evaluate(() => document.getElementById('em')!.setAttribute('more-label', 'Meer'));
    await page.waitForFunction(() => document.querySelector('#em > glass-menu-item:last-child')!.getAttribute('aria-label') === 'Meer');
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.evaluate(() => document.getElementById('em')!.setAttribute('platform', 'macos'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => (document.querySelector('#em > glass-menu-item:last-child') as HTMLElement).hidden)).toBe(true);
  });

  test('a click on an item in the bar reaches the app and closes it', async () => {
    await apple();
    await mount(ios());
    await page.evaluate(() => {
      const w = window as unknown as { clicked: number };
      w.clicked = 0;
      document.getElementById('copy')!.addEventListener('click', () => void w.clicked++);
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await settled();
    await page.click('#copy');
    await waitClosed();
    expect(await page.evaluate(() => (window as unknown as { clicked: number }).clicked)).toBe(1);
  });
});

describe('right-to-left and forced colours', () => {
  const rtl = (html: string): string => `<div dir="rtl">${html}</div>`;

  test('right-to-left: the iOS bar runs from the right, above the selection, and ArrowLeft moves forward', async () => {
    await apple();
    await mount(rtl(markup().replace('platform="macos"', 'platform="ios"')));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await waitFocusId('app');
    await settled();
    expect((await rectOf('app')).x).toBeGreaterThan((await rectOf('copy')).x);
    expect((await rectOf('em')).bottom).toBeLessThanOrEqual((await rectOf('ta')).y + 1);
    await page.keyboard.press('ArrowLeft');
    expect(await focusedName()).toBe('copy');
  });

  test('right-to-left: a right click opens the macOS menu from the pointer toward the inline start (left)', async () => {
    await apple();
    await mount(rtl(markup()));
    await select(0, 5);
    const box = await rectOf('ta');
    const at = { x: box.x + 250, y: box.y + 30 };
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await waitOpen();
    await settled();
    const menu = await rectOf('em');
    expect(Math.abs(menu.x + menu.width - at.x)).toBeLessThan(2);
  });

  test('forced colours: the open bar and menu draw an edge', async () => {
    await apple();
    await page.emulateMedia({ forcedColors: 'active' });
    for (const platform of ['ios', 'macos']) {
      await mount(markup().replace('platform="macos"', `platform="${platform}"`));
      await select(0, 5);
      await page.keyboard.press('Shift+F10');
      await waitOpen();
      await settled();
      const edge = await page.evaluate(() => {
        const surface = document.getElementById('em')!.shadowRoot!.querySelector('glass-surface')!;
        const found = [surface, ...surface.shadowRoot!.querySelectorAll('*')].map((element) => getComputedStyle(element));
        return found.some((style) => (style.borderTopStyle !== 'none' && parseFloat(style.borderTopWidth) > 0) || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0));
      });
      expect(edge).toBe(true);
    }
  });
});

// Real touch input: the light dismiss of the browser takes part, which synthetic pointer events leave out.

describe('iOS bar with real touch', () => {
  /** A tap away from every control and from the bar. */
  const tapBlank = (): Promise<void> => page.touchscreen.tap(60, 60);
  /** A page area under `tapBlank` that a tap cannot select in, so the tap keeps the selection (like the chrome of an app). */
  const BLANK = '<div style="position:fixed;z-index:1;left:0;top:0;width:120px;height:120px;user-select:none;-webkit-user-select:none"></div>';

  test(
    'a tap outside the open bar closes it and does not open it again, the next tap does',
    async () => {
      await apple();
      await mount(BLANK + pageWide().replace('platform="macos"', 'platform="ios"'));
      await selectPara();
      // Opened by the key, so the first open does not depend on a tap.
      await page.keyboard.press('Shift+F10');
      await waitOpen();
      await settled();
      // Every open from here: a reopen can be closed again by the same tap, so the end state alone does not show it.
      await page.evaluate(() => {
        const w = window as unknown as { opens: number };
        w.opens = 0;
        document.getElementById('em')!.addEventListener('beforetoggle', (event) => {
          if ((event as Event & { newState?: string }).newState === 'open') w.opens++;
        });
        // The task the bar opens in after a release waits until the whole tap is over, its dismiss too. Without this the order of
        // the two varies from run to run in the emulated tap.
        const real = window.setTimeout.bind(window);
        window.setTimeout = ((run: () => void, ms?: number) => real(run, ms || 100)) as typeof window.setTimeout;
      });
      await tapBlank();
      await page.waitForTimeout(500);
      expect(await isOpen()).toBe(false);
      expect(await page.evaluate(() => (window as unknown as { opens: number }).opens)).toBe(0);
      // The next tap opens it again. The text is selected again because WebKit drops a document selection while focus is in the menu.
      await selectPara();
      await tapBlank();
      await waitOpen();
    },
    { hasTouch: true },
  );

  test(
    'a for target rendered after the menu gets the touch listeners',
    async () => {
      await apple();
      await mount(markup().replace('platform="macos"', 'platform="ios"').replace('for="ta"', 'for="late"'));
      await page.evaluate(() => {
        const late = document.createElement('textarea');
        late.id = 'late';
        late.value = 'late text';
        late.setAttribute('aria-label', 'Late');
        late.style.cssText = 'position:absolute;left:300px;top:600px';
        document.body.append(late);
      });
      // A real touch first: the settle path follows touch presses only.
      await tapBlank();
      await page.evaluate(() => {
        const late = document.getElementById('late') as HTMLTextAreaElement;
        late.focus();
        late.setSelectionRange(0, 4);
      });
      await waitOpen();
    },
    { hasTouch: true },
  );
});

// Accessibility

describe('accessibility', () => {
  // Colour contrast is off (S10-l): the glass on the bare test page is not the real backdrop; the stories run it in tests/visual.
  const rules = ['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast'];

  test('axe: the open macOS menu has no violations', async () => {
    await apple();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await settled();
    const result = await new AxeBuilder({ page }).disableRules(rules).analyze();
    expect(result.violations).toEqual([]);
  });

  test('axe: the open iOS bar has no violations', async () => {
    await apple();
    await mount(markup().replace('platform="macos"', 'platform="ios"'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await settled();
    const result = await new AxeBuilder({ page }).disableRules(rules).analyze();
    expect(result.violations).toEqual([]);
  });

  test('a right click on an item of the open menu does not bring the browser menu', async () => {
    await apple();
    for (const html of [markup(), pageWide()]) {
      await mount(html);
      await watchContextMenu();
      await select(0, 5);
      await page.keyboard.press('Shift+F10');
      await waitOpen();
      await settled();
      await page.click('#copy', { button: 'right' });
      expect(await cancelled()).toBe(true);
    }
  });

  test('the target gets no aria-haspopup', async () => {
    await apple();
    await mount();
    expect(await page.evaluate(() => document.getElementById('ta')!.hasAttribute('aria-haspopup'))).toBe(false);
  });
});
