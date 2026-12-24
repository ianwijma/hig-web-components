// glass-context-menu in a real browser (S19 C4-07): opening at the pointer (right click), anchored (ContextMenu key, Shift+F10, long
// press), the `contextMenu` setting at its four resolution steps and live, `targets` delegation with `beforetoggle.source`, editable
// targets keeping the browser menu, the pointer release, hidden disabled items and shortcuts, focus return and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, beforeAll, expect, test as bunTest } from 'bun:test';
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
      lib: { entry: fileURLToPath(new URL('./context-menu-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

/** Runs a test on a fresh page. */
function test(name: string, run: () => Promise<void>): void {
  bunTest(
    name,
    async () => {
      await context?.close();
      context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
      page = await context.newPage();
      await page.goto('about:blank');
      await page.addScriptTag({ content: code });
      await run();
    },
    30_000,
  );
}

const ITEMS = `
  <glass-menu-item id="copy" shortcut="Cmd+C">Copy</glass-menu-item>
  <glass-menu-item id="rename">Rename</glass-menu-item>
  <glass-menu-item id="archive" disabled>Archive</glass-menu-item>
  <glass-menu-item id="delete" destructive>Delete</glass-menu-item>`;

/** A focusable target, a button, and the menu for the target. `attrs` go on the menu, `around` wraps the page. */
function markup(attrs = '', around: [string, string] = ['', '']): string {
  return `${around[0]}<div style="position:relative;block-size:700px;inline-size:900px">
    <div id="note" tabindex="0" style="position:absolute;left:300px;top:200px;width:200px;height:100px">A note</div>
    <button id="other" style="position:absolute;left:700px;top:10px">Other</button>
    <glass-context-menu id="cm" for="note" label="Note" platform="ios" ${attrs}>${ITEMS}</glass-context-menu>
  </div>${around[1]}`;
}

/** Rows for the delegation test: two rows (the second holds a field) and a header that is no target. */
const LIST = `<div style="position:relative;block-size:700px;inline-size:900px">
  <ul id="list" style="position:absolute;left:100px;top:100px;margin:0;padding:0;list-style:none;width:300px">
    <li id="head" style="height:30px">Header</li>
    <li id="row1" class="row" tabindex="0" style="height:40px"><span id="inner1">One</span></li>
    <li id="row2" class="row" tabindex="0" style="height:40px"><span id="inner2">Two</span></li>
  </ul>
  <glass-context-menu id="cm" for="list" targets=".row" label="Row" platform="ios">${ITEMS}</glass-context-menu>
</div>`;

async function mount(html: string): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassContextMenu.defineAll();
    document.documentElement.lang = 'en';
    document.title = 'Context menu';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-context-menu')].map((e) => (e as unknown as { updateComplete: Promise<unknown> }).updateComplete));
  }, html);
}

const isOpen = (): Promise<boolean> => page.evaluate(() => document.getElementById('cm')!.matches(':popover-open'));
const waitOpen = (): Promise<unknown> => page.waitForFunction(() => document.getElementById('cm')!.matches(':popover-open'));
const waitFocus = (id: string): Promise<unknown> => page.waitForFunction((x) => document.activeElement?.id === x, id);
const active = (): Promise<string> => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? '');
/** The open motion has ended, so a rectangle is the final one. */
const settled = (): Promise<unknown> => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
const menuRect = (): Promise<{ x: number; y: number; width: number; height: number }> =>
  page.evaluate(() => document.getElementById('cm')!.getBoundingClientRect().toJSON());

/** Holds the mouse on an element longer than the 500 ms of a long press (the button stays down). */
async function holdOn(selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
}

/** Records, per event, whether the last `contextmenu` was cancelled once every listener ran. */
async function watchContextMenu(): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { cancelled: boolean | null };
    w.cancelled = null;
    window.addEventListener('contextmenu', (event) => void (w.cancelled = event.defaultPrevented));
  });
}
const cancelled = (): Promise<boolean | null> => page.evaluate(() => (window as unknown as { cancelled: boolean | null }).cancelled);

// Opening

test('a right click opens the menu at the pointer, cancels the browser menu and focuses the first item', async () => {
  await mount(markup());
  await watchContextMenu();
  const box = (await page.locator('#note').boundingBox())!;
  const at = { x: box.x + 40, y: box.y + 30 };
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await waitOpen();
  await waitFocus('copy');
  await settled();
  expect(await cancelled()).toBe(true);
  const rect = await menuRect();
  expect(Math.abs(rect.x - at.x)).toBeLessThan(20);
  expect(Math.abs(rect.y - at.y)).toBeLessThan(20);
});

