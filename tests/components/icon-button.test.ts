// glass-icon-button (S06 C1-02): click, form submit and reset, disabled, loading, name and value, keyboard,
// accessible name, icon property and slot, shape, Increase Contrast, forced colours, RTL.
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
      lib: { entry: fileURLToPath(new URL('./icon-button-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

/** Defines the elements and mounts the markup. A `glass-icon-button` with `data-icon` gets the icon property. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassIconButton.defineAll();
    document.body.innerHTML = m;
    window.glassIconButton.giveIcons();
    const all = () => [...document.querySelectorAll('glass-icon-button, glass-surface, glass-spinner, glass-tabler-icon')] as Updatable[];
    await Promise.all(all().map((e) => e.updateComplete));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await Promise.all(all().map((e) => e.updateComplete));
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

/** Counts `click` events that reach the document, and the `submit` events and their form data. */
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
      const root = document.querySelector('glass-icon-button')!.shadowRoot!;
      return getComputedStyle(root.querySelector(s as string)!).getPropertyValue(p as string);
    },
    [property, selector],
  );

const hasState = (state: string) => page.evaluate((s) => document.querySelector('glass-icon-button')!.matches(`:state(${s})`), state);

// Click, keyboard, name

test('a click fires once: pointer, Enter and Space', async () => {
  await mount('<glass-icon-button data-icon type="button" label="Settings"></glass-icon-button>');
  await listen();
  await page.getByRole('button', { name: 'Settings' }).click();
  expect((await counts()).clicks).toBe(1);
  await page.getByRole('button', { name: 'Settings' }).focus();
  await page.keyboard.press('Enter');
  expect((await counts()).clicks).toBe(2);
  await page.keyboard.press('Space');
  expect((await counts()).clicks).toBe(3);
});

test('the accessible name comes from label, and aria-label and aria-labelledby on the host win', async () => {
  await mount(`
    <glass-icon-button data-icon label="From label"></glass-icon-button>
    <glass-icon-button data-icon label="Ignored" aria-label="From aria-label"></glass-icon-button>
    <span id="name">From labelledby</span>
    <glass-icon-button data-icon label="Ignored" aria-label="Ignored too" aria-labelledby="name"></glass-icon-button>
    <glass-icon-button data-icon aria-label="Only aria-label"></glass-icon-button>`);
  for (const name of ['From label', 'From aria-label', 'From labelledby', 'Only aria-label']) {
    expect(await page.getByRole('button', { name, exact: true }).count(), name).toBe(1);
  }
  expect(await page.getByRole('button', { name: 'Ignored' }).count()).toBe(0);
});

test('the name follows a change of label and of aria-label at run time', async () => {
  await mount('<glass-icon-button data-icon label="One"></glass-icon-button>');
  expect(await page.getByRole('button', { name: 'One', exact: true }).count()).toBe(1);
  await page.evaluate(() => document.querySelector('glass-icon-button')!.setAttribute('label', 'Two'));
  await until(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-label') === 'Two');
  expect(await page.getByRole('button', { name: 'Two', exact: true }).count()).toBe(1);
  await page.evaluate(() => document.querySelector('glass-icon-button')!.setAttribute('aria-label', 'Host'));
  await until(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-label') === 'Host');
  await page.evaluate(() => document.querySelector('glass-icon-button')!.removeAttribute('aria-label'));
  await until(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-label') === 'Two');
});

test('a button without a name warns in development builds, one with a name does not', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-icon-button data-icon label="Named"></glass-icon-button>');
  await frames();
  expect(warnings.filter((text) => text.includes('no accessible name'))).toEqual([]);
  await mount('<glass-icon-button data-icon></glass-icon-button>');
  await frames();
  expect(warnings.filter((text) => text.includes('no accessible name')).length).toBe(1);
});

test('a slotted icon with its own label names the button: no warning', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await mount('<glass-icon-button><glass-tabler-icon label="Add"></glass-tabler-icon></glass-icon-button>');
  await frames();
  expect(warnings.filter((text) => text.includes('no accessible name'))).toEqual([]);
});

// Icon

test('the icon property draws an internal glass-tabler-icon, hidden from assistive technology', async () => {
  await mount('<glass-icon-button data-icon label="Settings"></glass-icon-button>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-icon-button')!.shadowRoot!;
    const glyph = root.querySelector('glass-tabler-icon') as (HTMLElement & { shadowRoot: ShadowRoot }) | null;
    return {
      glyph: glyph !== null,
      ariaHidden: glyph?.getAttribute('aria-hidden'),
      paths: glyph?.shadowRoot.querySelectorAll('path').length ?? 0,
      slot: root.querySelector('slot') !== null,
    };
  });
  expect(result).toMatchObject({ glyph: true, ariaHidden: 'true', slot: false });
  expect(result.paths).toBeGreaterThan(0);
});

