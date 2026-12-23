// glass-alert (S12, C4-16) and the alert() helper: role and name, choosing, Esc, focus, button layout and order, platform sizes, RTL, no custom events, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium. Run with Bun 1.4.5.
import { afterAll, afterEach, beforeAll, beforeEach, expect, setDefaultTimeout, test as bunTest } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassAlert } from '../../packages/core/src/index';

setDefaultTimeout(30_000);

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';
const test = (name: string, run: () => Promise<void>): void => bunTest(name, run, 30_000);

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
      lib: { entry: fileURLToPath(new URL('./alert-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--disable-gpu-rasterization'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

/** A phone: 390 by 844 with touch on, so the platform is iOS by itself. */
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true };
const DESKTOP: BrowserContextOptions = { viewport: { width: 900, height: 700 } };

async function openPage(options: BrowserContextOptions = PHONE): Promise<void> {
  await context?.close();
  context = await browser.newContext(options);
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  pageErrors = [];
  warnings = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

beforeEach(async () => {
  await openPage();
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await context.close();
});

const OK_CANCEL = `<glass-button button-role="cancel">Cancel</glass-button><glass-button button-role="primary">Delete</glass-button>`;

function alertMarkup(attributes = '', buttons = OK_CANCEL, extra = ''): string {
  // An attribute that is written twice keeps its first value, so `message` is the default only when the test brings none.
  const message = attributes.includes('message=') ? '' : 'message="You cannot undo this."';
  return `<button id="opener" type="button">Open</button><glass-alert id="a" platform="ios" heading="Delete the photo?" ${message} ${attributes}>${extra}${buttons}</glass-alert>`;
}

/** Defines the elements and puts markup on the page. */
async function mount(markup = alertMarkup()): Promise<void> {
  await page.evaluate(async (m) => {
    window.glassAlert.defineAll();
    document.body.style.margin = '0';
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll<GlassAlert>('glass-alert')].map((el) => el.updateComplete));
  }, markup);
}

function onAlert<T, A = undefined>(fn: (el: GlassAlert, arg: A) => T, arg?: A, id = 'a'): Promise<Awaited<T>> {
  return page.evaluate(
    `(async () => { const el = document.getElementById(${JSON.stringify(id)}); return (${fn.toString()})(el, ${JSON.stringify(arg ?? null)}); })()`,
  ) as Promise<Awaited<T>>;
}

/** Waits until the dialog stands still: the same box for a few frames. */
async function rest(): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const dialog = document.getElementById('a')!.shadowRoot!.querySelector('dialog')!;
        let last = '';
        let same = 0;
        const step = (): void => {
          const r = dialog.getBoundingClientRect();
          const now = `${r.left.toFixed(2)}|${r.width.toFixed(2)}|${getComputedStyle(dialog).opacity}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 6) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

async function open(): Promise<void> {
  expect(await onAlert((el) => el.show())).toBe(true);
  await rest();
}

const closed = (): Promise<unknown> =>
  page.waitForFunction(() => {
    const host = document.getElementById('a') as GlassAlert;
    return !host.shadowRoot!.querySelector('dialog')!.open && !host.hasAttribute('open');
  });

/** Logs the events of the alert on `window.__log`. */
async function record(): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById('a')!;
    const log: string[] = [];
    (window as unknown as { __log: string[] }).__log = log;
    for (const name of ['cancel', 'close', 'beforetoggle', 'toggle']) el.addEventListener(name, () => log.push(name));
  });
}

const log = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __log: string[] }).__log]);

/** The text of the deep active element, or its id. */
const active = (): Promise<string> =>
  page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const host = document.activeElement as HTMLElement | null;
    return host?.id || host?.textContent?.trim() || el?.localName || '';
  });

const rect = (selector: string): Promise<{ left: number; right: number; top: number; bottom: number; width: number; height: number }> =>
  page.evaluate((s) => {
    const r = document.querySelector(s)!.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  }, selector);

const stacked = (): Promise<boolean> => page.evaluate(() => (document.getElementById('a') as GlassAlert & { matches(s: string): boolean }).matches(':state(stacked)'));

const buttonBoxes = (): Promise<Array<{ text: string; left: number; top: number; width: number; height: number }>> =>
  page.evaluate(() =>
    [...document.querySelectorAll('glass-alert > glass-button')].map((b) => {
      const r = b.getBoundingClientRect();
      return { text: b.textContent!.trim(), left: r.left, top: r.top, width: r.width, height: r.height };
    }),
  );

// Role, name and description

test('the dialog is an alertdialog, named by the heading and described by the message', async () => {
  await mount();
  await open();
  const info = await onAlert((el) => {
    const dialog = el.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[]; ariaDescribedByElements?: Element[] };
    return {
      role: dialog.getAttribute('role'),
      modal: dialog.matches(':modal'),
      name: dialog.ariaLabelledByElements?.map((e) => e.textContent!.trim()).join(' '),
      description: dialog.ariaDescribedByElements?.map((e) => e.textContent!.trim()).join(' '),
    };
  });
  expect(info).toEqual({ role: 'alertdialog', modal: true, name: 'Delete the photo?', description: 'You cannot undo this.' });
});

test('slots override the attributes, and a missing message is not part of the description', async () => {
  await mount(alertMarkup('message=""', OK_CANCEL, '<span slot="heading">Rich <b>heading</b></span>'));
  await open();
  const info = await onAlert((el) => {
    const dialog = el.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[]; ariaDescribedByElements?: Element[] };
    const heading = el.shadowRoot!.querySelector('slot[name="heading"]') as HTMLSlotElement;
    return {
      assigned: heading.assignedElements().map((e) => e.textContent),
      named: dialog.ariaLabelledByElements?.length,
      described: dialog.ariaDescribedByElements?.length ?? 0,
      messageHidden: (el.shadowRoot!.querySelector('.message') as HTMLElement).hidden,
    };
  });
  expect(info).toEqual({ assigned: ['Rich heading'], named: 1, described: 0, messageHidden: true });
});

test('aria-label on the host wins over the heading', async () => {
  await mount(alertMarkup('aria-label="Photo alert"'));
  await open();
  expect(await onAlert((el) => {
    const dialog = el.shadowRoot!.querySelector('dialog') as HTMLDialogElement & { ariaLabelledByElements?: Element[] };
    return { label: dialog.getAttribute('aria-label'), labelledBy: dialog.ariaLabelledByElements?.length ?? 0 };
  })).toEqual({ label: 'Photo alert', labelledBy: 0 });
});

test('development warnings: no heading, no buttons, more than three buttons', async () => {
  await mount('<glass-alert id="a" platform="ios"></glass-alert>');
  await onAlert((el) => el.show());
  await rest();
  expect(warnings.some((w) => /no heading/.test(w))).toBe(true);
  expect(warnings.some((w) => /no button/.test(w))).toBe(true);
  await openPage();
  const four = '<glass-button>One</glass-button><glass-button>Two</glass-button><glass-button>Three</glass-button><glass-button>Four</glass-button>';
  await mount(alertMarkup('', four));
  await open();
  expect(warnings.some((w) => /4 buttons/.test(w))).toBe(true);
});

// Choosing

test('a click on a button closes the alert with its value, or its trimmed text', async () => {
  await mount(alertMarkup('', '<glass-button value="no">Cancel</glass-button><glass-button>  Delete  </glass-button>'));
  await open();
  await record();
  await page.click('glass-button:last-child');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Delete');
  // Closing by a button asks nothing: no cancel.
  expect(await log()).not.toContain('cancel');
  expect(await log()).toContain('close');
  await open();
  await page.click('glass-button:first-child');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('no');
});

test('a disabled button, a loading button and a prevented click choose nothing', async () => {
  await mount(alertMarkup('', '<glass-button id="d" disabled>Disabled</glass-button><glass-button id="l" loading>Loading</glass-button><glass-button id="p">Prevented</glass-button><glass-button id="ok">Fine</glass-button>'));
  await open();
  await page.evaluate(() => document.getElementById('p')!.addEventListener('click', (event) => event.preventDefault()));
  await page.evaluate(() => {
    for (const id of ['d', 'l', 'p']) document.getElementById(id)!.click();
  });
  await page.waitForTimeout(100);
  expect(await onAlert((el) => el.open)).toBe(true);
  await page.evaluate(() => document.getElementById('ok')!.click());
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Fine');
});

test('a native button works as a choice too', async () => {
  await mount(alertMarkup('', '<button type="button" button-role="cancel">Nope</button><button type="button" value="yes">Yes</button>'));
  await open();
  await page.click('button[value="yes"]');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('yes');
});

test('native buttons: a destructive one is red, a disabled one is dimmed', async () => {
  await mount(alertMarkup('', '<button id="n">Keep</button><button id="r" button-role="destructive" disabled>Delete</button>'));
  await open();
  const looks = await page.evaluate(() => {
    const read = (id: string): string[] => {
      const style = getComputedStyle(document.getElementById(id)!);
      return [style.color, style.opacity];
    };
    const probe = document.createElement('span');
    probe.style.color = 'var(--glass-color-red-text)';
    document.getElementById('a')!.append(probe);
    const red = getComputedStyle(probe).color;
    probe.remove();
    return { red, normal: read('n'), destructive: read('r') };
  });
  expect(looks.destructive).toEqual([looks.red, '0.5']);
  expect(looks.normal[0]).not.toBe(looks.red);
  expect(looks.normal[1]).toBe('1');
});

// Esc and the backdrop

test('Esc fires cancel and closes with the value of the cancel button', async () => {
  await mount();
  await open();
  await record();
  await page.keyboard.press('Escape');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Cancel');
  expect((await log())[0]).toBe('cancel');
  expect(await log()).toContain('close');
});

test('Esc without a cancel button does nothing: the alert stays open, no close event', async () => {
  await mount(alertMarkup('', '<glass-button>One</glass-button>'));
  await open();
  await record();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await onAlert((el) => ({ open: el.open, value: el.returnValue }))).toEqual({ open: true, value: '' });
  expect(await log()).not.toContain('close');
  // A button still answers it.
  await page.click('glass-button');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('One');
});

test('requestClose() without a value is refused without a cancel button; with a value or close(value) it closes', async () => {
  await mount(alertMarkup('', '<glass-button>One</glass-button>'));
  await open();
  expect(await onAlert((el) => el.requestClose())).toBe(false);
  expect(await onAlert((el) => el.open)).toBe(true);
  expect(await onAlert((el) => el.requestClose('x'))).toBe(true);
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('x');
  await open();
  expect(await onAlert((el) => el.close('y'))).toBe(true);
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('y');
});

test('requestClose("x") keeps its value; requestClose() without an argument takes the cancel button value', async () => {
  await mount();
  await open();
  expect(await onAlert((el) => el.requestClose('x'))).toBe(true);
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('x');
  await open();
  expect(await onAlert((el) => el.requestClose())).toBe(true);
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Cancel');
});

test('preventDefault on cancel keeps the alert open and the return value empty', async () => {
  await mount();
  await open();
  await onAlert((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  expect(await onAlert((el) => ({ open: el.open, value: el.returnValue }))).toEqual({ open: true, value: '' });
  await page.keyboard.press('Escape');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Cancel');
});

test('a click on the backdrop does not close the alert', async () => {
  await mount();
  await open();
  await page.mouse.click(5, 5);
  await page.waitForTimeout(200);
  expect(await onAlert((el) => el.open)).toBe(true);
});

// Focus

test('initial focus: autofocus, then primary, then cancel, then the first button', async () => {
  await mount();
  await open();
  expect(await active()).toBe('Delete');
  await onAlert((el) => el.close());
  await closed();

  await mount(alertMarkup('', '<glass-button>First</glass-button><glass-button button-role="cancel">Cancel</glass-button>'));
  await open();
  expect(await active()).toBe('Cancel');
  await onAlert((el) => el.close());
  await closed();

  await mount(alertMarkup('', '<glass-button>First</glass-button><glass-button>Second</glass-button>'));
  await open();
  expect(await active()).toBe('First');
  await onAlert((el) => el.close());
  await closed();

  await mount(alertMarkup('', '<glass-button button-role="primary">Primary</glass-button><glass-button id="auto" autofocus>Auto</glass-button>'));
  await open();
  expect(await active()).toBe('auto');
});

test('initial focus never lands on a destructive button while another enabled button exists', async () => {
  await mount(alertMarkup('', '<glass-button button-role="destructive">Delete</glass-button><glass-button>Keep</glass-button>'));
  await open();
  expect(await active()).toBe('Keep');
  await page.keyboard.press('Enter');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Keep');

  await mount(alertMarkup('', '<glass-button button-role="destructive">Delete</glass-button><glass-button disabled>Keep</glass-button>'));
  await open();
  expect(await active()).toBe('Delete');
});

test('a heading slot that is filled after the alert opened shows and names the dialog', async () => {
  await mount(`<glass-alert id="a" platform="ios"><span id="h" slot="heading"></span>${OK_CANCEL}</glass-alert>`);
  await open();
  expect(await onAlert((el) => el.shadowRoot!.querySelector<HTMLElement>('.heading')!.hidden)).toBe(true);
  await page.evaluate(() => {
    document.getElementById('h')!.textContent = 'Late heading';
  });
  await page.waitForFunction(() => !document.getElementById('a')!.shadowRoot!.querySelector<HTMLElement>('.heading')!.hidden);
  await page.getByRole('alertdialog', { name: 'Late heading' }).waitFor();
});

test('Return presses the focused default button', async () => {
  await mount();
  await open();
  await page.keyboard.press('Enter');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('Delete');
});

test('Tab cycles inside the alert and focus returns to the opener', async () => {
  await page.evaluate(() => undefined);
  await mount();
  await page.focus('#opener');
  await open();
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await active());
    await page.keyboard.press('Tab');
  }
  expect(new Set(seen).has('opener')).toBe(false);
  expect(new Set(seen).size).toBeLessThanOrEqual(3);
  await page.keyboard.press('Escape');
  await closed();
  await page.waitForFunction(() => document.activeElement?.id === 'opener');
});

// Layout

test('one and two short buttons sit side by side, three stack', async () => {
  await mount(alertMarkup('', '<glass-button>OK</glass-button>'));
  await open();
  expect(await stacked()).toBe(false);
  await onAlert((el) => el.close());
  await closed();

  await mount();
  await open();
  expect(await stacked()).toBe(false);
  const [a, b] = await buttonBoxes();
  expect(Math.abs(a!.top - b!.top)).toBeLessThan(1);
  expect(Math.abs(a!.width - b!.width)).toBeLessThan(1);
  await onAlert((el) => el.close());
  await closed();

  await mount(alertMarkup('', '<glass-button>One</glass-button><glass-button>Two</glass-button><glass-button>Three</glass-button>'));
  await open();
  expect(await stacked()).toBe(true);
  const boxes = await buttonBoxes();
  expect(boxes[1]!.top).toBeGreaterThan(boxes[0]!.top + boxes[0]!.height - 1);
});

test('two long labels stack', async () => {
  await mount(alertMarkup('', '<glass-button>Keep the original photo</glass-button><glass-button button-role="primary">Delete the photo for good</glass-button>'));
  await open();
  expect(await stacked()).toBe(true);
});

test('button-layout forces horizontal or vertical', async () => {
  await mount(alertMarkup('button-layout="vertical"'));
  await open();
  expect(await stacked()).toBe(true);
  await onAlert((el) => (el.buttonLayout = 'horizontal'));
  await page.waitForFunction(() => document.getElementById('a')!.matches(':state(stacked)') === false);
  const [a, b] = await buttonBoxes();
  expect(Math.abs(a!.top - b!.top)).toBeLessThan(1);
});

test('the cancel button leads side by side and is last when stacked, in LTR and RTL', async () => {
  const markup = '<glass-button button-role="primary">Delete</glass-button><glass-button button-role="cancel">Cancel</glass-button>';
  await mount(alertMarkup('', markup));
  await open();
  let boxes = await buttonBoxes();
  const cancel = boxes.find((b) => b.text === 'Cancel')!;
  const primary = boxes.find((b) => b.text === 'Delete')!;
  expect(cancel.left).toBeLessThan(primary.left);
  // The light DOM was not reordered.
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-alert > glass-button')].map((b) => b.textContent))).toEqual(['Delete', 'Cancel']);
  // RTL mirrors it.
  await page.evaluate(() => document.getElementById('a')!.setAttribute('dir', 'rtl'));
  await rest();
  boxes = await buttonBoxes();
  expect(boxes.find((b) => b.text === 'Cancel')!.left).toBeGreaterThan(boxes.find((b) => b.text === 'Delete')!.left);
  await page.evaluate(() => document.getElementById('a')!.removeAttribute('dir'));
  await onAlert((el) => (el.buttonLayout = 'vertical'));
  await page.waitForFunction(() => document.getElementById('a')!.matches(':state(stacked)'));
  boxes = await buttonBoxes();
  expect(boxes.find((b) => b.text === 'Cancel')!.top).toBeGreaterThan(boxes.find((b) => b.text === 'Delete')!.top);
});

test('a glass-button without variant and type gets bordered and button; given ones stay', async () => {
  await mount(alertMarkup('', '<glass-button id="x">Plain</glass-button><glass-button id="y" variant="glass" type="submit">Own</glass-button>'));
  await open();
  const info = await page.evaluate(() => ['x', 'y'].map((id) => [document.getElementById(id)!.getAttribute('variant'), document.getElementById(id)!.getAttribute('type')]));
  expect(info).toEqual([['bordered', 'button'], ['glass', 'submit']]);
});

// Platform

test('iOS: 300 wide, 48 high buttons, centred', async () => {
  await mount();
  await open();
  const box = await onAlert((el) => {
    const r = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    return { width: r.width, centre: r.left + r.width / 2, middle: r.top + r.height / 2 };
  });
  expect(Math.round(box.width)).toBe(300);
  expect(Math.abs(box.centre - 195)).toBeLessThan(1);
  expect(Math.abs(box.middle - 422)).toBeLessThan(2);
  expect((await buttonBoxes())[0]!.height).toBe(48);
  // The heading is 17 / 590, centred; the icon row is not shown.
  const text = await onAlert((el) => {
    const heading = getComputedStyle(el.shadowRoot!.querySelector('.heading')!);
    return { size: heading.fontSize, weight: heading.fontWeight, align: heading.textAlign, icon: getComputedStyle(el.shadowRoot!.querySelector('.icon')!).display };
  });
  expect(text).toEqual({ size: '17px', weight: '590', align: 'center', icon: 'none' });
});

test('macOS: 260 wide, 28 high buttons, the icon row and the small text', async () => {
  await openPage(DESKTOP);
  await mount(
    `<glass-alert id="a" platform="macos" heading="Delete the photo?" message="You cannot undo this.">
      <span slot="icon" style="display:block;width:64px;height:64px">I</span>
      <glass-button platform="macos" button-role="cancel">Cancel</glass-button><glass-button platform="macos" button-role="primary">Delete</glass-button>
    </glass-alert>`,
  );
  await open();
  const width = await onAlert((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().width);
  expect(Math.round(width)).toBe(260);
  expect((await buttonBoxes())[0]!.height).toBe(28);
  const text = await onAlert((el) => {
    const heading = getComputedStyle(el.shadowRoot!.querySelector('.heading')!);
    const message = getComputedStyle(el.shadowRoot!.querySelector('.message')!);
    return { heading: [heading.fontSize, heading.fontWeight], message: [message.fontSize, message.fontWeight], icon: el.shadowRoot!.querySelector('.icon')!.getBoundingClientRect().height };
  });
  expect(text.heading).toEqual(['13px', '700']);
  expect(text.message).toEqual(['11px', '400']);
  expect(text.icon).toBe(64);
});

test('the iOS scrim is the alert dim; macOS keeps the default scrim', async () => {
  await mount();
  const ios = await onAlert((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!).getPropertyValue('--glass-modal-scrim').trim());
  expect(ios).not.toBe('');
  await mount('<glass-alert id="a" platform="macos" heading="Hi"><glass-button>OK</glass-button></glass-alert>');
  expect(await onAlert((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!).getPropertyValue('--glass-modal-scrim').trim())).toBe('');
});

test('a narrow window keeps the alert inside it, and a long message scrolls inside', async () => {
  await openPage({ viewport: { width: 260, height: 300 }, hasTouch: true });
  await mount(alertMarkup('message="' + 'A long message. '.repeat(60) + '"'));
  await open();
  const info = await onAlert((el) => {
    const r = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
    const text = el.shadowRoot!.querySelector('.text') as HTMLElement;
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, scrolls: text.scrollHeight > text.clientHeight };
  });
  expect(info.left).toBeGreaterThanOrEqual(0);
  expect(info.right).toBeLessThanOrEqual(260);
  expect(info.top).toBeGreaterThanOrEqual(0);
  expect(info.bottom).toBeLessThanOrEqual(300);
  expect(info.scrolls).toBe(true);
});

test('Reduce Motion keeps the fade and drops the scale; motion none has no transition', async () => {
  await openPage({ ...PHONE, reducedMotion: 'reduce' });
  await mount(alertMarkup('motion="auto"'));
  expect(await onAlert((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!).getPropertyValue('--_from-scale').trim())).toBe('1');
  await openPage();
  await mount(alertMarkup('motion="none"'));
  await open();
  expect(await onAlert((el) => getComputedStyle(el.shadowRoot!.querySelector('dialog')!).transitionDuration)).toBe('0s');
});

// Events

test('only native events reach the host', async () => {
  await mount();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    const el = document.getElementById('a')!;
    for (const name of ['glass-alert', 'glass-close', 'glass-choose', 'glass-change', 'choose', 'change', 'input'] ) el.addEventListener(name, () => seen.push(name));
  });
  await open();
  await page.click('glass-button:last-child');
  await closed();
  expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([]);
});

// The helper

test('alert(): resolves with the chosen value, removes the element, defines the tags', async () => {
  expect(await page.evaluate(() => [customElements.get('glass-alert'), customElements.get('glass-button')].map(Boolean))).toEqual([false, false]);
  await page.evaluate(() => {
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({
      heading: 'Delete?',
      message: 'Sure?',
      actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive', value: 'delete' }],
      settings: { platform: 'ios' },
    });
  });
  await page.waitForSelector('glass-alert[open]');
  expect(await page.evaluate(() => [customElements.get('glass-alert'), customElements.get('glass-button'), customElements.get('glass-surface')].map(Boolean))).toEqual([true, true, true]);
  const info = await page.evaluate(() => {
    const el = document.querySelector('glass-alert')!;
    return { heading: el.getAttribute('heading') ?? (el as GlassAlert).heading, platform: el.getAttribute('platform'), buttons: [...el.querySelectorAll('glass-button')].map((b) => [b.textContent, b.getAttribute('value'), b.getAttribute('button-role')]) };
  });
  expect(info.platform).toBe('ios');
  expect(info.buttons).toEqual([['Cancel', 'Cancel', 'cancel'], ['Delete', 'delete', 'destructive']]);
  await rest2();
  await page.click('glass-button[value="delete"]');
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBe('delete');
  await page.waitForFunction(() => document.querySelector('glass-alert') === null);
});

/** Waits for the one alert of a helper test to stand still. */
async function rest2(): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const dialog = document.querySelector('glass-alert')!.shadowRoot!.querySelector('dialog')!;
        let last = '';
        let same = 0;
        const step = (): void => {
          const now = `${dialog.getBoundingClientRect().width.toFixed(2)}|${getComputedStyle(dialog).opacity}`;
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 6) resolve();
          else requestAnimationFrame(step);
        };
        step();
      }),
  );
}

test('alert(): the default action is OK, glassAlert is the same function', async () => {
  expect(await page.evaluate(() => window.glassAlert.alert === window.glassAlert.glassAlert)).toBe(true);
  await page.evaluate(() => {
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({ heading: 'Saved' });
  });
  await page.waitForSelector('glass-alert[open]');
  expect(await page.evaluate(() => document.querySelector('glass-button')!.getAttribute('button-role'))).toBe('primary');
  await rest2();
  await page.click('glass-button');
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBe('OK');
});

test('alert(): with a single OK action Esc leaves it open, a click resolves OK', async () => {
  await page.evaluate(() => {
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({ heading: 'Saved' });
  });
  await page.waitForSelector('glass-alert[open]');
  await rest2();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('glass-alert')?.hasAttribute('open'))).toBe(true);
  await page.click('glass-button');
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBe('OK');
  await page.waitForFunction(() => document.querySelector('glass-alert') === null);
});

test('alert(): Esc with a cancel action resolves its value', async () => {
  await page.evaluate(() => {
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({
      heading: 'Leave?',
      actions: [{ label: 'Stay', role: 'cancel', value: 'stay' }, { label: 'Leave', role: 'primary' }],
    });
  });
  await page.waitForSelector('glass-alert[open]');
  await rest2();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBe('stay');
});

test('alert(): abort closes it and resolves null; an aborted signal never opens; the container is used', async () => {
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="box"></div>';
    const controller = new AbortController();
    (window as unknown as { __c: AbortController }).__c = controller;
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({ heading: 'Wait', container: document.getElementById('box')!, signal: controller.signal });
  });
  await page.waitForSelector('#box > glass-alert[open]');
  await page.evaluate(() => (window as unknown as { __c: AbortController }).__c.abort());
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBeNull();
  await page.waitForFunction(() => document.querySelector('glass-alert') === null);
  expect(
    await page.evaluate(async () => {
      const done = new AbortController();
      done.abort();
      const answer = await window.glassAlert.alert({ heading: 'Never', signal: done.signal });
      return [answer, document.querySelector('glass-alert') === null];
    }),
  ).toEqual([null, true]);
});

test('alert(): removed while open it settles with the cancel value, or null, and lets go of the abort listener', async () => {
  const result = await page.evaluate(async () => {
    const results: unknown[] = [];
    for (const actions of [
      [{ label: 'Stay', role: 'cancel' as const, value: 'stay' }, { label: 'Leave', role: 'primary' as const }],
      [{ label: 'OK', role: 'primary' as const }],
    ]) {
      const controller = new AbortController();
      const removed: string[] = [];
      const original = controller.signal.removeEventListener.bind(controller.signal);
      controller.signal.removeEventListener = ((type: string, ...rest: unknown[]) => {
        removed.push(type);
        return (original as (...args: unknown[]) => void)(type, ...rest);
      }) as typeof controller.signal.removeEventListener;
      const promise = window.glassAlert.alert({ heading: 'Gone', actions, signal: controller.signal });
      while (!document.querySelector('glass-alert[open]')) await new Promise((r) => requestAnimationFrame(r));
      document.querySelector('glass-alert')!.remove();
      results.push([await promise, removed.includes('abort')]);
    }
    return results;
  });
  expect(result).toEqual([['stay', true], [null, true]]);
});

test('alert(): removed during the exit fade after a button click it resolves with that button', async () => {
  await page.evaluate(() => {
    (window as unknown as { __p: Promise<string | null> }).__p = window.glassAlert.alert({
      heading: 'Delete?',
      actions: [{ label: 'Cancel', role: 'cancel' }, { label: 'Delete', role: 'destructive', value: 'delete' }],
    });
  });
  await page.waitForSelector('glass-alert[open]');
  await rest2();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('glass-button[value="delete"]')!.click();
    document.querySelector('glass-alert')!.remove();
  });
  expect(await page.evaluate(() => (window as unknown as { __p: Promise<string | null> }).__p)).toBe('delete');
});

test('alert(): never throws or rejects without a body', async () => {
  const answer = await page.evaluate(async () => {
    Object.defineProperty(document, 'body', { configurable: true, get: () => null });
    try {
      return await window.glassAlert.alert({ heading: 'No body' });
    } finally {
      delete (document as unknown as { body?: unknown }).body;
    }
  });
  expect(answer).toBeNull();
  expect(warnings.some((w) => /no container/.test(w))).toBe(true);
});

test('alert(): a second alert opened from inside the first stacks on it (G15b-a); both promises settle', async () => {
  const answers = await page.evaluate(async () => {
    const first = window.glassAlert.alert({ heading: 'One', actions: [{ label: 'Stay', role: 'cancel', value: 'stay' }, { label: 'Go' }] });
    while (!document.querySelector('glass-alert[open]')) await new Promise((r) => requestAnimationFrame(r));
    // The focus is inside the first alert, so this call comes from inside it.
    const second = window.glassAlert.alert({ heading: 'Two' });
    while (document.querySelectorAll('glass-alert[open]').length < 2) await new Promise((r) => requestAnimationFrame(r));
    const both = document.querySelectorAll('glass-alert').length;
    document.querySelectorAll<HTMLElement>('glass-alert')[1]!.querySelector<HTMLElement>('glass-button')!.click();
    const secondAnswer = await second;
    const firstStillOpen = (document.querySelector('glass-alert') as GlassAlert).open;
    document.querySelector('glass-alert')!.querySelector<HTMLElement>('glass-button[value="Go"]')!.click();
    return [both, secondAnswer, firstStillOpen, await first];
  });
  expect(answers).toEqual([2, 'OK', true, 'Go']);
});

test('alert(): a second alert from outside the first asks it to close through cancel first (G15b-a)', async () => {
  const answers = await page.evaluate(async () => {
    const first = window.glassAlert.alert({ heading: 'One', actions: [{ label: 'Stay', role: 'cancel', value: 'stay' }, { label: 'Go' }] });
    while (!document.querySelector('glass-alert[open]')) await new Promise((r) => requestAnimationFrame(r));
    // Focus leaves the first alert, so the opener of the second is on the page behind.
    (document.activeElement as HTMLElement | null)?.blur();
    (document.querySelector('glass-alert')!.shadowRoot!.activeElement as HTMLElement | null)?.blur();
    const second = window.glassAlert.alert({ heading: 'Two' });
    const firstAnswer = await first;
    while (!document.querySelector('glass-alert[open]')) await new Promise((r) => requestAnimationFrame(r));
    const heading = document.querySelector('glass-alert')!.getAttribute('heading') ?? (document.querySelector('glass-alert') as GlassAlert).heading;
    document.querySelector<HTMLElement>('glass-button')!.click();
    return [firstAnswer, heading, await second, document.querySelectorAll('glass-alert').length];
  });
  expect(answers).toEqual(['stay', 'Two', 'OK', 0]);
});

test('alert(): a second alert whose first refuses to close stays closed and resolves null', async () => {
  const guarded = await page.evaluate(async () => {
    const first = window.glassAlert.alert({ heading: 'One' });
    while (!document.querySelector('glass-alert[open]')) await new Promise((r) => requestAnimationFrame(r));
    const one = document.querySelector('glass-alert')!;
    (one.querySelector('glass-button') as HTMLElement).blur();
    one.addEventListener('cancel', (event) => event.preventDefault());
    const second = await window.glassAlert.alert({ heading: 'Two' });
    const stillOpen = (one as GlassAlert).open;
    one.querySelector<HTMLElement>('glass-button')!.click();
    return [second, stillOpen, await first];
  });
  expect(guarded).toEqual([null, true, 'OK']);
});

test('alert(): more than three actions warns', async () => {
  await page.evaluate(() => {
    void window.glassAlert.alert({ heading: 'Many', actions: ['a', 'b', 'c', 'd'].map((label) => ({ label })) });
  });
  await page.waitForSelector('glass-alert[open]');
  expect(warnings.some((w) => /4 actions/.test(w))).toBe(true);
});

test('a long heading scrolls with the text block and stays above the buttons', async () => {
  await openPage({ viewport: { width: 260, height: 300 }, hasTouch: true });
  // The heading slot wins over the attribute (alertMarkup already writes the attribute).
  await mount(alertMarkup('', OK_CANCEL, '<span slot="heading">' + 'A very long heading. '.repeat(40) + '</span>'));
  await open();
  const info = await onAlert((el) => {
    const root = el.shadowRoot!;
    const text = root.querySelector('.text') as HTMLElement;
    const buttons = root.querySelector('.buttons')!.getBoundingClientRect();
    return { scrolls: text.scrollHeight > text.clientHeight, textBottom: text.getBoundingClientRect().bottom, buttonsTop: buttons.top };
  });
  expect(info.scrolls).toBe(true);
  expect(info.textBottom).toBeLessThanOrEqual(info.buttonsTop + 0.5);
});

test('a button value set as a property (as React and Vue do) is what the alert closes with, also for Esc on the cancel button', async () => {
  await mount(alertMarkup());
  await onAlert((el) => {
    const [cancel, ok] = [...el.querySelectorAll('glass-button')] as (HTMLElement & { value: string })[];
    cancel!.value = 'keep';
    ok!.value = 'delete';
  });
  await open();
  await onAlert((el) => (el.querySelector('glass-button[button-role="primary"]') as HTMLElement).click());
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('delete');
  await onAlert((el) => el.show());
  await rest();
  await page.keyboard.press('Escape');
  await closed();
  expect(await onAlert((el) => el.returnValue)).toBe('keep');
});

test('a native button without type in the alert gets type="button" (it must not submit a form around it)', async () => {
  await mount(`<form id="f"><button type="submit" id="s">S</button>${alertMarkup('', '<button button-role="cancel">Cancel</button><button type="submit" id="keep">Go</button>')}</form>`);
  const types = await page.evaluate(() => [...document.querySelectorAll('glass-alert > button')].map((b) => b.getAttribute('type')));
  expect(types).toEqual(['button', 'submit']);
});

// Clear level (G8b-d, G24b-t): the 35% dark dim is drawn, so the slotted buttons resolve their colours as in dark mode.

const NORMAL_BUTTONS = `<glass-button button-role="cancel">Cancel</glass-button><glass-button button-role="destructive">Delete</glass-button><button type="button">Native</button>`;

/** The label colours (rgb) and fills of the slotted buttons: the inner base of a glass-button, the button itself for a native one. */
async function buttonColours(): Promise<{ cancel: string; destructive: string; native: string; cancelFill: string; heading: string }> {
  return page.evaluate(() => {
    const alert = document.getElementById('a')!;
    const base = (el: Element): HTMLElement => el.shadowRoot!.querySelector<HTMLElement>('[part="base"]')!;
    const [cancel, destructive] = [...alert.querySelectorAll('glass-button')];
    return {
      cancel: getComputedStyle(base(cancel!)).color,
      destructive: getComputedStyle(base(destructive!)).color,
      native: getComputedStyle(alert.querySelector('button')!).color,
      cancelFill: getComputedStyle(cancel!.shadowRoot!.querySelector('.fill')!).backgroundColor,
      heading: getComputedStyle(alert.shadowRoot!.querySelector('.heading')!).color,
    };
  });
}

/** WCAG contrast of an `rgb()` or `color(srgb ...)` string over black. */
function contrastOverBlack(colour: string): number {
  const numbers = colour.match(/-?[\d.]+/g)!.map(Number);
  const srgb = colour.startsWith('color(') ? numbers.slice(0, 3) : numbers.slice(0, 3).map((n) => n / 255);
  const [r, g, b] = srgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) / 0.05;
}

/** The red, green and blue of an `rgb()` or `color(srgb ...)` string, as whole bytes (a mixed colour is serialised as `color(srgb ...)`). */
function bytes(colour: string): number[] {
  const numbers = colour.match(/-?[\d.]+/g)!.map(Number).slice(0, 3);
  return numbers.map((n) => Math.round(colour.startsWith('color(') ? n * 255 : n));
}

async function coloursFor(scheme: 'light' | 'dark', attributes: string, transparency = 'full'): Promise<Awaited<ReturnType<typeof buttonColours>>> {
  await openPage({ ...PHONE, colorScheme: scheme });
  // `transparency` is a global setting: it is read from `<html>`.
  await page.evaluate((value) => document.documentElement.setAttribute('transparency', value), transparency);
  await mount(alertMarkup(attributes, NORMAL_BUTTONS));
  await open();
  return buttonColours();
}

test('clear level in light mode: the cancel, destructive and native button labels are white, like the heading, with the dark-mode fill (S12-r)', async () => {
  const clearLight = await coloursFor('light', 'glass-level="clear"');
  const clearDark = await coloursFor('dark', 'glass-level="clear"');
  const regularLight = await coloursFor('light', 'glass-level="regular"');
  const regularDark = await coloursFor('dark', 'glass-level="regular"');
  // White: the same colour as the heading (contrast 21 over black), not the dark-blue and dark-red shades of light mode.
  expect(contrastOverBlack(clearLight.heading)).toBeGreaterThanOrEqual(20.9);
  for (const label of [clearLight.cancel, clearLight.destructive, clearLight.native]) expect(contrastOverBlack(label)).toBeGreaterThanOrEqual(20.9);
  expect(clearLight.cancel).not.toBe(regularLight.cancel);
  expect(clearLight.destructive).not.toBe(regularLight.destructive);
  // The fill is the dark-mode fill.
  expect(clearLight.cancelFill).toBe(clearDark.cancelFill);
  // Dark mode stays as it is: the accent text shade of dark mode.
  expect(bytes(clearDark.cancel)).toEqual(bytes(regularDark.cancel));
  expect(bytes(clearDark.native)).toEqual(bytes(regularDark.native));
  expect(bytes(clearDark.cancel)).not.toEqual([255, 255, 255]);
});

test('clear level in light mode: white button labels with the svg and the webgl renderer too', async () => {
  const css = await coloursFor('light', 'glass-level="clear"');
  for (const renderer of ['svg', 'webgl']) {
    const drawn = await coloursFor('light', `glass-level="clear" renderer="${renderer}"`);
    expect(drawn.cancel).toBe(css.cancel);
    expect(drawn.destructive).toBe(css.destructive);
    expect(drawn.native).toBe(css.native);
    expect(drawn.cancelFill).toBe(css.cancelFill);
    expect(contrastOverBlack(drawn.cancel)).toBeGreaterThanOrEqual(20.9);
  }
});

test('clear level under Reduce Transparency (no dim): the buttons keep their light-mode colours', async () => {
  const reduced = await coloursFor('light', 'glass-level="clear"', 'reduced');
  const regular = await coloursFor('light', 'glass-level="regular"');
  expect(reduced.cancel).toBe(regular.cancel);
  expect(reduced.destructive).toBe(regular.destructive);
  expect(reduced.native).toBe(regular.native);
});

// Accessibility

test('axe finds nothing', async () => {
  await mount(`<main><h1>Test</h1>${alertMarkup()}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'alert test';
  });
  await open();
  const results = await new AxeBuilder({ page })
    // The filled primary button keeps Apple's fill under a white label (conventions section 26, G24b-s).
    .disableRules(['color-contrast'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
