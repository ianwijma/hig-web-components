// glass-edit-menu in a real browser (S19 C4-08): `browser` inert, `apple` from configure() and live, the element attribute ignored with a
// warning, the macOS menu at the pointer and on the context keys, the iOS bar above a touch selection, the relevance of each built-in item, the
// default actions with a stubbed clipboard, `preventDefault()` on a click, Esc keeping the selection, the items of the app after the built-in ones, axe.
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

/** Runs a test on a fresh page. */
function test(name: string, run: () => Promise<void>): void {
  bunTest(
    name,
    async () => {
      await context?.close();
      warnings.length = 0;
      context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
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

/** A text area with a selection to work on, static text, an editable region, and the menu of the text area (macOS look unless `attrs` say otherwise). */
function markup(attrs = ''): string {
  return `<div style="position:relative;block-size:700px;inline-size:900px">
    <textarea id="ta" aria-label="Note" style="position:absolute;left:300px;top:300px;width:300px;height:100px">hello world</textarea>
    <div id="para" tabindex="0" style="position:absolute;left:300px;top:450px;width:300px">Static text here</div>
    <div id="ce" contenteditable="true" style="position:absolute;left:300px;top:520px;width:300px">Editable text</div>
    <glass-edit-menu id="em" for="ta" label="Edit" platform="macos" ${attrs}><glass-menu-item id="app">Translate</glass-menu-item></glass-edit-menu>
  </div>`;
}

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
/** The built-in items that are shown, in order. */
const builtins = (): Promise<string[]> =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#em > [data-glass-builtin]')].filter((item) => !item.hidden).map((item) => item.getAttribute('data-glass-builtin')!));
/** Which built-in item holds focus. */
const focusedBuiltin = (): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute('data-glass-builtin') ?? document.activeElement?.id ?? null);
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

/** Records, per event, whether the last `contextmenu` was cancelled once every listener ran. */
async function watchContextMenu(): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { cancelled: boolean | null };
    w.cancelled = null;
    window.addEventListener('contextmenu', (event) => void (w.cancelled = event.defaultPrevented));
  });
}
const cancelled = (): Promise<boolean | null> => page.evaluate(() => (window as unknown as { cancelled: boolean | null }).cancelled);

/** Replaces `navigator.clipboard` with a stub that records what was written and reads `readText`. */
async function stubClipboard(readText: string | null = 'PASTED'): Promise<void> {
  await page.evaluate((read) => {
    const w = window as unknown as { written: string | null };
    w.written = null;
    const stub: Record<string, unknown> = {
      writeText: async (text: string) => void (w.written = text),
    };
    if (read !== null) stub.readText = async () => read;
    Object.defineProperty(navigator, 'clipboard', { value: stub, configurable: true });
  }, readText);
}
const written = (): Promise<string | null> => page.evaluate(() => (window as unknown as { written: string | null }).written);

/** Wraps `document.execCommand`: records every call; `answers` gives a fixed answer for a command, the others run for real. */
async function spyExec(answers: Record<string, boolean> = {}): Promise<void> {
  await page.evaluate((fixed) => {
    const w = window as unknown as { commands: string[] };
    w.commands = [];
    const real = document.execCommand.bind(document);
    document.execCommand = (command: string, ui?: boolean, value?: string) => {
      w.commands.push(command);
      return command in fixed ? fixed[command]! : real(command, ui, value);
    };
  }, answers);
}
const commands = (): Promise<string[]> => page.evaluate(() => (window as unknown as { commands: string[] }).commands);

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
    await page.evaluate(() => {
      const para = document.getElementById('para')!;
      getSelection()!.selectAllChildren(para);
    });
    await page.mouse.click(box.x + 20, box.y + 8, { button: 'right' });
    await waitOpen();
    expect(await builtins()).toEqual(['copy']);
  });

  test('Shift+F10 on the target opens the menu with the first item focused, and the ContextMenu key too', async () => {
    await apple();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-glass-builtin') === 'cut');
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.keyboard.press('ContextMenu');
    await waitOpen();
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-glass-builtin') === 'cut');
  });

  test('the items of the app come after the built-in ones and the arrow keys reach both', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => [...document.getElementById('em')!.children].map((child) => child.getAttribute('data-glass-builtin') ?? child.id))).toEqual(['cut', 'copy', 'paste', 'select-all', 'app', 'more']);
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-glass-builtin') === 'cut');
    const seen: (string | null)[] = [];
    for (let i = 0; i < 5; i++) {
      seen.push(await focusedBuiltin());
      await page.keyboard.press('ArrowDown');
    }
    // Cut, Copy, Paste, Select All, the app item; the hidden chevron is skipped.
    expect(seen).toEqual(['cut', 'copy', 'paste', 'select-all', 'app']);
    // The last press wrapped from the app item to Cut.
    expect(await focusedBuiltin()).toBe('cut');
  });

  test('Esc closes the menu, returns focus to the target and keeps the selection', async () => {
    await apple();
    await mount();
    await select(2, 7);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-glass-builtin'));
    await page.keyboard.press('Escape');
    await waitClosed();
    await waitFocusId('ta');
    expect(await selection()).toEqual([2, 7]);
  });

  test('Esc keeps the selection of static text too', async () => {
    await apple();
    await mount(markup().replace('for="ta"', 'for="para"'));
    await page.evaluate(() => {
      const para = document.getElementById('para')!;
      para.focus();
      getSelection()!.selectAllChildren(para);
    });
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    await waitFocusId('para');
    await page.waitForFunction(() => getSelection()!.toString() === 'Static text here', undefined, { timeout: 3000 });
  });
});