test('without the icon property the default slot takes any icon element', async () => {
  await mount('<glass-icon-button label="Add"><glass-tabler-icon></glass-tabler-icon></glass-icon-button>');
  const result = await page.evaluate(() => {
    const button = document.querySelector('glass-icon-button')!;
    const slot = button.shadowRoot!.querySelector('slot')!;
    return { internal: button.shadowRoot!.querySelector('glass-tabler-icon') !== null, assigned: slot.assignedElements().map((e) => e.localName) };
  });
  expect(result).toEqual({ internal: false, assigned: ['glass-tabler-icon'] });
});

test('the icon is as large as the label text of a button', async () => {
  await mount('<glass-icon-button data-icon label="Settings" platform="ios" control-size="medium"></glass-icon-button><glass-button platform="ios" control-size="medium">A</glass-button>');
  const sizes = await page.evaluate(() => {
    const own = document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('glass-tabler-icon') as HTMLElement;
    return { icon: own.getBoundingClientRect().width, fontSize: parseFloat(getComputedStyle(document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!).fontSize) };
  });
  expect(sizes.icon).toBeGreaterThanOrEqual(sizes.fontSize);
  expect(sizes.icon).toBeLessThan(sizes.fontSize * 2);
});

// Forms

test('type=submit (the default) submits the form once and sends its own name and value, only for that submit', async () => {
  await mount('<form><input name="q" value="a"><glass-icon-button data-icon label="Save" name="action" value="save"></glass-icon-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.evaluate(() => document.querySelector('form')!.requestSubmit());
  const result = await counts();
  expect(result.submits).toBe(2);
  expect(result.data).toEqual(['q=a&action=save', 'q=a']);
});

test('type=reset resets the form', async () => {
  await mount('<form><input name="q" value="a"><glass-icon-button data-icon label="Reset" type="reset"></glass-icon-button></form>');
  await page.evaluate(() => (document.querySelector('input')!.value = 'changed'));
  await page.getByRole('button', { name: 'Reset' }).click();
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('a');
});

test('type=button neither submits nor resets', async () => {
  await mount('<form><input name="q" value="a"><glass-icon-button data-icon label="Plain" type="button"></glass-icon-button></form>');
  await listen();
  await page.evaluate(() => (document.querySelector('input')!.value = 'changed'));
  await page.getByRole('button', { name: 'Plain' }).click();
  expect((await counts()).submits).toBe(0);
  expect(await page.evaluate(() => document.querySelector('input')!.value)).toBe('changed');
});

test('Enter and Space submit', async () => {
  await mount('<form><glass-icon-button data-icon label="Go"></glass-icon-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect((await counts()).submits).toBe(2);
});

test('a click that is cancelled does not submit', async () => {
  await mount('<form><glass-icon-button data-icon label="Go"></glass-icon-button></form>');
  await listen();
  await page.evaluate(() => document.querySelector('glass-icon-button')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Go' }).click();
  expect((await counts()).submits).toBe(0);
});

// Disabled and loading

test('disabled: no click, no submit, not focusable; a disabled fieldset does the same', async () => {
  await mount(
    '<form><glass-icon-button data-icon label="Go" disabled></glass-icon-button><fieldset disabled><glass-icon-button data-icon label="Fs"></glass-icon-button></fieldset><button id="after" type="button">after</button></form>',
  );
  await listen();
  await page.evaluate(() => {
    for (const button of document.querySelectorAll<HTMLElement>('glass-icon-button')) button.click();
  });
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  expect(await hasState('disabled')).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-icon-button')].map((b) => b.shadowRoot!.querySelector('button')!.disabled))).toEqual([true, true]);
});

test('loading: the spinner replaces the icon, the button keeps focus and is aria-busy, a click does nothing', async () => {
  await mount('<form><glass-icon-button data-icon label="Go"></glass-icon-button></form>');
  await listen();
  await page.getByRole('button', { name: 'Go' }).focus();
  await page.evaluate(() => document.querySelector('glass-icon-button')!.setAttribute('loading', ''));
  await until(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('glass-spinner') !== null);
  const state = await page.evaluate(() => {
    const root = document.querySelector('glass-icon-button')!.shadowRoot!;
    return {
      focus: root.activeElement?.localName,
      busy: root.querySelector('button')!.getAttribute('aria-busy'),
      spinnerHidden: root.querySelector('glass-spinner')!.getAttribute('aria-hidden'),
      iconShown: root.querySelector<HTMLElement>('.icon')!.getClientRects().length > 0,
      spinnerShown: root.querySelector<HTMLElement>('glass-spinner')!.getClientRects().length > 0,
    };
  });
  expect(state).toEqual({ focus: 'button', busy: 'true', spinnerHidden: 'true', iconShown: false, spinnerShown: true });
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Go' }).click();
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-icon-button')!.click());
  expect(await counts()).toEqual({ clicks: 0, submits: 0, data: [] });
});

// Looks and shape

test('every look draws: the default is bordered, glass looks embed a glass-surface and flat looks do not', async () => {
  await mount(
    '<glass-icon-button data-icon label="A"></glass-icon-button><glass-icon-button data-icon label="B" variant="glass"></glass-icon-button><glass-icon-button data-icon label="C" variant="glass-prominent"></glass-icon-button><glass-icon-button data-icon label="D" variant="nope"></glass-icon-button>',
  );
  const result = await page.evaluate(() =>
    [...document.querySelectorAll('glass-icon-button')].map((b) => ({ bordered: b.matches(':state(variant-bordered)'), surface: b.shadowRoot!.querySelector('glass-surface') !== null })),
  );
  expect(result).toEqual([
    { bordered: true, surface: false },
    { bordered: false, surface: true },
    { bordered: false, surface: true },
    { bordered: true, surface: false },
  ]);
});

test('roles are looks: primary is filled like bordered-prominent, destructive is red', async () => {
  const fill = async (attributes: string) => {
    await mount(`<glass-icon-button data-icon label="A" ${attributes}></glass-icon-button>`);
    return page.evaluate(() => getComputedStyle(document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('.fill')!).backgroundColor);
  };
  const primary = await fill('button-role="primary" variant="borderless"');
  expect(primary).toBe(await fill('variant="bordered-prominent"'));
  expect(primary).not.toBe('rgba(0, 0, 0, 0)');
  expect(await fill('variant="bordered-prominent" button-role="destructive"')).not.toBe(primary);
});

test('the shape is a square with the control height as its side', async () => {
  const box = async (attributes: string) => {
    await mount(`<glass-icon-button data-icon label="A" ${attributes}></glass-icon-button>`);
    return page.evaluate(() => {
      const inner = document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!;
      const rect = inner.getBoundingClientRect();
      return { width: Math.round(rect.width), height: Math.round(rect.height) };
    });
  };
  expect(await box('platform="ios" control-size="small"')).toEqual({ width: 28, height: 28 });
  expect(await box('platform="ios" control-size="medium"')).toEqual({ width: 34, height: 34 });
  expect(await box('platform="ios" control-size="large"')).toEqual({ width: 50, height: 50 });
});

test('on touch the hit area is at least 44 in both axes and the look keeps its square', async () => {
  const touch = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 400, height: 400 } });
  const touchPage = await touch.newPage();
  await touchPage.goto('about:blank');
  await touchPage.addScriptTag({ content: code });
  const result = await touchPage.evaluate(async () => {
    window.glassIconButton.defineAll();
    document.body.innerHTML =
      '<glass-icon-button label="S" platform="ios" control-size="small"></glass-icon-button>' +
      '<glass-icon-button label="M" platform="ios" control-size="medium"></glass-icon-button>' +
      '<glass-icon-button label="L" platform="ios" control-size="large"></glass-icon-button>';
    const all = [...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-icon-button')];
    await Promise.all(all.map((e) => e.updateComplete));
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      sizes: all.map((button) => {
        const inner = button.shadowRoot!.querySelector('button')!;
        const before = getComputedStyle(inner, '::before');
        const look = inner.getBoundingClientRect();
        return { look: [Math.round(look.width), Math.round(look.height)], hit: [parseFloat(before.width), parseFloat(before.height)] };
      }),
    };
  });
  await touch.close();
  if (!result.coarse) return console.warn(`${engineName}: no coarse pointer, skipped`); // The engine reports a fine pointer even with touch emulation.
  expect(result.sizes.map((size) => size.look)).toEqual([[28, 28], [34, 34], [50, 50]]);
  for (const size of result.sizes) {
    expect(size.hit[0]).toBeGreaterThanOrEqual(44);
    expect(size.hit[1]).toBeGreaterThanOrEqual(44);
  }
});

