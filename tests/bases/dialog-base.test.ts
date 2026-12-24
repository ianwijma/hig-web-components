// GlassDialogBase (S11): open / closedby / returnValue, show / close / requestClose, the cancel guard, forwarded toggle
// events, commandfor commands, label wiring, focus return and scroll lock. Runs through a concrete test dialog.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium. Run with Bun 1.4.5.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassDialogTest } from './dialog-base-fixture';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let pageErrors: string[];
let warnings: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./dialog-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  page = await context.newPage();
  // Shorter than the 5 s of a test, so a wait that never ends fails its own test and does not hold the next ones.
  page.setDefaultTimeout(3000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

type Dlg = GlassDialogTest;

/** Defines the element and puts markup on the page. Waits for the first render of every dialog. */
async function mount(markup = '<glass-dialog-test id="a" aria-label="Test"></glass-dialog-test>'): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassDialog.define();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<Dlg>('glass-dialog-test')].map((el) => el.updateComplete));
  }, markup);
}

/** Runs a function on the dialog with this id in the page. */
function onDialog<T>(fn: (el: Dlg) => T, id = 'a'): Promise<Awaited<T>> {
  return page.evaluate(`(async () => { const el = document.getElementById(${JSON.stringify(id)}); return (${fn.toString()})(el); })()`) as Promise<Awaited<T>>;
}

const nativeOpen = (id = 'a'): Promise<boolean> => onDialog((el) => el.shadowRoot!.querySelector('dialog')!.open, id);
const events = (id = 'a'): Promise<string[]> => onDialog((el) => [...el.events], id);
const calls = (id = 'a'): Promise<string[]> => onDialog((el) => [...el.calls], id);

/** Waits until the dialog has closed: the native dialog is closed and the host fired `close`. */
const closed = (id = 'a'): Promise<unknown> =>
  page.waitForFunction((id) => {
    const host = document.getElementById(id) as Dlg;
    return !host.shadowRoot!.querySelector('dialog')!.open && host.events.some((entry) => entry.startsWith('close'));
  }, id);

/** The id of the focused element, looking through shadow roots. */
const activeId = (): Promise<string | null> =>
  page.evaluate(() => {
    let element: Element | null = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return element ? element.id || element.tagName : null;
  });

/** Lets the exit motion and the queued toggle events pass. */
const settle = (): Promise<unknown> => page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 80)));

// Open, close and the state