// Relevance

describe('which items show', () => {
  test('a caret in an editable target: Paste and Select All', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(3, 3);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['paste', 'select-all']);
  });

  test('a selection in an editable target: all four', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['cut', 'copy', 'paste', 'select-all']);
  });

  test('everything selected: Select All is gone', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(0, 11);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['cut', 'copy', 'paste']);
  });

  test('a read-only target: Copy and Select All only', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await page.evaluate(() => ((document.getElementById('ta') as HTMLTextAreaElement).readOnly = true));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['copy', 'select-all']);
  });

  test('static text with a selection: Copy and Select All only', async () => {
    await apple();
    await stubClipboard();
    await mount(markup().replace('for="ta"', 'for="para"'));
    await page.evaluate(() => {
      const para = document.getElementById('para')!;
      para.focus();
      const range = document.createRange();
      range.setStart(para.firstChild!, 0);
      range.setEnd(para.firstChild!, 6);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['copy', 'select-all']);
  });

  test('a contenteditable target counts as editable', async () => {
    await apple();
    await stubClipboard();
    await mount(markup().replace('for="ta"', 'for="ce"'));
    await page.evaluate(() => {
      const ce = document.getElementById('ce')!;
      ce.focus();
      const range = document.createRange();
      range.setStart(ce.firstChild!, 0);
      range.setEnd(ce.firstChild!, 4);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    });
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['cut', 'copy', 'paste', 'select-all']);
  });

  test('without navigator.clipboard.readText there is no Paste', async () => {
    await apple();
    await stubClipboard(null);
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['cut', 'copy', 'select-all']);
  });

  test('the labels come from the attributes', async () => {
    await apple();
    await stubClipboard();
    await mount(markup('cut-label="Knippen" copy-label="Kopieer" paste-label="Plak" select-all-label="Alles"'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => [...document.querySelectorAll('#em > [data-glass-builtin]')].filter((item) => !(item as HTMLElement).hidden).map((item) => item.textContent))).toEqual([
      'Knippen',
      'Kopieer',
      'Plak',
      'Alles',
    ]);
  });
});

// Default actions

describe('default actions', () => {
  test('Copy writes the selection to the clipboard', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="copy"]');
    await waitClosed();
    await page.waitForFunction(() => (window as unknown as { written: string | null }).written !== null);
    expect(await written()).toBe('hello');
    expect(await selection()).toEqual([0, 5]);
  });

  test('Copy falls back to execCommand when there is no clipboard API', async () => {
    await apple();
    await stubClipboard(null);
    await page.evaluate(() => void delete (navigator.clipboard as unknown as Record<string, unknown>).writeText);
    await spyExec({ copy: true });
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="copy"]');
    await waitClosed();
    await page.waitForFunction(() => (window as unknown as { commands: string[] }).commands.includes('copy'));
    expect(await commands()).toContain('copy');
  });

  test('Cut uses execCommand("cut") so the undo stack keeps it', async () => {
    await apple();
    await stubClipboard();
    await spyExec({ cut: true });
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="cut"]');
    await waitClosed();
    await page.waitForFunction(() => (window as unknown as { commands: string[] }).commands.includes('cut'));
    expect(await written()).toBeNull();
  });

  test('Cut falls back to the clipboard and a deletion when execCommand refuses', async () => {
    await apple();
    await stubClipboard();
    await spyExec({ cut: false });
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="cut"]');
    await waitClosed();
    await page.waitForFunction(() => (document.getElementById('ta') as HTMLTextAreaElement).value === ' world');
    expect(await written()).toBe('hello');
  });

  test('Paste reads the clipboard and inserts it over the selection', async () => {
    await apple();
    await stubClipboard('PASTED');
    await spyExec();
    await mount();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="paste"]');
    await waitClosed();
    await page.waitForFunction(() => (document.getElementById('ta') as HTMLTextAreaElement).value === 'PASTED world');
    expect(await commands()).toContain('insertText');
  });

  test('Paste inserts at the caret', async () => {
    await apple();
    await stubClipboard('X');
    await mount();
    await select(5, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="paste"]');
    await waitClosed();
    await page.waitForFunction(() => (document.getElementById('ta') as HTMLTextAreaElement).value === 'helloX world');
  });

  test('Select All selects the content of the target', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await select(3, 3);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="select-all"]');
    await waitClosed();
    await page.waitForFunction(() => (document.getElementById('ta') as HTMLTextAreaElement).selectionEnd === 11);
    expect(await selection()).toEqual([0, 11]);
  });

  test('Select All selects static text', async () => {
    await apple();
    await stubClipboard();
    await mount(markup().replace('for="ta"', 'for="para"'));
    await page.focus('#para');
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await builtins()).toEqual(['select-all']);
    await page.click('#em > [data-glass-builtin="select-all"]');
    await waitClosed();
    await page.waitForFunction(() => getSelection()!.toString() === 'Static text here');
  });

  test('preventDefault() on the click of an item skips its default action', async () => {
    await apple();
    await stubClipboard();
    await spyExec();
    await mount();
    await page.evaluate(() => {
      document.querySelector('#em > [data-glass-builtin="copy"]')!.addEventListener('click', (event) => event.preventDefault());
      document.querySelector('#em > [data-glass-builtin="cut"]')!.addEventListener('click', (event) => event.preventDefault());
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="copy"]');
    await waitClosed();
    await page.waitForTimeout(200);
    expect(await written()).toBeNull();
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#em > [data-glass-builtin="cut"]');
    await waitClosed();
    await page.waitForTimeout(200);
    expect(await commands()).not.toContain('cut');
    expect(await page.evaluate(() => (document.getElementById('ta') as HTMLTextAreaElement).value)).toBe('hello world');
  });

  test('an item of the app is a plain item: its click runs, no default action', async () => {
    await apple();
    await stubClipboard();
    await mount();
    await page.evaluate(() => {
      (window as unknown as { clicked: number }).clicked = 0;
      document.getElementById('app')!.addEventListener('click', () => void (window as unknown as { clicked: number }).clicked++);
    });
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.click('#app');
    await waitClosed();
    expect(await page.evaluate(() => (window as unknown as { clicked: number }).clicked)).toBe(1);
    await page.waitForTimeout(100);
    expect(await written()).toBeNull();
  });
});