test('on touch a standalone icon button is hit 44x44, and in a group the hit areas split at the shared edge', async () => {
  const touch = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 400, height: 400 } });
  const touchPage = await touch.newPage();
  await touchPage.goto('about:blank');
  await touchPage.addScriptTag({ content: code });
  const result = await touchPage.evaluate(async () => {
    window.glassIconButton.defineAll();
    const button = (id: string) => `<glass-icon-button id="${id}" label="${id}" platform="ios" control-size="medium"></glass-icon-button>`;
    document.body.innerHTML =
      `<div style="padding: 60px">${button('solo')}</div>` +
      `<glass-button-group id="row" style="margin: 20px 60px">${button('a')}${button('b')}</glass-button-group>` +
      `<glass-button-group id="col" orientation="vertical" style="margin: 20px 60px">${button('c')}${button('d')}</glass-button-group>`;
    const all = [...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-icon-button, glass-button-group')];
    await Promise.all(all.map((e) => e.updateComplete));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const rect = (id: string) => document.getElementById(id)!.getBoundingClientRect();
    const hit = (x: number, y: number) => document.elementFromPoint(x, y)?.id ?? null;
    const solo = rect('solo');
    const a = rect('a');
    const b = rect('b');
    const c = rect('c');
    const d = rect('d');
    const midY = a.top + a.height / 2;
    const midX = c.left + c.width / 2;
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      soloSides: [hit(solo.left - 4, solo.top + 17), hit(solo.right + 4, solo.top + 17), hit(solo.left + 17, solo.top - 4), hit(solo.left + 17, solo.bottom + 4)],
      soloOutside: hit(solo.left - 7, solo.top + 17),
      // Whole pixels: hit testing snaps to the pixel grid. The last pixel of A and the first of B, either side of the shared edge.
      row: [hit(a.right - 1, midY), hit(b.left, midY), hit(a.left + 1, midY), hit(b.right - 1, midY)],
      col: [hit(midX, c.bottom - 1), hit(midX, d.top), hit(c.left + 1, c.top + 1), hit(d.right - 1, d.bottom - 1)],
      // Within a subpixel (WebKit lays the group out on fractions).
      shared: [Math.abs(a.right - b.left) < 0.5, Math.abs(c.bottom - d.top) < 0.5],
      // The hit boxes themselves (the `::before` of the inner button): [width, height] of a standalone and of a member of each group.
      boxes: ['solo', 'a', 'c'].map((id) => {
        const style = getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector('button')!, '::before');
        return [Math.round(parseFloat(style.width)), Math.round(parseFloat(style.height))];
      }),
    };
  });
  await touch.close();
  if (!result.coarse) return console.warn(`${engineName}: no coarse pointer, skipped`);
  // The hit boxes (all engines): standalone 44x44, a member of a horizontal group is 34 wide (its own box) and 44 tall, of a vertical group 44 wide and 34 tall.
  expect(result.boxes).toEqual([[44, 44], [34, 44], [44, 34]]);
  expect(result.shared).toEqual([true, true]);
  expect(result.soloSides).toEqual(['solo', 'solo', 'solo', 'solo']);
  // WebKit widens `elementFromPoint` by itself in touch mode (a point 7px outside still hits the button, and a point inside the last pixel
  // of a button can hit its neighbour), so the point checks cannot hold there; the box check above covers it.
  if (engineName === 'webkit') return console.warn('webkit: skipping the elementFromPoint miss and split checks (WebKit widens touch hit testing)');
  expect(result.soloOutside).not.toBe('solo');
  expect(result.row).toEqual(['a', 'b', 'a', 'b']);
  expect(result.col).toEqual(['c', 'd', 'c', 'd']);
});