test('the release of the right click does not close the menu (pointer capture, S46-p)', async () => {
  await mount(markup());
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await page.waitForTimeout(200);
  expect(await isOpen()).toBe(true);
});

test('the ContextMenu key and Shift+F10 open the menu anchored to the target, with focus on the first item', async () => {
  await mount(markup());
  for (const key of ['ContextMenu', 'Shift+F10']) {
    await page.focus('#note');
    await page.keyboard.press(key);
    await waitOpen();
    await waitFocus('copy');
    await settled();
    const [rect, target] = await page.evaluate(() => [document.getElementById('cm')!, document.getElementById('note')!].map((el) => el.getBoundingClientRect().toJSON()));
    // Anchored below the target: the top edge is at its bottom, not at some pointer position.
    expect(Math.abs(rect!.y - (target!.y + target!.height))).toBeLessThan(40);
    expect(Math.abs(rect!.x + rect!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(target!.width + rect!.width);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  }
});

test('trigger: the property and beforetoggle.source / toggle.source name the element that opened it', async () => {
  await mount(markup());
  await page.evaluate(() => {
    const w = window as unknown as { sources: string[] };
    w.sources = [];
    for (const type of ['beforetoggle', 'toggle']) {
      document.getElementById('cm')!.addEventListener(type, (event) => {
        const toggle = event as Event & { newState: string; source?: Element | null };
        if (toggle.newState === 'open') w.sources.push(`${type}:${toggle.source?.id ?? 'none'}`);
      });
    }
  });
  expect(await page.evaluate(() => (document.getElementById('cm') as unknown as { trigger: Element | null }).trigger)).toBeNull();
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await page.waitForFunction(() => (window as unknown as { sources: string[] }).sources.length === 2);
  expect(await page.evaluate(() => (window as unknown as { sources: string[] }).sources)).toEqual(['beforetoggle:note', 'toggle:note']);
  expect(await page.evaluate(() => (document.getElementById('cm') as unknown as { trigger: Element | null }).trigger?.id)).toBe('note');
});

// [S19-5] targets

test('targets: the row that was hit is the trigger, a hit outside every row keeps the browser menu', async () => {
  await mount(LIST);
  await page.evaluate(() => {
    const w = window as unknown as { sources: string[] };
    w.sources = [];
    document.getElementById('cm')!.addEventListener('beforetoggle', (event) => {
      const toggle = event as Event & { newState: string; source?: Element | null };
      if (toggle.newState === 'open') w.sources.push(toggle.source?.id ?? 'none');
    });
  });
  await page.click('#inner2', { button: 'right' });
  await waitOpen();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await page.click('#row1', { button: 'right', position: { x: 5, y: 5 } });
  await waitOpen();
  expect(await page.evaluate(() => (window as unknown as { sources: string[] }).sources)).toEqual(['row2', 'row1']);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await watchContextMenu();
  await page.click('#head', { button: 'right' });
  expect(await isOpen()).toBe(false);
  expect(await cancelled()).toBe(false);
});

test('targets: Shift+F10 on a focused row opens the menu for that row', async () => {
  await mount(LIST);
  await page.focus('#row2');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  expect(await page.evaluate(() => (document.getElementById('cm') as unknown as { trigger: Element | null }).trigger?.id)).toBe('row2');
});

// Editable targets

test('an editable descendant keeps the browser menu: nothing opens and the event is not cancelled', async () => {
  await mount(
    `<div id="note" style="position:absolute;left:100px;top:100px;width:400px;height:200px">
       <input id="field" aria-label="Field" style="width:200px">
       <textarea id="area" aria-label="Area"></textarea>
       <div id="rich" contenteditable="true" style="width:200px;height:30px">Rich</div>
       <span id="plain">Plain</span>
     </div>
     <glass-context-menu id="cm" for="note" label="Note" platform="ios">${ITEMS}</glass-context-menu>`,
  );
  await watchContextMenu();
  for (const id of ['field', 'area', 'rich']) {
    await page.click(`#${id}`, { button: 'right' });
    expect(await isOpen()).toBe(false);
    expect(await cancelled()).toBe(false);
  }
  // Next to the fields, the same target does open it.
  await page.click('#plain', { button: 'right' });
  await waitOpen();
  expect(await cancelled()).toBe(true);
});

// Long press and the `contextMenu` setting [S19-4]

test('browser (default): a long press opens nothing and the target is not protected', async () => {
  await mount(markup());
  await holdOn('#note');
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
  expect(await page.evaluate(() => document.getElementById('note')!.style.userSelect)).toBe('');
});

test('apple on the element: a long press opens the menu anchored to the target and it stays open on release; the target is protected', async () => {
  await mount(markup('context-menu="apple"'));
  expect(await page.evaluate(() => document.getElementById('note')!.style.userSelect)).toBe('none');
  await holdOn('#note');
  await waitOpen();
  await waitFocus('copy');
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await isOpen()).toBe(true);
  await settled();
  const [rect, target] = await page.evaluate(() => [document.getElementById('cm')!, document.getElementById('note')!].map((el) => el.getBoundingClientRect().toJSON()));
  expect(Math.abs(rect!.y - (target!.y + target!.height))).toBeLessThan(40);
});

test('apple from a <glass-config> area: a long press opens the menu', async () => {
  await mount(markup('', ['<glass-config context-menu="apple">', '</glass-config>']));
  await holdOn('#note');
  await waitOpen();
  await page.mouse.up();
});

test('apple from configure(): a long press opens the menu; the element attribute wins over it', async () => {
  await mount(markup());
  await page.evaluate(() => window.glassContextMenu.configure({ contextMenu: 'apple' }));
  await holdOn('#note');
  await waitOpen();
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('cm')!.setAttribute('context-menu', 'browser'));
  await holdOn('#note');
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('the setting changes live: attribute and configure() switch the long press and the protection without a reload', async () => {
  await mount(markup());
  const select = (): Promise<string> => page.evaluate(() => document.getElementById('note')!.style.userSelect);
  expect(await select()).toBe('');
  await page.evaluate(() => document.getElementById('cm')!.setAttribute('context-menu', 'apple'));
  await page.waitForFunction(() => document.getElementById('note')!.style.userSelect === 'none');
  await holdOn('#note');
  await waitOpen();
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('cm')!.removeAttribute('context-menu'));
  await page.waitForFunction(() => document.getElementById('note')!.style.userSelect === '');
  await holdOn('#note');
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
  await page.evaluate(() => window.glassContextMenu.configure({ contextMenu: 'apple' }));
  await page.waitForFunction(() => document.getElementById('note')!.style.userSelect === 'none');
  await page.evaluate(() => window.glassContextMenu.resetConfig());
  await page.waitForFunction(() => document.getElementById('note')!.style.userSelect === '');
});

test('the right click and the context keys open it in both settings', async () => {
  await mount(markup('context-menu="apple"'));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('cm')!.setAttribute('context-menu', 'browser'));
  await page.focus('#note');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
});