test('an open attribute in markup opens the dialog as a modal when the element connects', async () => {
  await mount('<glass-dialog-test id="a" aria-label="Test" open></glass-dialog-test>');
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
  expect(await nativeOpen()).toBe(true);
  expect(await onDialog((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
  expect(await onDialog((el) => el.open)).toBe(true);
  expect(await calls()).toEqual(['didOpen']);
});

test('show() opens, close() closes, and open follows (false from the start of the exit motion)', async () => {
  await mount();
  expect(await onDialog((el) => el.show())).toBe(true);
  expect(await onDialog((el) => [el.open, el.hasAttribute('open')])).toEqual([true, true]);
  // Hold the exit open to look at the state in the middle of it.
  await onDialog((el) => {
    el.exitMotionTest = () => new Promise((resolve) => setTimeout(resolve, 150));
    void el.close();
  });
  expect(await onDialog((el) => [el.open, el.hasAttribute('open'), el.layerOpen, el.shadowRoot!.querySelector('dialog')!.open])).toEqual([false, false, false, true]);
  expect(await calls()).toEqual(['didOpen', 'exitMotion:false']);
  await closed();
  expect(await calls()).toEqual(['didOpen', 'exitMotion:false', 'didClose']);
  expect(await nativeOpen()).toBe(false);
});

test('open = true and open = false open and close the dialog (no cancel on the way out)', async () => {
  await mount();
  await onDialog((el) => {
    el.open = true;
  });
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
  await onDialog((el) => {
    el.open = false;
  });
  await closed();
  expect(await events()).not.toContain('cancel');
  expect(await events()).toContain('close:');
  expect(await onDialog((el) => el.open)).toBe(false);
});

test('show() resolves false when beforetoggle of the open is prevented, and open goes back to false', async () => {
  await mount('<glass-dialog-test id="a" aria-label="Test" refuse-open></glass-dialog-test>');
  expect(await onDialog((el) => el.show())).toBe(false);
  expect(await nativeOpen()).toBe(false);
  expect(await onDialog((el) => el.open)).toBe(false);
  expect(await calls()).toEqual([]);
  await onDialog((el) => {
    el.open = true;
  });
  await settle();
  expect(await onDialog((el) => [el.open, el.hasAttribute('open')])).toEqual([false, false]);
});

test('requestClose() goes through the cancel guard: a prevented cancel keeps it open and resolves false', async () => {
  await mount('<glass-dialog-test id="a" aria-label="Test" guard></glass-dialog-test>');
  await onDialog((el) => el.show());
  expect(await onDialog((el) => el.requestClose('x'))).toBe(false);
  expect(await events()).toContain('cancel');
  expect(await onDialog((el) => [el.open, el.layerOpen])).toEqual([true, true]);
  // Without the guard it closes, and the return value arrives.
  await onDialog((el) => el.removeAttribute('guard'));
  expect(await onDialog((el) => el.requestClose('x'))).toBe(true);
  await closed();
  expect(await onDialog((el) => el.returnValue)).toBe('x');
  expect(await events()).toContain('close:x');
});

test('close() does not ask: the guard is not called, the return value is kept, and a second open clears it', async () => {
  await mount('<glass-dialog-test id="a" aria-label="Test" guard></glass-dialog-test>');
  await onDialog((el) => el.show());
  expect(await onDialog((el) => el.close('done'))).toBe(true);
  await closed();
  expect(await events()).not.toContain('cancel');
  expect(await onDialog((el) => el.returnValue)).toBe('done');
  await onDialog((el) => el.show());
  expect(await onDialog((el) => el.returnValue)).toBe('');
});

test('the done button of the content closes with its value', async () => {
  await mount();
  await onDialog((el) => el.show());
  await page.evaluate(() => (document.getElementById('a')!.shadowRoot!.getElementById('done') as HTMLButtonElement).click());
  await closed();
  expect(await onDialog((el) => el.returnValue)).toBe('done');
});

test('closedBy: the default is closerequest, the property reaches the native closedby, and an invalid value falls back', async () => {
  await mount();
  expect(await onDialog((el) => el.closedBy)).toBe('closerequest');
  const native = (): Promise<string | null> => onDialog((el) => el.shadowRoot!.querySelector('dialog')!.getAttribute('closedby'));
  await onDialog((el) => el.show());
  // Engines without the native attribute have nothing to mirror to.
  const has = await page.evaluate(() => 'closedBy' in HTMLDialogElement.prototype);
  if (has) expect(await native()).toBe('closerequest');
  await onDialog((el) => el.close());
  await closed();
  await onDialog((el) => {
    el.closedBy = 'none';
  });
  await onDialog((el) => el.show());
  if (has) expect(await native()).toBe('none');
  // Esc does not close a `none` dialog, and does not ask the guard either.
  await page.keyboard.press('Escape');
  await settle();
  expect(await onDialog((el) => el.layerOpen)).toBe(true);
  await onDialog((el) => el.close());
  await closed();
  await onDialog((el) => {
    (el as { closedBy: string }).closedBy = 'bogus';
  });
  await onDialog((el) => el.show());
  if (has) expect(await native()).toBe('closerequest');
});

test('Esc asks for a close with closerequest: the host sees cancel, then close', async () => {
  await mount();
  await onDialog((el) => el.show());
  await page.keyboard.press('Escape');
  await closed();
  expect((await events()).filter((entry) => entry === 'cancel' || entry.startsWith('close'))).toEqual(['cancel', 'close:']);
});

// Early properties (before define, before the first render, the same task)

test('properties set before define() apply when the element upgrades, and open opens it', async () => {
  await page.evaluate(() => {
    const el = document.createElement('glass-dialog-test') as Dlg;
    el.id = 'a';
    el.setAttribute('aria-label', 'Test');
    el.open = true;
    el.closedBy = 'none';
    el.returnValue = 'early';
    document.body.append(el);
    // Not defined yet: nothing happened.
    window.glassDialog.define();
  });
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
  expect(await onDialog((el) => el.closedBy)).toBe('none');
  expect(await onDialog((el) => el.hasAttribute('open'))).toBe(true);
  // The open cleared the early value, like any open.
  expect(await onDialog((el) => el.returnValue)).toBe('');
});

test('returnValue set before define() is kept when the dialog does not open', async () => {
  await page.evaluate(() => {
    const el = document.createElement('glass-dialog-test') as Dlg;
    el.id = 'a';
    el.returnValue = 'early';
    document.body.append(el);
    window.glassDialog.define();
  });
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).hasUpdated);
  expect(await onDialog((el) => el.returnValue)).toBe('early');
  // An own data property would still say "early": the accessor of the class is back in charge.
  await onDialog((el) => el.show());
  await onDialog((el) => el.close('later'));
  await closed();
  expect(await onDialog((el) => el.returnValue)).toBe('later');
});

test('a close listener added before define() (as React does) reads the returnValue and open of this close', async () => {
  await page.evaluate(() => {
    const el = document.createElement('glass-dialog-test') as Dlg;
    el.id = 'a';
    el.setAttribute('aria-label', 'Test');
    el.addEventListener('close', () => Object.assign(window, { __seen: [el.returnValue, el.open] }));
    document.body.append(el);
    window.glassDialog.define();
  });
  await onDialog((el) => el.show());
  await onDialog((el) => el.close('mine'));
  await closed();
  expect(await page.evaluate(() => (window as unknown as { __seen: unknown }).__seen)).toEqual(['mine', false]);
});

test('open set before the first render and in the same task as creation opens after the render', async () => {
  await page.evaluate(() => {
    window.glassDialog.define();
    const el = document.createElement('glass-dialog-test') as Dlg;
    el.id = 'a';
    el.setAttribute('aria-label', 'Test');
    document.body.append(el);
    // The same task, before the render: nothing has rendered yet.
    el.open = true;
  });
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
  expect(await nativeOpen()).toBe(true);
});

test('show() in the same task as creation waits for the render and opens', async () => {
  const result = await page.evaluate(async () => {
    window.glassDialog.define();
    const el = document.createElement('glass-dialog-test') as Dlg;
    el.setAttribute('aria-label', 'Test');
    document.body.append(el);
    const opened = await el.show();
    return [opened, el.layerOpen, el.open];
  });
  expect(result).toEqual([true, true, true]);
});

test('show() then close() in the same task ends closed', async () => {
  await mount();
  const state = await onDialog(async (el) => {
    const shown = el.show();
    const closing = el.close();
    await Promise.all([shown, closing]);
    return [el.layerOpen, el.open];
  });
  expect(state).toEqual([false, false]);
  await settle();
  expect(await nativeOpen()).toBe(false);
});

test('show() twice runs didOpen once; reopening during the exit motion takes the motion back and runs didOpen again', async () => {
  await mount();
  await onDialog(async (el) => {
    await Promise.all([el.show(), el.show()]);
  });
  expect(await calls()).toEqual(['didOpen']);
  await onDialog((el) => {
    el.exitMotionTest = () => new Promise((resolve) => setTimeout(resolve, 300));
    void el.close();
  });
  expect(await onDialog((el) => el.show())).toBe(true);
  expect(await calls()).toEqual(['didOpen', 'exitMotion:false', 'didOpen']);
  expect(await onDialog((el) => [el.open, el.layerOpen])).toEqual([true, true]);
});

// beforetoggle and toggle

test('beforetoggle and toggle reach the host as ToggleEvents; the open one is cancelable, the close one is not', async () => {
  await mount();
  await onDialog((el) => el.show());
  await settle();
  await onDialog((el) => el.close());
  await closed();
  await settle();
  expect((await events()).filter((entry) => /toggle/.test(entry))).toEqual([
    'beforetoggle:closed>open:true',
    'toggle:closed>open:false',
    'beforetoggle:open>closed:false',
    'toggle:open>closed:false',
  ]);
});

test('the native toggle events of the inner dialog stop at the shadow root (the host listener sees one of each)', async () => {
  await mount();
  const seen = await onDialog(async (el) => {
    const types: string[] = [];
    el.addEventListener('toggle', (event) => types.push(`${event.type}:${event.target === el}:${event.composedPath().length > 0}`));
    await el.show();
    await new Promise((resolve) => setTimeout(resolve, 80));
    return types;
  });
  expect(seen).toEqual(['toggle:true:true']);
});

// Commands

test('commandfor buttons: --show, --show-modal, --request-close and --close (with the button value)', async () => {
  await mount(`<button id="open" commandfor="a" command="--show">Open</button>
    <button id="open2" commandfor="a" command="--show-modal">Open</button>
    <button id="ask" commandfor="a" command="--request-close" value="asked">Ask</button>
    <button id="shut" commandfor="a" command="--close" value="shut">Close</button>
    <glass-dialog-test id="a" aria-label="Test" guard></glass-dialog-test>`);
  await page.click('#open');
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
  // The dialog is modal now: the buttons behind it are out of reach for a click, so the page clicks them in code.
  await page.evaluate(() => (document.getElementById('ask') as HTMLButtonElement).click());
  await settle();
  // The guard of the fixture refused it.
  expect(await onDialog((el) => el.layerOpen)).toBe(true);
  expect(await events()).toContain('cancel');
  await page.evaluate(() => (document.getElementById('shut') as HTMLButtonElement).click());
  await closed();
  expect(await onDialog((el) => el.returnValue)).toBe('shut');
  await page.evaluate(() => (document.getElementById('open2') as HTMLButtonElement).click());
  await page.waitForFunction(() => (document.getElementById('a') as Dlg).layerOpen);
});

test('the built-in command names do not reach a custom element in this engine, so only the -- names are handled', async () => {
  // The reason for the custom names. If an engine starts sending the built-in ones, this test says so.
  await mount(`<button id="b" commandfor="a" command="show-modal">Open</button><glass-dialog-test id="a" aria-label="Test"></glass-dialog-test>`);
  const received = await page.evaluate(() => {
    const log: string[] = [];
    document.getElementById('a')!.addEventListener('command', (event) => log.push((event as Event & { command: string }).command));
    (document.getElementById('b') as HTMLButtonElement).click();
    return log;
  });
  expect(received).toEqual([]);
  expect(await onDialog((el) => el.layerOpen)).toBe(false);
});

// Labelling

test('aria-label, aria-labelledby and aria-describedby of the host are wired onto the dialog, and they stay current', async () => {
  await mount(`<span id="title">Title</span><span id="desc">Description</span>
    <glass-dialog-test id="a" aria-label="Named"></glass-dialog-test>`);
  const dialogName = (): Promise<{ label: string | null; labelledBy: string | undefined; describedBy: string | undefined }> =>
    onDialog((el) => {
      const dialog = el.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[]; ariaDescribedByElements?: Element[] };
      return {
        label: dialog.getAttribute('aria-label'),
        labelledBy: dialog.ariaLabelledByElements?.map((element) => element.id).join(' '),
        describedBy: dialog.ariaDescribedByElements?.map((element) => element.id).join(' '),
      };
    });
  expect((await dialogName()).label).toBe('Named');
  await onDialog((el) => {
    el.setAttribute('aria-labelledby', 'title');
    el.setAttribute('aria-describedby', 'desc');
  });
  await page.waitForFunction(() => document.getElementById('a')!.shadowRoot!.querySelector('dialog')!.hasAttribute('aria-label') === false);
  expect(await dialogName()).toEqual({ label: null, labelledBy: 'title', describedBy: 'desc' });
});

