// glass-button and GlassButtonBase (G24b WP-F): click, form submit and reset, disabled, loading, name and value,
// press, glass looks and renderer, roles, shapes, Increase Contrast, forced colours, RTL.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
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
      lib: { entry: fileURLToPath(new URL('./button-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassButton.defineAll();
    document.body.innerHTML = m;
    window.glassButton.giveIcons();
    await Promise.all(
      [...document.querySelectorAll('glass-button, glass-surface, glass-spinner')].map(
        (e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete,
      ),
    );
    // The icon slot is noticed after the first render.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await Promise.all(
      [...document.querySelectorAll('glass-button')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

/** Lets a few animation frames run, for a "nothing happens" check. */
const frames = (count = 3) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );

/** Counts `click` events that reach a listener on the document (bubble), and `submit` events on the form. */
async function listen() {
  await page.evaluate(() => {
    const w = window as unknown as { clicks: number; submits: number; data: string[] };
    w.clicks = 0;
    w.submits = 0;
    w.data = [];
    document.addEventListener('click', () => w.clicks++);
    document.addEventListener('submit', (event) => {
      event.preventDefault();
      w.submits++;
      w.data.push(new URLSearchParams(new FormData(event.target as HTMLFormElement) as unknown as Record<string, string>).toString());
    });
  });
}

const counts = () =>
  page.evaluate(() => {
    const w = window as unknown as { clicks: number; submits: number; data: string[] };
    return { clicks: w.clicks, submits: w.submits, data: w.data };
  });

/** A computed style value of the inner button, or of a part inside it. */
const style = (property: string, selector = 'button') =>
  page.evaluate(
    ([p, s]) => {
      const root = document.querySelector('glass-button')!.shadowRoot!;
      return getComputedStyle(root.querySelector(s as string)!).getPropertyValue(p as string);
    },
    [property, selector],
  );

const hasState = (state: string, selector = 'glass-button') =>
  page.evaluate(([s, sel]) => document.querySelector(sel as string)!.matches(`:state(${s})`), [state, selector]);

// Click, keyboard and pointer

test('a click fires once: pointer, Enter and Space', async () => {
  await mount('<glass-button type="button">Save</glass-button>');
  await listen();
  await page.getByRole('button', { name: 'Save' }).click();
  expect((await counts()).clicks).toBe(1);
  await page.getByRole('button', { name: 'Save' }).focus();
  await page.keyboard.press('Enter');
  expect((await counts()).clicks).toBe(2);
  await page.keyboard.press('Space');
  expect((await counts()).clicks).toBe(3);
});

test('the accessible name is the label text, or aria-label on the host', async () => {
  await mount('<glass-button>Save</glass-button><glass-button aria-label="Close dialog">X</glass-button>');
  expect(await page.getByRole('button', { name: 'Save' }).count()).toBe(1);
  expect(await page.getByRole('button', { name: 'Close dialog' }).count()).toBe(1);
});

// Forms

test('type=submit (the default) submits the form once, with a submit event', async () => {
  await mount('<form><input name="q" value="a"><glass-button>Go</glass-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).click();
  const result = await counts();
  expect(result.submits).toBe(1);
  expect(result.data).toEqual(['q=a']);
});

test('a submit sends this button\'s name and value, and only for that submit', async () => {
  await mount('<form><input name="q" value="a"><glass-button name="action" value="save">Save</glass-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Save' }).click();
  // A later submit (here from code) does not carry the button.
  await page.evaluate(() => document.querySelector('form')!.requestSubmit());
  const result = await counts();
  expect(result.data).toEqual(['q=a&action=save', 'q=a']);
});

test('a button that does not submit adds nothing to the form data', async () => {
  await mount('<form><input name="q" value="a"><glass-button name="action" value="save">Save</glass-button></form>');
  expect(await page.evaluate(() => new URLSearchParams(new FormData(document.querySelector('form')!) as never).toString())).toBe('q=a');
});

test('type=reset resets the form', async () => {
  await mount('<form><input name="q" value="a"><glass-button type="reset">Reset</glass-button></form>');
  await page.evaluate(() => (document.querySelector('input')!.value = 'changed'));
  await page.getByRole('button', { name: 'Reset' }).click();
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('a');
});

test('type=button neither submits nor resets', async () => {
  await mount('<form><input name="q" value="a"><glass-button type="button">Plain</glass-button></form>');
  await listen();
  await page.evaluate(() => (document.querySelector('input')!.value = 'changed'));
  await page.getByRole('button', { name: 'Plain' }).click();
  expect((await counts()).submits).toBe(0);
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('changed');
});

test('form="id" works from outside the form', async () => {
  await mount('<form id="f"><input name="q" value="a"></form><glass-button form="f">Go</glass-button>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
});

test('a click that is cancelled does not submit', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => document.querySelector('glass-button')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(0);
  // A fresh button without the listener submits on the same click.
  await mount('<form><glass-button>Go</glass-button></form>');
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
});

test('a click on the host from code (el.click()) submits like a native button', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  expect((await counts()).submits).toBe(1);
});

test('preventDefault() in an ancestor click listener stops a submit, like a native button', async () => {
  await mount('<form><div id="wrap"><glass-button>Go</glass-button></div></form>');
  await listen();
  await page.evaluate(() => document.querySelector('#wrap')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Go' }).click();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  await page.getByRole('button', { name: 'Go' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await frames();
  const result = await counts();
  expect(result.clicks).toBe(4);
  expect(result.submits).toBe(0);
});

test('preventDefault() in an ancestor click listener stops a reset', async () => {
  await mount('<form><input name="q" value="a"><div id="wrap"><glass-button type="reset">Reset</glass-button></div></form>');
  await page.evaluate(() => {
    document.querySelector('#wrap')!.addEventListener('click', (event) => event.preventDefault());
    document.querySelector('input')!.value = 'changed';
  });
  await page.getByRole('button', { name: 'Reset' }).click();
  await frames();
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('changed');
});

test('a host click listener that cancels stops a reset', async () => {
  await mount('<form><input name="q" value="a"><glass-button type="reset">Reset</glass-button></form>');
  await page.evaluate(() => {
    document.querySelector('glass-button')!.addEventListener('click', (event) => event.preventDefault());
    document.querySelector('input')!.value = 'changed';
  });
  await page.getByRole('button', { name: 'Reset' }).click();
  await frames();
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('changed');
});

test('stopPropagation() on an ancestor does not stop a submit or a reset (native: it does not)', async () => {
  await mount('<form><input name="q" value="a"><div id="wrap"><glass-button>Go</glass-button><glass-button type="reset">Reset</glass-button></div></form>');
  await listen();
  await page.evaluate(() => {
    document.querySelector('#wrap')!.addEventListener('click', (event) => event.stopPropagation());
    document.querySelector('input')!.value = 'changed';
  });
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
  await page.getByRole('button', { name: 'Reset' }).click();
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('a');
});

test('Enter and Space submit, and a click from a label for the button submits too', async () => {
  await mount('<form><label for="b">Send it</label><glass-button id="b">Go</glass-button></form>');
  await listen();
  // The label gives the button its name.
  await page.getByRole('button', { name: 'Send it' }).focus();
  await page.keyboard.press('Enter');
  expect((await counts()).submits).toBe(1);
  await page.keyboard.press('Space');
  expect((await counts()).submits).toBe(2);
  await page.getByText('Send it').click();
  const result = await counts();
  expect(result.submits).toBe(3);
  // Enter, Space, and the label click plus the one click it makes on the button: four in all.
  expect(result.clicks).toBe(4);
});

test('a click aimed at the host (el.click()) reaches host listeners once', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => {
    const w = window as unknown as { hostClicks: number };
    w.hostClicks = 0;
    document.querySelector('glass-button')!.addEventListener('click', () => w.hostClicks++);
    document.querySelector<HTMLElement>('glass-button')!.click();
  });
  expect(await page.evaluate(() => (window as unknown as { hostClicks: number }).hostClicks)).toBe(1);
  expect((await counts()).submits).toBe(1);
});

test('a submit button in a <form method="dialog"> closes the dialog with its value as returnValue, like a native one', async () => {
  await mount(
    `<dialog id="a"><form method="dialog"><glass-button value="ok">OK</glass-button></form></dialog>
     <dialog id="b"><form method="dialog"><glass-button>No value</glass-button></form></dialog>
     <dialog id="c"><form method="dialog"><glass-button value="never">Prevented</glass-button></form></dialog>`,
  );
  const result = await page.evaluate(async () => {
    const run = async (id: string, prevent = false) => {
      const dialog = document.getElementById(id) as HTMLDialogElement;
      dialog.show();
      if (prevent) dialog.querySelector('form')!.addEventListener('submit', (event) => event.preventDefault());
      let seenInClose = '';
      const closed = new Promise<void>((resolve) =>
        dialog.addEventListener('close', () => {
          seenInClose = dialog.returnValue;
          resolve();
        }),
      );
      dialog.querySelector<HTMLElement>('glass-button')!.click();
      if (!prevent) await closed;
      else await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return { open: dialog.open, returnValue: dialog.returnValue, seenInClose };
    };
    return { a: await run('a'), b: await run('b'), c: await run('c', true) };
  });
  expect(result.a).toEqual({ open: false, returnValue: 'ok', seenInClose: 'ok' });
  expect(result.b).toEqual({ open: false, returnValue: '', seenInClose: '' });
  expect(result.c).toEqual({ open: true, returnValue: '', seenInClose: '' });
});

test('the private form never leaks: one submit and one reset on the outer form, none left over at a shadow root, and no form landmark', async () => {
  await mount('<form><input name="q" value="a"><glass-button>Go</glass-button><glass-button type="reset">Reset</glass-button></form><glass-button type="button">Plain</glass-button>');
  await listen();
  await page.evaluate(() => {
    const w = window as unknown as { outer: string[]; inner: string[] };
    w.outer = [];
    w.inner = [];
    const outer = document.querySelector('form')!;
    // An uncomposed event from the private form can only be seen inside its shadow root (it never reaches `document`),
    // so a listener on each shadow root (bubble phase) tells whether the base stopped it at the inner form.
    for (const type of ['submit', 'reset']) {
      outer.addEventListener(type, (event) => w.outer.push(`${type}:${(event.target as Element).localName}`));
      for (const button of document.querySelectorAll('glass-button'))
        button.shadowRoot!.addEventListener(type, (event) => w.inner.push(`${type}:${(event.target as Element).localName}`));
    }
  });
  await page.getByRole('button', { name: 'Go' }).click();
  await page.getByRole('button', { name: 'Reset' }).click();
  const seen = await page.evaluate(() => {
    const w = window as unknown as { outer: string[]; inner: string[] };
    return { outer: w.outer, inner: w.inner };
  });
  // The outer form got one of each. The private forms' own events stopped at the private form.
  expect(seen.outer).toEqual(['submit:form', 'reset:form']);
  expect(seen.inner).toEqual([]);
  expect(await page.getByRole('form').count()).toBe(0);
  expect(await page.locator('body').ariaSnapshot()).not.toContain('form');
});

test('an update of a glass button reads the transparency and contrast preferences from the shared store, not from matchMedia', async () => {
  await mount('<glass-button variant="glass" glass-level="clear">A</glass-button>');
  const queries = await page.evaluate(async () => {
    const calls: string[] = [];
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      calls.push(query);
      return original(query);
    };
    const button = document.querySelector('glass-button') as HTMLElement & { updateComplete: Promise<unknown>; requestUpdate(): void };
    for (let i = 0; i < 3; i++) {
      button.requestUpdate();
      await button.updateComplete;
    }
    window.matchMedia = original;
    return calls;
  });
  expect(queries.filter((query) => /transparency|contrast|forced-colors/.test(query))).toEqual([]);
});

test('form="id": cancelling in an ancestor stops the submit, and a click submits the far form', async () => {
  await mount('<form id="f"><input name="q" value="a"></form><div id="wrap"><glass-button form="f">Go</glass-button></div>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
  await page.evaluate(() => document.querySelector('#wrap')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Go' }).click();
  await frames();
  expect((await counts()).submits).toBe(1);
});

test('a disabled fieldset or disabled button never submits or resets', async () => {
  await mount('<form><input name="q" value="a"><fieldset disabled><glass-button type="reset">R</glass-button><glass-button>S</glass-button></fieldset></form>');
  await listen();
  await page.evaluate(() => {
    document.querySelector('input')!.value = 'changed';
    for (const button of document.querySelectorAll<HTMLElement>('glass-button')) button.click();
  });
  await frames();
  expect((await counts()).submits).toBe(0);
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('changed');
});

// Disabled

test('disabled: no click, no submit, not focusable', async () => {
  await mount('<form><glass-button disabled>Go</glass-button><button id="after" type="button">after</button></form>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).click({ force: true });
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  expect(await hasState('disabled')).toBe(true);
});

test('a disabled fieldset disables the button the same way', async () => {
  await mount('<form><fieldset disabled><glass-button>Go</glass-button></fieldset></form>');
  await listen();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
  expect(await hasState('disabled')).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.disabled)).toBe(true);
  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = false));
  expect(await hasState('disabled')).toBe(false);
});