// Content

test('disabled items are hidden and skipped by the arrow keys, and shortcuts are not shown', async () => {
  await mount(markup());
  await page.click('#note', { button: 'right' });
  await waitFocus('copy');
  await settled();
  const hidden = await page.evaluate(() => {
    const archive = document.getElementById('archive')!;
    return { box: archive.getBoundingClientRect().height, visible: archive.checkVisibility() };
  });
  expect(hidden.visible).toBe(false);
  expect(hidden.box).toBe(0);
  await page.keyboard.press('ArrowDown');
  await waitFocus('rename');
  await page.keyboard.press('ArrowDown');
  await waitFocus('delete');
  expect(await page.evaluate(() => document.getElementById('copy')!.shadowRoot!.querySelector('.shortcut'))).toBeNull();
});

test('the width is 250 on iOS and not below the 184 minimum on macOS', async () => {
  await mount(markup());
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  expect(Math.round((await menuRect()).width)).toBe(250);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await page.evaluate(() => document.getElementById('cm')!.setAttribute('platform', 'macos'));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  expect((await menuRect()).width).toBeGreaterThanOrEqual(184);
  expect((await menuRect()).width).toBeLessThan(250);
});

// Focus

test('Esc returns focus to the trigger when it can take focus', async () => {
  await mount(markup());
  await page.focus('#note');
  await page.keyboard.press('Shift+F10');
  await waitFocus('copy');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await waitFocus('note');
});