test('a dialog without a name warns once when it opens; a named one does not', async () => {
  await mount('<glass-dialog-test id="a"></glass-dialog-test><glass-dialog-test id="b" aria-label="Named"></glass-dialog-test>');
  await onDialog((el) => el.show(), 'b');
  await onDialog((el) => el.close(), 'b');
  await closed('b');
  expect(warnings.filter((text) => /no accessible name/.test(text))).toEqual([]);
  await onDialog((el) => el.show());
  await onDialog((el) => el.close());
  await closed();
  await onDialog((el) => el.show());
  const named = warnings.filter((text) => /no accessible name/.test(text));
  expect(named.length).toBe(1);
  expect(named[0]).toContain('<glass-dialog-test>');
});

test('aria-labelledby that points at nothing counts as no name', async () => {
  await mount('<glass-dialog-test id="a" aria-labelledby="missing"></glass-dialog-test>');
  await onDialog((el) => el.show());
  expect(warnings.filter((text) => /no accessible name/.test(text)).length).toBe(1);
});

/** Role, name and description of the inner dialog of an element (element reflection, as the browser reads them). */
const dialogSemantics = (id: string): Promise<{ role: string | null; label: string | null; labelledBy: string; describedBy: string }> =>
  page.evaluate((id) => {
    const dialog = document.getElementById(id)!.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[] | null; ariaDescribedByElements?: Element[] | null };
    return {
      role: dialog.getAttribute('role'),
      label: dialog.getAttribute('aria-label'),
      labelledBy: (dialog.ariaLabelledByElements ?? []).map((element) => element.id).join(' '),
      describedBy: (dialog.ariaDescribedByElements ?? []).map((element) => element.id).join(' '),
    };
  }, id);