// Loading

test('loading: keeps focus, aria-busy, no click reaches outside, no submit', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).focus();
  await page.evaluate(() => document.querySelector('glass-button')!.setAttribute('loading', ''));
  await until(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-busy') === 'true');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('glass-button');
  expect(await page.evaluate(() => document.querySelector('glass-button')!.shadowRoot!.activeElement?.localName)).toBe('button');
  expect(await page.evaluate(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-busy'))).toBe('true');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Go' }).click();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
  await page.evaluate(() => document.querySelector('glass-button')!.removeAttribute('loading'));
  await until(() => !document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.hasAttribute('aria-busy'));
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
});

test('loading is judged at the start of the click: a listener that sets loading during the click does not stop that submit', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => {
    const button = document.querySelector('glass-button') as HTMLElement & { loading: boolean };
    button.addEventListener('click', () => (button.loading = true));
  });
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(1);
  // From now on the button is loading: the next click is swallowed and does not submit.
  await until(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-busy') === 'true');
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  await frames();
  expect((await counts()).submits).toBe(1);
});

test('a button that is already loading does not submit', async () => {
  await mount('<form><glass-button loading>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  await frames();
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
});

test('a listener that disables the button during the click stops that submit, like a native button', async () => {
  await mount('<form><glass-button>Go</glass-button></form>');
  await listen();
  await page.evaluate(() => {
    const button = document.querySelector('glass-button') as HTMLElement & { disabled: boolean };
    button.addEventListener('click', () => (button.disabled = true));
  });
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-button')!.click());
  await frames();
  expect((await counts()).submits).toBe(0);
});

test('loading: the spinner takes the icon spot, the label stays, the spinner is hidden from assistive technology', async () => {
  await mount('<glass-button type="button"><glass-tabler-icon slot="icon"></glass-tabler-icon>Check out</glass-button>');
  const state = () =>
    page.evaluate(() => {
      const root = document.querySelector('glass-button')!.shadowRoot!;
      const icon = root.querySelector<HTMLElement>('.icon')!;
      const spinner = root.querySelector<HTMLElement>('glass-spinner');
      const label = root.querySelector<HTMLElement>('.label')!;
      const order = [...root.querySelectorAll<HTMLElement>('.icon, glass-spinner, .label')].filter((e) => e.getClientRects().length);
      return {
        iconShown: icon.getClientRects().length > 0,
        spinner: spinner ? { ariaHidden: spinner.getAttribute('aria-hidden'), shown: spinner.getClientRects().length > 0 } : null,
        labelText: label.textContent!.trim() || (label.querySelector('slot') as HTMLSlotElement).assignedNodes()[0]!.textContent,
        first: order[0]!.className || order[0]!.localName,
      };
    });
  expect(await state()).toMatchObject({ iconShown: true, spinner: null, first: 'icon' });
  await page.evaluate(() => document.querySelector('glass-button')!.setAttribute('loading', ''));
  await until(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('glass-spinner') !== null);
  const loading = await state();
  expect(loading).toMatchObject({ iconShown: false, spinner: { ariaHidden: 'true', shown: true }, labelText: 'Check out', first: 'spinner' });
});

test('loading without an icon: the spinner shows before the label', async () => {
  await mount('<glass-button type="button" loading>Check out</glass-button>');
  const order = await page.evaluate(() =>
    [...document.querySelector('glass-button')!.shadowRoot!.querySelectorAll<HTMLElement>('.icon, glass-spinner, .label')]
      .filter((e) => e.getClientRects().length)
      .map((e) => e.className || e.localName),
  );
  expect(order).toEqual(['spinner', 'label']);
});

// Press

test('press: the state is set and the inner button scales to 0.96 (Reduce Motion: at once)', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-button type="button">Save</glass-button>');
  const box = (await page.getByRole('button', { name: 'Save' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(true);
  expect(await style('scale')).toBe('0.96');
  await page.mouse.up();
  expect(await hasState('pressed')).toBe(false);
  expect(await style('scale')).toBe('1');
});

test('press with full motion springs: the scale is not 0.96 straight away', async () => {
  await mount('<glass-button type="button">Save</glass-button>');
  const box = (await page.getByRole('button', { name: 'Save' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(true);
  await until(() => Math.abs(Number(getComputedStyle(document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!).scale) - 0.96) < 0.05);
  expect(Number(await style('scale'))).toBeCloseTo(0.96, 1);
  await page.mouse.up();
});

test('a loading or disabled button is never pressed', async () => {
  await mount('<glass-button type="button" loading>Save</glass-button>');
  const box = (await page.getByRole('button', { name: 'Save' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(false);
  await page.mouse.up();
});

// Glass

test('glass looks embed a glass-surface and flat looks do not', async () => {
  await mount(
    '<glass-button variant="glass">A</glass-button><glass-button variant="glass-prominent">B</glass-button><glass-button variant="bordered">C</glass-button>',
  );
  const surfaces = await page.evaluate(() =>
    [...document.querySelectorAll('glass-button')].map((b) => b.shadowRoot!.querySelector('glass-surface') !== null),
  );
  expect(surfaces).toEqual([true, true, false]);
});

test('the glass surface follows the renderer, platform and press of the host live', async () => {
  await mount('<glass-button variant="glass" renderer="svg" platform="ios">A</glass-button>');
  const surface = () =>
    page.evaluate(async () => {
      const button = document.querySelector('glass-button')!;
      const inner = button.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string; updateComplete: Promise<unknown> };
      await inner.updateComplete;
      return { renderer: inner.activeRenderer, radius: inner.getAttribute('radius'), pressed: inner.hasAttribute('pressed') };
    });
  // Only Chromium can draw the svg glass; the other engines step down to css, which is still what the surface reports.
  expect(await surface()).toMatchObject({ renderer: engineName === 'chromium' ? 'svg' : 'css', radius: 'capsule', pressed: false });
  await page.evaluate(() => {
    const button = document.querySelector('glass-button')!;
    button.setAttribute('renderer', 'css');
    button.setAttribute('platform', 'macos');
  });
  await until(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('glass-surface')!.getAttribute('radius') === 'control');
  expect(await surface()).toMatchObject({ renderer: 'css', radius: 'control' });
  const box = (await page.getByRole('button', { name: 'A' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('glass-surface')!.hasAttribute('pressed'));
  expect((await surface()).pressed).toBe(true);
  await page.mouse.up();
});

// Shape

test('macOS: small and medium are rounded rectangles, large is a capsule; iOS is a capsule', async () => {
  const radius = async (attributes: string) => {
    await mount(`<glass-button ${attributes}>A</glass-button>`);
    const [value, height] = await page.evaluate(() => {
      const inner = document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!;
      return [parseFloat(getComputedStyle(inner).borderTopLeftRadius), inner.getBoundingClientRect().height];
    });
    return { value: value!, height: height! };
  };
  const small = await radius('platform="macos" control-size="small"');
  const medium = await radius('platform="macos" control-size="medium"');
  const large = await radius('platform="macos" control-size="large"');
  const ios = await radius('platform="ios" control-size="medium"');
  expect(small.value).toBeLessThan(small.height / 2);
  expect(medium.value).toBeLessThan(medium.height / 2);
  expect(large.value).toBeGreaterThanOrEqual(large.height / 2);
  expect(ios.value).toBeGreaterThanOrEqual(ios.height / 2);
});

// Roles and looks

test('roles are looks: primary is always filled, destructive is red, cancel looks like normal', async () => {
  const look = async (attributes: string) => {
    await mount(`<glass-button ${attributes}>A</glass-button>`);
    return page.evaluate(() => {
      const root = document.querySelector('glass-button')!.shadowRoot!;
      return {
        color: getComputedStyle(root.querySelector('button')!).color,
        fill: getComputedStyle(root.querySelector('.fill')!).backgroundColor,
      };
    });
  };
  const normal = await look('');
  const cancel = await look('button-role="cancel"');
  const destructive = await look('button-role="destructive"');
  const primary = await look('button-role="primary" variant="borderless"');
  const prominent = await look('variant="bordered-prominent"');
  expect(cancel).toEqual(normal);
  expect(destructive.color).not.toBe(normal.color);
  expect(primary.fill).toBe(prominent.fill);
  expect(primary.fill).not.toBe('rgba(0, 0, 0, 0)');
  expect(primary.color).toBe(prominent.color);
  // Primary on a glass look becomes the prominent glass look.
  await mount('<glass-button button-role="primary" variant="glass">A</glass-button>');
  expect(await hasState('variant-glass-prominent')).toBe(true);
});

test('coloured labels reach 4.5:1 on their own background in light and dark (G24b-s)', async () => {
  const looks = ['borderless', 'bordered', 'bordered-tinted'];
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const role of ['normal', 'cancel', 'destructive']) {
      for (const variant of looks) {
        await mount(`<glass-button variant="${variant}" button-role="${role}">A</glass-button>`);
        const ratio = await page.evaluate((dark) => {
          const root = document.querySelector('glass-button')!.shadowRoot!;
          const pixel = (layers: string[]) => {
            const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
            for (const layer of layers) {
              context.fillStyle = layer;
              context.fillRect(0, 0, 1, 1);
            }
            return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
          };
          const luminance = (rgb: number[]) => {
            const [r, g, b] = rgb.map((v) => {
              const c = v / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
          };
          // The page behind the button: white or black, like the system background.
          const backdrop = dark ? '#000' : '#fff';
          const label = pixel([backdrop, getComputedStyle(root.querySelector('button')!).color]);
          const background = pixel([backdrop, getComputedStyle(root.querySelector('.fill')!).backgroundColor]);
          const [light, deep] = [luminance(label), luminance(background)].sort((a, b) => b - a);
          return (light! + 0.05) / (deep! + 0.05);
        }, scheme === 'dark');
        expect(ratio, `${scheme} ${role} ${variant}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

test('content on glass level clear uses the light labels in light and dark; other levels keep theirs (G8b-d)', async () => {
  // The clear level lays rgb(0 0 0 / 0.35) over the backdrop. A brownish mid backdrop stands in for the page behind it.
  const probe = (scheme: 'light' | 'dark') =>
    page.evaluate((dark) => {
      const pixel = (layers: string[]) => {
        const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        for (const layer of layers) {
          context.fillStyle = layer;
          context.fillRect(0, 0, 1, 1);
        }
        return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
      };
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => {
          const c = v / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const ratio = (text: string) => {
        const [light, deep] = [luminance(pixel(['#b0603a', 'rgb(0 0 0 / 0.35)', text])), luminance(pixel(['#b0603a', 'rgb(0 0 0 / 0.35)']))].sort((a, b) => b - a);
        return (light! + 0.05) / (deep! + 0.05);
      };
      const colorOf = (element: Element) => getComputedStyle(element).color;
      const surface = (level: string) => document.querySelector(`glass-surface[glass-level="${level}"]`)!;
      const button = (selector: string) => document.querySelector(selector)!.shadowRoot!.querySelector('button')!;
      return {
        dark,
        surfaceClear: ratio(colorOf(surface('clear'))),
        slottedClear: ratio(colorOf(surface('clear').querySelector('span')!)),
        secondaryClear: getComputedStyle(surface('clear').querySelector('b')!).color,
        buttonClear: ratio(colorOf(button('#normal'))),
        cancelClear: ratio(colorOf(button('#cancel'))),
        destructiveClear: colorOf(button('#destructive')),
        regular: { surface: colorOf(surface('regular')), button: colorOf(button('#regular')) },
        prominentClear: colorOf(button('#prominent')),
      };
    }, scheme === 'dark');
  const markup = `
    <glass-surface glass-level="clear"><span>Text</span><b style="color: var(--glass-color-label-secondary)">2</b></glass-surface>
    <glass-surface glass-level="regular"><span>Text</span></glass-surface>
    <glass-button id="normal" variant="glass" glass-level="clear">A</glass-button>
    <glass-button id="cancel" variant="glass" button-role="cancel" glass-level="clear">A</glass-button>
    <glass-button id="destructive" variant="glass" button-role="destructive" glass-level="clear">A</glass-button>
    <glass-button id="regular" variant="glass" glass-level="regular">A</glass-button>
    <glass-button id="prominent" variant="glass-prominent" glass-level="clear">A</glass-button>`;
  await page.emulateMedia({ colorScheme: 'dark' });
  await mount(markup);
  const dark = await probe('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await mount(markup);
  const light = await probe('light');
  for (const result of [light, dark]) {
    const name = result.dark ? 'dark' : 'light';
    expect(result.surfaceClear, `${name} surface`).toBeGreaterThanOrEqual(4.5);
    expect(result.slottedClear, `${name} slotted`).toBeGreaterThanOrEqual(4.5);
    expect(result.buttonClear, `${name} button`).toBeGreaterThanOrEqual(4.5);
    expect(result.cancelClear, `${name} cancel`).toBeGreaterThanOrEqual(4.5);
    expect(result.secondaryClear, `${name} secondary`).toBe('rgba(235, 235, 245, 0.6)');
  }
  // The same colours in both schemes, and the red text is the dark-scheme red.
  expect(light.destructiveClear).toBe(dark.destructiveClear);
  expect(light.destructiveClear).toBe('rgb(255, 97, 101)');
  // Filled glass and the other levels are unchanged: the light scheme keeps its dark text.
  expect(light.prominentClear).toBe('rgb(255, 255, 255)');
  expect(dark.regular.button).toBe('rgb(255, 255, 255)');
  expect(light.regular.button).toBe('rgb(0, 0, 0)');
});

test('the icon and the spinner follow the label colour', async () => {
  await mount('<glass-button button-role="destructive" loading><glass-tabler-icon slot="icon"></glass-tabler-icon>A</glass-button>');
  const colors = await page.evaluate(() => {
    const root = document.querySelector('glass-button')!.shadowRoot!;
    return {
      label: getComputedStyle(root.querySelector('button')!).color,
      spinner: getComputedStyle(root.querySelector('glass-spinner')!).color,
      icon: getComputedStyle(root.querySelector('.icon')!).color,
    };
  });
  expect(colors.spinner).toBe(colors.label);
  expect(colors.icon).toBe(colors.label);
});

test('roles add no key handling: Enter on a primary and Escape on a cancel button do nothing elsewhere', async () => {
  await mount('<form><input name="q"><glass-button button-role="primary" type="button">A</glass-button><glass-button button-role="cancel" type="button">B</glass-button></form>');
  await listen();
  await page.locator('input').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  expect((await counts()).clicks).toBe(0);
});

test('every look draws: the default is bordered, an unknown look is bordered', async () => {
  await mount('<glass-button>A</glass-button><glass-button variant="nope">B</glass-button>');
  const result = await page.evaluate(() => [...document.querySelectorAll('glass-button')].map((b) => b.matches(':state(variant-bordered)')));
  expect(result).toEqual([true, true]);
});

// Settings and sizes

test('the size follows control-size: the height is the control height of that size', async () => {
  const height = async (size: string) => {
    await mount(`<glass-button platform="ios" control-size="${size}">A</glass-button>`);
    return page.evaluate(() => document.querySelector('glass-button')!.shadowRoot!.querySelector('button')!.getBoundingClientRect().height);
  };
  const [small, medium, large] = [await height('small'), await height('medium'), await height('large')];
  expect(small).toBeLessThan(medium);
  expect(medium).toBeLessThan(large);
  expect(Math.round(small)).toBe(28);
  expect(Math.round(medium)).toBe(34);
  expect(Math.round(large)).toBe(50);
});

test('a long label is cut with an ellipsis, not wrapped', async () => {
  await mount('<glass-button type="button" style="inline-size: 80px">A very long label that cannot fit</glass-button>');
  const result = await page.evaluate(() => {
    const label = document.querySelector('glass-button')!.shadowRoot!.querySelector('.label')!;
    const cs = getComputedStyle(label);
    return { overflow: cs.overflow, ellipsis: cs.textOverflow, wrap: cs.whiteSpace, tall: label.getBoundingClientRect().height };
  });
  expect(result).toMatchObject({ overflow: 'hidden', ellipsis: 'ellipsis' });
  expect(result.wrap).toBe('nowrap');
  expect(result.tall).toBeLessThan(30);
});

// Contrast, forced colours, RTL

test('Increase Contrast: the label is bold and the fill has a border', async () => {
  await mount('<glass-button type="button">A</glass-button>');
  expect(await style('font-weight')).not.toBe('700');
  await page.evaluate(() => window.glassButton.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-button')!.matches(':state(more-contrast)'));
  expect(await hasState('more-contrast')).toBe(true);
  expect(Number(await style('font-weight'))).toBeGreaterThanOrEqual(700);
  expect(parseFloat(await style('border-top-width', '.fill'))).toBeGreaterThan(0);
});

test('forced colours: system colours, ButtonText border, GrayText when disabled', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-button type="button">A</glass-button><glass-button type="button" disabled>B</glass-button>');
  const colors = await page.evaluate(() =>
    [...document.querySelectorAll('glass-button')].map((b) => {
      const root = b.shadowRoot!;
      const fill = getComputedStyle(root.querySelector('.fill')!);
      return { text: getComputedStyle(root.querySelector('button')!).color, border: fill.borderTopColor, width: fill.borderTopWidth };
    }),
  );
  const probe = await page.evaluate(() => {
    const el = document.createElement('div');
    document.body.append(el);
    const read = (value: string) => {
      el.style.color = value;
      return getComputedStyle(el).color;
    };
    return { buttonText: read('ButtonText'), grayText: read('GrayText') };
  });
  expect(colors[0]!.text).toBe(probe.buttonText);
  expect(colors[0]!.border).toBe(probe.buttonText);
  expect(parseFloat(colors[0]!.width)).toBeGreaterThan(0);
  expect(colors[1]!.text).toBe(probe.grayText);
});

test('RTL: the icon leads on the right and the label follows', async () => {
  await mount('<glass-button type="button" dir="rtl"><glass-tabler-icon slot="icon"></glass-tabler-icon>Check out</glass-button>');
  const positions = await page.evaluate(() => {
    const root = document.querySelector('glass-button')!.shadowRoot!;
    return {
      icon: root.querySelector('.icon')!.getBoundingClientRect().left,
      label: root.querySelector('.label')!.getBoundingClientRect().left,
    };
  });
  expect(positions.icon).toBeGreaterThan(positions.label);
});

test('on touch the hit target is at least the hit-target size, the look keeps its height', async () => {
  const touch = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 400, height: 400 } });
  const touchPage = await touch.newPage();
  await touchPage.goto('about:blank');
  await touchPage.addScriptTag({ content: code });
  const result = await touchPage.evaluate(async () => {
    window.glassButton.defineAll();
    document.body.innerHTML = '<glass-button platform="ios" control-size="small">A</glass-button>';
    const button = document.querySelector('glass-button') as HTMLElement & { updateComplete: Promise<unknown> };
    await button.updateComplete;
    const inner = button.shadowRoot!.querySelector('button')!;
    const before = getComputedStyle(inner, '::before');
    return { look: inner.getBoundingClientRect().height, hit: parseFloat(before.height), coarse: matchMedia('(pointer: coarse)').matches };
  });
  await touch.close();
  if (!result.coarse) return; // The engine reports a fine pointer even with touch emulation: nothing to check.
  expect(Math.round(result.look)).toBe(28);
  expect(result.hit).toBeGreaterThanOrEqual(44);
});

// commandfor and command

const popoverOpen = (id: string) => page.evaluate((i) => document.getElementById(i)!.matches(':popover-open'), id);

test('commandfor and command: a click toggles a popover, and the command source is the glass-button host', async () => {
  await mount('<glass-button id="b" commandfor="p" command="toggle-popover">Open</glass-button><div id="p" popover>Hi</div>');
  await page.evaluate(() => {
    const w = window as unknown as { source: string | null };
    document.getElementById('p')!.addEventListener('beforetoggle', (event) => {
      w.source = ((event as unknown as { source: Element | null }).source as Element | null)?.id ?? null;
    });
  });
  await page.click('glass-button');
  expect(await popoverOpen('p')).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { source: string | null }).source)).toBe('b');
  await page.click('glass-button');
  expect(await popoverOpen('p')).toBe(false);
  // The keyboard works too, through the inner button.
  await page.focus('glass-button');
  await page.keyboard.press('Enter');
  expect(await popoverOpen('p')).toBe(true);
});

test('commandfor: the target may come later, and a changed id or a removed attribute re-points the button', async () => {
  await mount('<glass-button commandfor="late" command="toggle-popover">Open</glass-button>');
  // `click()` has no pointer events before it and no update in between: only the look-again at click time can find it.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div id="late" popover>A</div><div id="other" popover>B</div>');
    document.querySelector<HTMLElement>('glass-button')!.click();
  });
  expect(await popoverOpen('late')).toBe(true);
  await page.evaluate(async () => {
    const button = document.querySelector('glass-button') as HTMLElement & { updateComplete: Promise<unknown> };
    document.getElementById('late')!.hidePopover();
    button.setAttribute('commandfor', 'other');
    await button.updateComplete;
  });
  await page.click('glass-button');
  expect(await popoverOpen('other')).toBe(true);
  expect(await popoverOpen('late')).toBe(false);
  await page.evaluate(async () => {
    const button = document.querySelector('glass-button') as HTMLElement & { updateComplete: Promise<unknown> };
    document.getElementById('other')!.hidePopover();
    button.removeAttribute('commandfor');
    await button.updateComplete;
  });
  await page.click('glass-button');
  expect(await popoverOpen('other')).toBe(false);
});

test('commandfor: a `--custom` command reaches the target, a disabled button invokes nothing', async () => {
  await mount('<glass-button commandfor="t" command="--ping">Ping</glass-button><glass-button id="d" disabled commandfor="p" command="toggle-popover">No</glass-button><div id="t"></div><div id="p" popover>Hi</div>');
  await page.evaluate(() => {
    const w = window as unknown as { commands: string[] };
    w.commands = [];
    document.getElementById('t')!.addEventListener('command', (event) => w.commands.push((event as unknown as { command: string }).command));
  });
  await page.locator('glass-button').first().click();
  expect(await page.evaluate(() => (window as unknown as { commands: string[] }).commands)).toEqual(['--ping']);
  await page.locator('#d').click({ force: true });
  await frames();
  expect(await popoverOpen('p')).toBe(false);
});

test('commandfor: the id is looked up in the root of the glass-button, a shadow root too', async () => {
  await mount('<div id="host"></div>');
  await page.evaluate(async () => {
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<glass-button commandfor="p" command="toggle-popover">Open</glass-button><div id="p" popover>Hi</div>';
    await (root.querySelector('glass-button') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  await page.locator('glass-button').click();
  expect(await page.evaluate(() => document.getElementById('host')!.shadowRoot!.getElementById('p')!.matches(':popover-open'))).toBe(true);
});

test('commandfor: a glass-button in a form invokes, it does not submit', async () => {
  await mount('<form><glass-button commandfor="p" command="toggle-popover">Open</glass-button></form><div id="p" popover>Hi</div>');
  await listen();
  await page.click('glass-button');
  expect(await popoverOpen('p')).toBe(true);
  expect((await counts()).submits).toBe(0);
});

// Contract

test('no glass-* event, and no member is named like a setting', async () => {
  await mount('<glass-button type="button">A</glass-button>');
  const result = await page.evaluate(async () => {
    const button = document.querySelector('glass-button')!;
    const names: string[] = [];
    const original = button.dispatchEvent.bind(button);
    button.dispatchEvent = (event: Event) => {
      names.push(event.type);
      return original(event);
    };
    button.setAttribute('loading', '');
    button.removeAttribute('loading');
    button.setAttribute('disabled', '');
    (button as HTMLElement).click();
    const settings = [
      'renderer', 'glassLevel', 'platform', 'controlSize', 'colorScheme', 'accent', 'font', 'textSizing', 'textScale', 'motion',
      'motionPress', 'motionState', 'transparency', 'contrast', 'focusRing', 'gestures', 'locale', 'dir',
    ];
    const own: string[] = [];
    for (let proto = Object.getPrototypeOf(button); proto && proto.constructor.name !== 'GlassElement'; proto = Object.getPrototypeOf(proto)) {
      for (const key of Object.getOwnPropertyNames(proto)) if (settings.includes(key)) own.push(`${proto.constructor.name}.${key}`);
    }
    return { names, own };
  });
  expect(result.names.filter((name) => name.startsWith('glass-'))).toEqual([]);
  expect(result.own).toEqual([]);
});