test('Esc returns focus to the element that had it before when the trigger cannot take focus', async () => {
  await mount(markup().replace('id="note" tabindex="0"', 'id="note"'));
  await page.focus('#other');
  // A script event keeps focus on the button, as a right click on a plain element would not.
  await page.evaluate(() => {
    const note = document.getElementById('note')!;
    const box = note.getBoundingClientRect();
    note.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: box.x + 10, clientY: box.y + 10, button: 2 }));
  });
  await waitOpen();
  await waitFocus('copy');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  await waitFocus('other');
  expect(await active()).toBe('other');
});

// Accessibility

test('axe: the open menu has no violations', async () => {
  await mount(markup());
  await page.focus('#note');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  await settled();
  // Colour contrast is off (S10-l): the glass on the bare test page is not the real backdrop; the stories run it in tests/visual.
  const result = await new AxeBuilder({ page }).disableRules(['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast']).analyze();
  expect(result.violations).toEqual([]);
});

test('the trigger gets no aria-haspopup', async () => {
  await mount(markup());
  expect(await page.evaluate(() => document.getElementById('note')!.hasAttribute('aria-haspopup'))).toBe(false);
});

// Preview lift [S19-6]: dim and blur on the ::backdrop, the `preview` slot lifted in the top layer

const PREVIEW = '<div slot="preview" id="pv" style="background:white;color:black;padding:8px">A note copy</div>';
const previewMarkup = (attrs = 'context-menu="apple"', around: [string, string] = ['', '']): string => markup(attrs, around).replace('</glass-context-menu>', `${PREVIEW}</glass-context-menu>`);

/** What the dim, the blur and the preview box look like right now. */
const lift = (): Promise<{ lifted: boolean; dim: string; blur: string; box: boolean; boxOpen: boolean; scale: string; opacity: string; radius: string; rect: { x: number; y: number; width: number; height: number } }> =>
  page.evaluate(() => {
    const menu = document.getElementById('cm')!;
    const back = getComputedStyle(menu, '::backdrop');
    const box = menu.shadowRoot!.querySelector<HTMLElement>('.preview')!;
    const style = getComputedStyle(box);
    return {
      lifted: CSS.supports('selector(:state(x))') ? menu.matches(':state(lifted)') : false,
      dim: back.backgroundColor,
      blur: back.backdropFilter || (back as unknown as { webkitBackdropFilter: string }).webkitBackdropFilter || 'none',
      box: box.checkVisibility(),
      boxOpen: box.matches(':popover-open'),
      scale: style.scale,
      opacity: style.opacity,
      radius: style.borderStartStartRadius,
      rect: box.getBoundingClientRect().toJSON(),
    };
  });

test('apple + preview: the page is dimmed and blurred and the preview is lifted at the trigger with radius 30', async () => {
  await mount(previewMarkup());
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  const state = await lift();
  expect(state.lifted).toBe(true);
  expect(state.dim).toBe('rgba(0, 0, 0, 0.23)');
  expect(state.blur).toContain('blur(');
  expect(state.boxOpen).toBe(true);
  expect(state.box).toBe(true);
  expect(state.radius).toBe('30px');
  expect(Number.parseFloat(state.scale)).toBeCloseTo(1.05, 1);
  const target = (await page.locator('#note').boundingBox())!;
  expect(Math.abs(state.rect.x + state.rect.width / 2 - (target.x + target.width / 2))).toBeLessThan(20);
  expect(Math.abs(state.rect.y + state.rect.height / 2 - (target.y + target.height / 2))).toBeLessThan(20);
});

test('apple without a preview child: dim and blur only, no preview box', async () => {
  await mount(markup('context-menu="apple"'));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  const state = await lift();
  expect(state.dim).toBe('rgba(0, 0, 0, 0.23)');
  expect(state.blur).toContain('blur(');
  expect(state.boxOpen).toBe(false);
});

test('browser mode: no dim, no blur, no preview (even with a preview child)', async () => {
  await mount(previewMarkup('context-menu="browser"'));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  const state = await lift();
  expect(state.lifted).toBe(false);
  expect(state.dim).not.toBe('rgba(0, 0, 0, 0.23)');
  expect(state.blur).toBe('none');
  expect(state.boxOpen).toBe(false);
});