// iOS

describe('iOS bar [S19-8]', () => {
  const IOS = 'platform="ios"';
  const ios = (): string => markup().replace('platform="macos"', IOS);

  test('a touch release with a selection opens the bar above the selection, without taking focus', async () => {
    await apple();
    await stubClipboard();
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
    const tops = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#em > [data-glass-builtin]:not([hidden])')].map((item) => Math.round(item.getBoundingClientRect().top)));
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
    await stubClipboard();
    await mount(ios());
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-glass-builtin') === 'cut');
    await page.keyboard.press('ArrowRight');
    expect(await focusedBuiltin()).toBe('copy');
    await page.keyboard.press('ArrowDown');
    expect(await focusedBuiltin()).toBe('copy');
    await page.keyboard.press('ArrowLeft');
    expect(await focusedBuiltin()).toBe('cut');
    await page.keyboard.press('ArrowLeft');
    // The chevron is the last item of the row (wrap).
    expect(await focusedBuiltin()).toBe('more');
    const bar = await rectOf('em');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('em')!.shadowRoot!.querySelector('.menu')!.getAttribute('aria-orientation') === 'vertical');
    expect(await isOpen()).toBe(true);
    await settled();
    const list = await rectOf('em');
    expect(list.height).toBeGreaterThan(bar.height * 2);
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-glass-builtin') === 'cut');
    await page.keyboard.press('ArrowDown');
    expect(await focusedBuiltin()).toBe('copy');
  });

  test('the chevron has a name, and the bar has no chevron on macOS', async () => {
    await apple();
    await mount(ios());
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => document.querySelector('#em > [data-glass-builtin="more"]')!.getAttribute('aria-label'))).toBe('More');
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.evaluate(() => document.getElementById('em')!.setAttribute('platform', 'macos'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    expect(await page.evaluate(() => (document.querySelector('#em > [data-glass-builtin="more"]') as HTMLElement).hidden)).toBe(true);
  });

  test('a click on Copy in the bar copies and closes it', async () => {
    await apple();
    await stubClipboard();
    await mount(ios());
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await settled();
    await page.click('#em > [data-glass-builtin="copy"]');
    await waitClosed();
    await page.waitForFunction(() => (window as unknown as { written: string | null }).written !== null);
    expect(await written()).toBe('hello');
  });
});

// Accessibility

describe('accessibility', () => {
  // Colour contrast is off (S10-l): the glass on the bare test page is not the real backdrop; the stories run it in tests/visual.
  const rules = ['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast'];

  test('axe: the open macOS menu has no violations', async () => {
    await apple();
    await stubClipboard();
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
    await stubClipboard();
    await mount(markup().replace('platform="macos"', 'platform="ios"'));
    await select(0, 5);
    await page.keyboard.press('Shift+F10');
    await waitOpen();
    await settled();
    const result = await new AxeBuilder({ page }).disableRules(rules).analyze();
    expect(result.violations).toEqual([]);
  });

  test('the target gets no aria-haspopup', async () => {
    await apple();
    await mount();
    expect(await page.evaluate(() => document.getElementById('ta')!.hasAttribute('aria-haspopup'))).toBe(false);
  });
});