test('a subclass sets the role and names the dialog from its own title and message; host aria-label and aria-labelledby win', async () => {
  await page.evaluate(async () => {
    window.glassDialog.define();
    document.body.innerHTML = `<span id="host-title">From the host</span><span id="host-desc">Host description</span>
      <glass-alert-test id="al"></glass-alert-test><glass-dialog-test id="a" aria-label="Plain"></glass-dialog-test>`;
    await (document.getElementById('al') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    await (document.getElementById('a') as unknown as { updateComplete: Promise<unknown> }).updateComplete;
  });
  // The base keeps the native role.
  expect((await dialogSemantics('a')).role).toBeNull();
  // Nothing on the host: the subclass's own title and message.
  expect(await dialogSemantics('al')).toEqual({ role: 'alertdialog', label: null, labelledBy: 'title', describedBy: 'message' });
  await onDialog((el) => el.show(), 'al');
  expect(warnings.filter((text) => /no accessible name/.test(text))).toEqual([]);
  // Host aria-label wins over the own title.
  await onDialog((el) => el.setAttribute('aria-label', 'Host label'), 'al');
  await page.waitForFunction(() => document.getElementById('al')!.shadowRoot!.querySelector('dialog')!.getAttribute('aria-label') === 'Host label');
  expect(await dialogSemantics('al')).toEqual({ role: 'alertdialog', label: 'Host label', labelledBy: '', describedBy: 'message' });
  // Host aria-labelledby and aria-describedby win over both.
  await onDialog((el) => {
    el.setAttribute('aria-labelledby', 'host-title');
    el.setAttribute('aria-describedby', 'host-desc');
  }, 'al');
  await page.waitForFunction(() => !document.getElementById('al')!.shadowRoot!.querySelector('dialog')!.hasAttribute('aria-label'));
  expect(await dialogSemantics('al')).toEqual({ role: 'alertdialog', label: null, labelledBy: 'host-title', describedBy: 'host-desc' });
  // The host gives nothing again: back to the own title and message.
  await onDialog((el) => {
    el.removeAttribute('aria-label');
    el.removeAttribute('aria-labelledby');
    el.removeAttribute('aria-describedby');
  }, 'al');
  await page.waitForFunction(() => {
    const dialog = document.getElementById('al')!.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[] | null };
    return (dialog.ariaLabelledByElements ?? []).some((element) => element.id === 'title');
  });
  expect(await dialogSemantics('al')).toEqual({ role: 'alertdialog', label: null, labelledBy: 'title', describedBy: 'message' });
  // A title the subclass stops rendering names nothing any more (read after every render).
  await page.evaluate(async () => {
    const el = document.getElementById('al') as unknown as { noTitle: boolean; updateComplete: Promise<unknown> };
    el.noTitle = true;
    await el.updateComplete;
  });
  expect((await dialogSemantics('al')).labelledBy).toBe('');
});