test('Reduce Transparency (setting): the dim stays, the blur goes', async () => {
  await mount(previewMarkup());
  await page.evaluate(() => window.glassContextMenu.configure({ transparency: 'reduced' }));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  const state = await lift();
  expect(state.dim).toBe('rgba(0, 0, 0, 0.23)');
  expect(state.blur).toBe('none');
  expect(state.boxOpen).toBe(true);
});

test('Reduce Motion: the preview fades in with no scale', async () => {
  await mount(previewMarkup());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  const state = await lift();
  expect(state.boxOpen).toBe(true);
  expect(Number.parseFloat(state.scale === 'none' ? '1' : state.scale)).toBe(1);
  expect(state.opacity).toBe('1');
});

test('motion="none": the preview shows at once with no scale', async () => {
  await mount(previewMarkup('context-menu="apple" motion="none"'));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  const state = await lift();
  expect(state.boxOpen).toBe(true);
  expect(Number.parseFloat(state.scale === 'none' ? '1' : state.scale)).toBe(1);
});

test('light dismiss: a click on the dimmed page closes the menu, the dim and the preview', async () => {
  await mount(previewMarkup());
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await settled();
  await page.mouse.click(20, 600);
  await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
  const state = await lift();
  expect(state.boxOpen).toBe(false);
  // The backdrop belongs to the open popover: closed, it is not rendered (nothing of the dim is left in the top layer).
  expect(await page.evaluate(() => document.getElementById('cm')!.matches(':popover-open'))).toBe(false);
});

test('Esc and a chosen item remove the dim and the preview', async () => {
  await mount(previewMarkup());
  for (const close of ['Escape', 'Enter']) {
    await page.click('#note', { button: 'right' });
    await waitOpen();
    await waitFocus('copy');
    expect((await lift()).boxOpen).toBe(true);
    await page.keyboard.press(close);
    await page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));
    expect((await lift()).boxOpen).toBe(false);
    expect(await isOpen()).toBe(false);
  }
});

test('the preview is aria-hidden, inert and takes no focus; the first menu item keeps it', async () => {
  await mount(previewMarkup(), );
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await waitFocus('copy');
  const info = await page.evaluate(() => {
    const box = document.getElementById('cm')!.shadowRoot!.querySelector<HTMLElement>('.preview')!;
    const content = document.getElementById('pv')!;
    return { hidden: box.getAttribute('aria-hidden'), inert: box.inert, focusable: content.tabIndex, hit: document.elementFromPoint(box.getBoundingClientRect().x + 4, box.getBoundingClientRect().y + 4)?.id ?? '' };
  });
  expect(info.hidden).toBe('true');
  expect(info.inert).toBe(true);
  expect(info.focusable).toBe(-1);
  expect(info.hit).not.toBe('pv');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('pv');
});

test('the preview opens next to the menu on the keyboard path and in right-to-left text', async () => {
  await mount(previewMarkup('context-menu="apple"', ['<div dir="rtl">', '</div>']));
  await page.focus('#note');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  await settled();
  const [box, target] = await page.evaluate(() => [document.getElementById('cm')!.shadowRoot!.querySelector('.preview')!, document.getElementById('note')!].map((el) => el.getBoundingClientRect().toJSON()));
  expect(Math.abs(box!.x + box!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(20);
  expect(Math.abs(box!.y + box!.height / 2 - (target!.y + target!.height / 2))).toBeLessThan(20);
});

test('right-to-left: a right click opens the menu from the pointer toward the inline start (left)', async () => {
  await mount(markup('', ['<div dir="rtl">', '</div>']));
  const box = (await page.locator('#note').boundingBox())!;
  const at = { x: box.x + 150, y: box.y + 30 };
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await waitOpen();
  await settled();
  const rect = await menuRect();
  expect(Math.abs(rect.x + rect.width - at.x)).toBeLessThan(2);
});

test('forced colours: the preview has a border and the dim and blur are gone', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(previewMarkup());
  await page.focus('#note');
  await page.keyboard.press('Shift+F10');
  await waitOpen();
  await settled();
  const look = await lift();
  expect(look.blur).toBe('none');
  // Alpha 0: forced colours swaps the channels of `transparent`.
  expect(look.dim).toMatch(/, 0\)$|^transparent$/);
  const border = await page.evaluate(() => {
    const style = getComputedStyle(document.getElementById('cm')!.shadowRoot!.querySelector('.preview')!);
    return { style: style.borderTopStyle, width: style.borderTopWidth };
  });
  expect(border).toEqual({ style: 'solid', width: '1px' });
});