test('the square grows with the text scale and stays square', async () => {
  const side = async (scale: number) => {
    await mount('<glass-icon-button data-icon label="A" platform="ios" control-size="medium"></glass-icon-button>');
    await page.evaluate((value) => window.glassIconButton.configure({ textScale: value }), scale);
    await frames();
    return page.evaluate(() => {
      const inner = document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!;
      const icon = inner.querySelector('glass-tabler-icon')!.getBoundingClientRect();
      const rect = inner.getBoundingClientRect();
      return { width: rect.width, height: rect.height, icon: icon.width };
    });
  };
  const normal = await side(1);
  const large = await side(2.5);
  expect(Math.round(normal.width)).toBe(34);
  expect(large.width).toBeGreaterThan(normal.width);
  expect(Math.abs(large.width - large.height)).toBeLessThan(0.5);
  expect(large.width).toBeGreaterThanOrEqual(large.icon);
});

test('iOS is a circle; macOS small and medium are rounded rectangles and macOS large is a circle', async () => {
  const radius = async (attributes: string) => {
    await mount(`<glass-icon-button data-icon label="A" ${attributes}></glass-icon-button>`);
    const [value, height] = await page.evaluate(() => {
      const inner = document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!;
      return [parseFloat(getComputedStyle(inner).borderTopLeftRadius), inner.getBoundingClientRect().height];
    });
    return { value: value!, height: height! };
  };
  const ios = await radius('platform="ios" control-size="medium"');
  const small = await radius('platform="macos" control-size="small"');
  const medium = await radius('platform="macos" control-size="medium"');
  const large = await radius('platform="macos" control-size="large"');
  expect(ios.value).toBeGreaterThanOrEqual(ios.height / 2);
  expect(small.value).toBeLessThan(small.height / 2);
  expect(medium.value).toBeLessThan(medium.height / 2);
  expect(large.value).toBeGreaterThanOrEqual(large.height / 2);
});