// Focus, scroll lock, removal

test('focus goes into the dialog and returns to the opener on close', async () => {
  await mount('<button id="opener" type="button">Open</button><glass-dialog-test id="a" aria-label="Test"></glass-dialog-test>');
  await page.focus('#opener');
  await onDialog((el) => el.show());
  expect(await activeId()).toBe('first');
  await onDialog((el) => el.close());
  await closed();
  expect(await activeId()).toBe('opener');
});

test('the page scroll is locked while the dialog is open and the position is kept', async () => {
  await mount('<div style="height:3000px"></div><glass-dialog-test id="a" aria-label="Test"></glass-dialog-test>');
  await page.evaluate(() => window.scrollTo(0, 500));
  await onDialog((el) => el.show());
  await page.mouse.move(10, 10);
  await page.mouse.wheel(0, 400);
  await settle();
  expect(await page.evaluate(() => window.scrollY)).toBe(500);
  await onDialog((el) => el.close());
  await closed();
  expect(await page.evaluate(() => window.scrollY)).toBe(500);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => window.scrollY > 500);
});

test('removing the element while it is open lets go: no events, open false, didClose runs, scroll lock released', async () => {
  await mount('<div style="height:3000px"></div><glass-dialog-test id="a" aria-label="Test"></glass-dialog-test>');
  await onDialog((el) => el.show());
  const result = await onDialog(async (el) => {
    el.remove();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { open: el.open, calls: [...el.calls], events: [...el.events].filter((entry) => !/toggle/.test(entry)) };
  });
  expect(result).toEqual({ open: false, calls: ['didOpen', 'didClose'], events: [] });
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => window.scrollY > 0);
});

test('a closed dialog resolves requestClose() true and close() true without events', async () => {
  await mount();
  expect(await onDialog((el) => el.requestClose())).toBe(true);
  expect(await onDialog((el) => el.close())).toBe(true);
  expect(await events()).toEqual([]);
  expect(await calls()).toEqual([]);
});

test('importing the module registers nothing and the base has no tag', async () => {
  expect(await page.evaluate(() => customElements.get('glass-dialog-test') === undefined)).toBe(true);
  expect(await page.evaluate(() => customElements.get('glass-dialog-base') === undefined && customElements.get('glass-dialog') === undefined)).toBe(true);
});