// The browser menu and the accessible name

const triggerId = (): Promise<string | undefined> => page.evaluate(() => (document.getElementById('cm') as unknown as { trigger: Element | null }).trigger?.id);
const closed = (): Promise<unknown> => page.waitForFunction(() => !document.getElementById('cm')!.matches(':popover-open'));

test('a right click on a second row while open cancels the browser menu and opens for that row', async () => {
  for (const attrs of ['', 'context-menu="apple"']) {
    await mount(LIST.replace('targets=".row"', `targets=".row" ${attrs}`));
    await watchContextMenu();
    await page.click('#row1', { button: 'right', position: { x: 5, y: 5 } });
    await waitOpen();
    await settled();
    // Left of the menu that row 1 opened, so the pointer is on the row (or the dim over it), not on the menu.
    const row = (await page.locator('#row2').boundingBox())!;
    const menu = await menuRect();
    const x = row.x + 2;
    expect(x < menu.x || row.y + row.height - 3 < menu.y).toBe(true);
    await page.mouse.click(x, row.y + row.height - 3, { button: 'right' });
    await page.waitForTimeout(200);
    expect(await cancelled()).toBe(true);
    expect(await isOpen()).toBe(true);
    expect(await triggerId()).toBe('row2');
  }
});

test('apple: the contextmenu that follows our own long press is cancelled and leaves the menu where it is', async () => {
  await mount(markup('context-menu="apple"'));
  await holdOn('#note');
  await waitOpen();
  await settled();
  const before = await menuRect();
  const prevented = await page.evaluate(() => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: 310, clientY: 210 });
    document.getElementById('note')!.dispatchEvent(event);
    return event.defaultPrevented;
  });
  await page.mouse.up();
  await settled();
  expect(prevented).toBe(true);
  expect(await isOpen()).toBe(true);
  // WebKit may still report a fraction of the open scale: compare to the pixel.
  const after = await menuRect();
  expect(Math.abs(after.x - before.x)).toBeLessThan(1);
  expect(Math.abs(after.y - before.y)).toBeLessThan(1);
});

test('a cancelled beforetoggle opens nothing and keeps the browser menu', async () => {
  await mount(markup());
  await page.evaluate(() => document.getElementById('cm')!.addEventListener('beforetoggle', (event) => event.preventDefault()));
  await watchContextMenu();
  await page.click('#note', { button: 'right' });
  expect(await isOpen()).toBe(false);
  expect(await cancelled()).toBe(false);
});

test('no visible enabled item: nothing opens and the browser menu stays; items enabled in beforetoggle count', async () => {
  await mount(markup());
  await page.evaluate(() => {
    document.getElementById('cm')!.innerHTML =
      '<glass-menu-item id="a" disabled>A</glass-menu-item><glass-menu-item id="b" hidden>B</glass-menu-item>';
  });
  await watchContextMenu();
  await page.click('#note', { button: 'right' });
  await closed();
  expect(await cancelled()).toBe(false);
  await page.evaluate(() => {
    document.getElementById('cm')!.addEventListener('beforetoggle', (event) => {
      if ((event as Event & { newState: string }).newState === 'open') document.getElementById('a')!.removeAttribute('disabled');
    });
  });
  await page.click('#note', { button: 'right' });
  await waitOpen();
  expect(await cancelled()).toBe(true);
});

test('apple: a long press on an editable element inside the target opens nothing', async () => {
  await mount(markup('context-menu="apple"').replace('>A note</div>', '><input id="field" aria-label="Field" style="width:180px;height:80px"></div>'));
  await holdOn('#field');
  expect(await isOpen()).toBe(false);
  await page.mouse.up();
});

test('apple: a long press finds the targets and the editable elements inside a shadow root', async () => {
  await mount('<div id="shell"></div>');
  await page.evaluate((items) => {
    const root = document.getElementById('shell')!.attachShadow({ mode: 'open' });
    root.innerHTML = `<div id="list" style="position:absolute;left:100px;top:100px;width:300px">
        <div class="row" style="height:60px">One</div>
        <div class="row" style="height:60px"><input aria-label="Field" style="height:40px"></div>
      </div>
      <glass-context-menu id="inside" for="list" targets=".row" label="Row" context-menu="apple">${items}</glass-context-menu>`;
  }, ITEMS);
  const open = (): Promise<boolean> => page.evaluate(() => document.getElementById('shell')!.shadowRoot!.getElementById('inside')!.matches(':popover-open'));
  await holdOn('#shell input');
  expect(await open()).toBe(false);
  await page.mouse.up();
  await holdOn('#shell .row >> nth=0');
  expect(await open()).toBe(true);
  await page.mouse.up();
});