test('the glass surface follows the shape: capsule on iOS, control on macOS medium', async () => {
  await mount('<glass-icon-button data-icon label="A" variant="glass" platform="ios"></glass-icon-button>');
  const radius = () => page.evaluate(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('glass-surface')!.getAttribute('radius'));
  expect(await radius()).toBe('capsule');
  await page.evaluate(() => document.querySelector('glass-icon-button')!.setAttribute('platform', 'macos'));
  await until(() => document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('glass-surface')!.getAttribute('radius') === 'control');
  expect(await radius()).toBe('control');
});

test('press: the state is set and the inner button scales to 0.96 (Reduce Motion: at once)', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-icon-button data-icon type="button" label="Save"></glass-icon-button>');
  const box = (await page.getByRole('button', { name: 'Save' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(true);
  expect(await style('scale')).toBe('0.96');
  await page.mouse.up();
  expect(await hasState('pressed')).toBe(false);
});

// Contrast, forced colours, RTL

test('Increase Contrast: a border around the fill and a bold stroke on the icon label', async () => {
  await mount('<glass-icon-button data-icon type="button" label="A"></glass-icon-button>');
  expect(parseFloat(await style('border-top-width', '.fill'))).toBe(0);
  await page.evaluate(() => window.glassIconButton.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-icon-button')!.matches(':state(more-contrast)'));
  expect(Number(await style('font-weight'))).toBeGreaterThanOrEqual(700);
  expect(parseFloat(await style('border-top-width', '.fill'))).toBeGreaterThan(0);
});

test('forced colours: system colours, a ButtonText border, GrayText when disabled', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-icon-button data-icon type="button" label="A"></glass-icon-button><glass-icon-button data-icon type="button" label="B" disabled></glass-icon-button>');
  const colors = await page.evaluate(() =>
    [...document.querySelectorAll('glass-icon-button')].map((b) => {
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

test('RTL: the button keeps its square size and the icon stays centred', async () => {
  await mount('<glass-icon-button data-icon type="button" label="A" dir="rtl" platform="ios"></glass-icon-button>');
  const result = await page.evaluate(() => {
    const inner = document.querySelector('glass-icon-button')!.shadowRoot!.querySelector('button')!;
    const rect = inner.getBoundingClientRect();
    const icon = inner.querySelector('.icon')!.getBoundingClientRect();
    return { square: Math.round(rect.width) === Math.round(rect.height), offset: Math.abs(icon.left + icon.width / 2 - (rect.left + rect.width / 2)) };
  });
  expect(result.square).toBe(true);
  expect(result.offset).toBeLessThan(1);
});

// Contract

test('no glass-* event, and no member is named like a setting', async () => {
  await mount('<glass-icon-button data-icon type="button" label="A"></glass-icon-button>');
  const result = await page.evaluate(() => {
    const button = document.querySelector('glass-icon-button')!;
    const names: string[] = [];
    const original = button.dispatchEvent.bind(button);
    button.dispatchEvent = (event: Event) => {
      names.push(event.type);
      return original(event);
    };
    button.setAttribute('loading', '');
    button.removeAttribute('loading');
    (button as HTMLElement).click();
    const settings = ['renderer', 'glassLevel', 'platform', 'controlSize', 'colorScheme', 'accent', 'motion', 'transparency', 'contrast', 'locale', 'dir'];
    const own: string[] = [];
    for (let proto = Object.getPrototypeOf(button); proto && proto.constructor.name !== 'GlassElement'; proto = Object.getPrototypeOf(proto)) {
      for (const key of Object.getOwnPropertyNames(proto)) if (settings.includes(key)) own.push(`${proto.constructor.name}.${key}`);
    }
    return { names, own };
  });
  expect(result.names.filter((name) => name.startsWith('glass-'))).toEqual([]);
  expect(result.own).toEqual([]);
});