test('apple: with nested targets a long press opens the menu of the innermost one only', async () => {
  await mount(`<div id="outer" style="position:absolute;left:100px;top:100px;width:300px;height:300px">
      <div id="inner" style="width:150px;height:100px">Inner</div>
    </div>
    <glass-context-menu id="cm" for="inner" label="Inner" context-menu="apple">${ITEMS}</glass-context-menu>
    <glass-context-menu id="om" for="outer" label="Outer" context-menu="apple"><glass-menu-item>Out</glass-menu-item></glass-context-menu>`);
  const open = (): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll('glass-context-menu:popover-open')].map((menu) => menu.id));
  // A finger: the browser sends no `pointerleave` to the outer element when the first menu covers the page, as it does for a mouse.
  await page.evaluate(() => {
    const box = document.getElementById('inner')!.getBoundingClientRect();
    document.getElementById('inner')!.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, composed: true, clientX: box.x + 20, clientY: box.y + 20 }),
    );
  });
  await page.waitForTimeout(700);
  expect(await open()).toEqual(['cm']);
  await page.keyboard.press('Escape');
  await closed();
  // Outside the inner target the outer menu still answers.
  await page.mouse.move(350, 350);
  await page.mouse.down();
  await page.waitForTimeout(700);
  expect(await open()).toEqual(['om']);
  await page.mouse.up();
});

test('apple: an inner menu with no enabled items leaves the long press to the outer menu', async () => {
  for (const items of ['<glass-menu-item disabled>Off</glass-menu-item>', '']) {
    await mount(`<div id="outer" style="position:absolute;left:100px;top:100px;width:300px;height:300px">
        <div id="inner" style="width:150px;height:100px">Inner</div>
      </div>
      <glass-context-menu id="cm" for="inner" label="Inner" context-menu="apple">${items}</glass-context-menu>
      <glass-context-menu id="om" for="outer" label="Outer" context-menu="apple"><glass-menu-item>Out</glass-menu-item></glass-context-menu>`);
    await page.evaluate(() => {
      const box = document.getElementById('inner')!.getBoundingClientRect();
      document.getElementById('inner')!.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, composed: true, clientX: box.x + 20, clientY: box.y + 20 }),
      );
    });
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => [...document.querySelectorAll('glass-context-menu:popover-open')].map((menu) => menu.id))).toEqual(['om']);
  }
});

test('a submenu hides disabled items and shows no shortcuts, as its context menu does (S19-n)', async () => {
  await mount(markup());
  await page.evaluate(() => {
    window.glassContextMenu.defineMenu();
    document.getElementById('cm')!.innerHTML = `<glass-menu-item id="more">More<glass-menu slot="submenu" id="sub" label="More">
      <glass-menu-item id="on" shortcut="mod+e">On</glass-menu-item><glass-menu-item id="off" disabled>Off</glass-menu-item></glass-menu></glass-menu-item>`;
  });
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await waitFocus('more');
  await page.keyboard.press('ArrowRight');
  await waitFocus('on');
  const result = await page.evaluate(() => ({
    hidden: document.getElementById('off')!.matches(':state(menu-hidden)'),
    shortcut: document.getElementById('on')!.shadowRoot!.querySelector('glass-kbd') !== null,
  }));
  expect(result).toEqual({ hidden: true, shortcut: false });
});

test('without a label the menu is named by its trigger, on a pointer open too', async () => {
  await mount(markup().replace(' label="Note"', ''));
  await page.click('#note', { button: 'right' });
  await waitOpen();
  await waitFocus('copy');
  const names = await page.evaluate(() => {
    const box = document.getElementById('cm')!.shadowRoot!.querySelector('.menu') as Element & { ariaLabelledByElements?: Element[] | null };
    return box.ariaLabelledByElements?.map((element) => element.id) ?? [];
  });
  expect(names).toEqual(['note']);
});
