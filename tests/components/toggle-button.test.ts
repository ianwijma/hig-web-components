// glass-toggle-button (S07): the pressed model, keyboard, aria-pressed, input and change, disabled and fieldset,
// form submit, reset and restore, the on look, glass levels, Increase Contrast, forced colours, RTL, platform sizes.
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
      lib: { entry: fileURLToPath(new URL('./toggle-button-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Toggle = HTMLElement & { pressed: boolean; defaultPressed: boolean; updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassToggle.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-toggle-button, glass-surface')].map(
        (e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete,
      ),
    );
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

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

/** Records the events of the first toggle button, in order, as `type` or `type:composed`. */
async function record() {
  await page.evaluate(() => {
    const w = window as unknown as { log: string[] };
    w.log = [];
    const el = document.querySelector('glass-toggle-button')!;
    for (const type of ['input', 'change', 'glass-pressed', 'glass-change']) {
      el.addEventListener(type, (event) => w.log.push(event.composed ? `${type}:composed` : type));
    }
  });
}
const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

const pressed = () => page.evaluate(() => (document.querySelector('glass-toggle-button') as Toggle).pressed);
const ariaPressed = () =>
  page.evaluate(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'));
const hasState = (state: string, selector = 'glass-toggle-button') =>
  page.evaluate(([s, sel]) => document.querySelector(sel as string)!.matches(`:state(${s})`), [state, selector]);
const style = (property: string, selector = 'button', index = 0) =>
  page.evaluate(
    ([p, s, i]) => {
      const root = document.querySelectorAll('glass-toggle-button')[i as number]!.shadowRoot!;
      return getComputedStyle(root.querySelector(s as string)!).getPropertyValue(p as string);
    },
    [property, selector, index] as const,
  );
const formData = () =>
  page.evaluate(() => new URLSearchParams(new FormData(document.querySelector('form')!) as unknown as Record<string, string>).toString());

// Pressed model

test('the pressed attribute is the default; the property is the current state', async () => {
  await mount('<glass-toggle-button pressed>Bold</glass-toggle-button>');
  expect(await pressed()).toBe(true);
  expect(await ariaPressed()).toBe('true');
  expect(await hasState('on')).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-toggle-button') as Toggle).pressed = false));
  await page.evaluate(() => (document.querySelector('glass-toggle-button') as Toggle).updateComplete);
  expect(await ariaPressed()).toBe('false');
  expect(await hasState('on')).toBe(false);
  // The attribute is the default only: it does not follow the property, and the property wins over a later attribute change.
  const attr = await page.evaluate(() => document.querySelector('glass-toggle-button')!.hasAttribute('pressed'));
  expect(attr).toBe(true);
  await page.evaluate(() => document.querySelector('glass-toggle-button')!.removeAttribute('pressed'));
  expect(await pressed()).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('glass-toggle-button') as Toggle).defaultPressed)).toBe(false);
});

test('before the attribute is changed by hand, the default drives the state', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  expect(await pressed()).toBe(false);
  await page.evaluate(() => document.querySelector('glass-toggle-button')!.setAttribute('pressed', ''));
  expect(await pressed()).toBe(true);
});

test('a pressed property set before define() is kept', async () => {
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-toggle-button') as Toggle;
    el.pressed = true;
    document.body.append(el);
    window.glassToggle.defineAll();
    await el.updateComplete;
    return { pressed: el.pressed, aria: el.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'), own: Object.hasOwn(el, 'pressed') };
  });
  expect(result).toEqual({ pressed: true, aria: 'true', own: false });
});

test('setting pressed from code fires no event', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  await record();
  await page.evaluate(() => ((document.querySelector('glass-toggle-button') as Toggle).pressed = true));
  await frames();
  expect(await log()).toEqual([]);
});

// Keyboard and pointer

test('click, Space and Enter toggle once each and fire input then change', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  await record();
  const button = page.getByRole('button', { name: 'Bold' });
  await button.click();
  expect(await pressed()).toBe(true);
  expect(await log()).toEqual(['input:composed', 'change']);
  await button.focus();
  await page.keyboard.press('Space');
  expect(await pressed()).toBe(false);
  await page.keyboard.press('Enter');
  expect(await pressed()).toBe(true);
  expect(await log()).toEqual(['input:composed', 'change', 'input:composed', 'change', 'input:composed', 'change']);
});

test('aria-pressed follows the state, and the role stays button', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  expect(await ariaPressed()).toBe('false');
  await page.getByRole('button', { name: 'Bold' }).click();
  await until(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed') === 'true');
  expect(await page.getByRole('button', { name: 'Bold', pressed: true }).count()).toBe(1);
});

test('only the native events fire: no custom event on a toggle', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  const names = await page.evaluate(async () => {
    const el = document.querySelector('glass-toggle-button')!;
    const seen: string[] = [];
    const original = el.dispatchEvent.bind(el);
    el.dispatchEvent = (event: Event) => {
      seen.push(event.type);
      return original(event);
    };
    el.shadowRoot!.querySelector('button')!.click();
    return seen;
  });
  expect(names).toEqual(['input', 'change']);
});

test('a cancelled click does not toggle', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  await record();
  await page.evaluate(() => document.querySelector('glass-toggle-button')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Bold' }).click();
  await frames();
  expect(await pressed()).toBe(false);
  expect(await log()).toEqual([]);
});

test('el.click() from code toggles like a native button', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button>');
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-toggle-button')!.click());
  expect(await pressed()).toBe(true);
});

// Disabled, loading, fieldset

test('disabled and loading never toggle', async () => {
  await mount('<glass-toggle-button disabled>A</glass-toggle-button><glass-toggle-button loading>B</glass-toggle-button>');
  await record();
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('glass-toggle-button')) {
      el.click();
      el.shadowRoot!.querySelector('button')!.click();
    }
  });
  await frames();
  expect(await page.evaluate(() => [...document.querySelectorAll<Toggle>('glass-toggle-button')].map((el) => el.pressed))).toEqual([false, false]);
  expect(await log()).toEqual([]);
});

test('a disabled fieldset disables the toggle', async () => {
  await mount('<fieldset disabled><glass-toggle-button>A</glass-toggle-button></fieldset>');
  expect(await hasState('disabled')).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('button')!.disabled)).toBe(true);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-toggle-button')!.click());
  expect(await pressed()).toBe(false);
});

// Forms

test('with a name it submits value while on and nothing while off; value defaults to on', async () => {
  await mount('<form><input name="q" value="a"><glass-toggle-button name="bold">Bold</glass-toggle-button></form>');
  expect(await formData()).toBe('q=a');
  await page.getByRole('button', { name: 'Bold' }).click();
  expect(await formData()).toBe('q=a&bold=on');
  await page.evaluate(() => document.querySelector('glass-toggle-button')!.setAttribute('value', 'yes'));
  await page.evaluate(() => (document.querySelector('glass-toggle-button') as Toggle).updateComplete);
  expect(await formData()).toBe('q=a&bold=yes');
  await page.getByRole('button', { name: 'Bold' }).click();
  expect(await formData()).toBe('q=a');
});

test('it never submits or resets the form on a click', async () => {
  await mount('<form><input name="q" value="a"><glass-toggle-button name="bold" type="submit">Bold</glass-toggle-button></form>');
  const result = await page.evaluate(async () => {
    let submits = 0;
    document.addEventListener('submit', (event) => {
      event.preventDefault();
      submits++;
    });
    document.querySelector<HTMLElement>('glass-toggle-button')!.shadowRoot!.querySelector('button')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return submits;
  });
  expect(result).toBe(0);
});

test('a form reset goes back to the pressed attribute', async () => {
  await mount('<form><glass-toggle-button name="a" pressed>On</glass-toggle-button><glass-toggle-button name="b">Off</glass-toggle-button></form>');
  await page.evaluate(() => {
    const [a, b] = document.querySelectorAll<Toggle>('glass-toggle-button');
    a!.pressed = false;
    b!.pressed = true;
  });
  expect(await formData()).toBe('b=on');
  await page.evaluate(() => document.querySelector('form')!.reset());
  expect(await formData()).toBe('a=on');
  expect(await page.evaluate(() => [...document.querySelectorAll<Toggle>('glass-toggle-button')].map((el) => el.pressed))).toEqual([true, false]);
});

test('a form restore brings back on and off', async () => {
  await mount('<form><glass-toggle-button name="a">A</glass-toggle-button></form>');
  await page.evaluate(() => {
    const el = document.querySelector('glass-toggle-button') as Toggle & { formStateRestoreCallback(s: string, m: string): void };
    el.formStateRestoreCallback('on', 'restore');
  });
  expect(await pressed()).toBe(true);
  expect(await formData()).toBe('a=on');
  await page.evaluate(() => {
    const el = document.querySelector('glass-toggle-button') as Toggle & { formStateRestoreCallback(s: string, m: string): void };
    el.formStateRestoreCallback('off', 'restore');
  });
  expect(await pressed()).toBe(false);
});

// Look

test('off never has a tint fill: on and off differ for every variant (S07-i)', async () => {
  // variant: [look when off, look when on]
  const looks: Record<string, [string, string]> = {
    borderless: ['borderless', 'bordered-tinted'],
    bordered: ['bordered', 'bordered-tinted'],
    'bordered-tinted': ['bordered', 'bordered-tinted'],
    'bordered-prominent': ['bordered', 'bordered-prominent'],
    glass: ['glass', 'bordered-tinted'],
    'glass-prominent': ['glass', 'glass-prominent'],
  };
  const variants = Object.keys(looks);
  await mount(
    variants.map((v) => `<glass-toggle-button variant="${v}" platform="ios">${v}</glass-toggle-button>`).join('') +
      variants.map((v) => `<glass-toggle-button variant="${v}" pressed platform="ios">${v}</glass-toggle-button>`).join(''),
  );
  const result = await page.evaluate(() =>
    [...document.querySelectorAll('glass-toggle-button')].map((el) => ({
      look: ['borderless', 'bordered', 'bordered-tinted', 'bordered-prominent', 'glass', 'glass-prominent'].filter((n) => el.matches(`:state(variant-${n})`)),
      fill: getComputedStyle(el.shadowRoot!.querySelector('.fill') ?? el.shadowRoot!.querySelector('button')!).backgroundColor,
      surface: el.shadowRoot!.querySelector('glass-surface') !== null,
    })),
  );
  variants.forEach((v, i) => {
    const off = result[i]!;
    const on = result[i + variants.length]!;
    expect(off.look, `${v} off`).toEqual([looks[v]![0]]);
    expect(on.look, `${v} on`).toEqual([looks[v]![1]]);
    expect(off.look, `${v} differs`).not.toEqual(on.look);
  });
  // A glass variant embeds a surface only while it keeps a glass look.
  expect(result[variants.indexOf('glass')]!.surface).toBe(true);
  expect(result[variants.indexOf('glass') + variants.length]!.surface).toBe(false);
  expect(result[variants.indexOf('glass-prominent')]!.surface).toBe(true);
  expect(result[variants.indexOf('glass-prominent') + variants.length]!.surface).toBe(true);
  // The tinted looks have a different fill from their off twin.
  for (const v of ['bordered-tinted', 'bordered-prominent', 'bordered', 'borderless']) {
    expect(result[variants.indexOf(v)]!.fill, `${v} fill`).not.toBe(result[variants.indexOf(v) + variants.length]!.fill);
  }
});

test('toggling swaps the look live', async () => {
  await mount('<glass-toggle-button variant="glass" renderer="svg">A</glass-toggle-button>');
  expect(await page.evaluate(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('glass-surface') !== null)).toBe(true);
  await page.getByRole('button', { name: 'A' }).click();
  await until(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('glass-surface') === null);
  await page.getByRole('button', { name: 'A' }).click();
  await until(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('glass-surface') !== null);
});

test('the off glass look follows the glass levels; every level draws', async () => {
  for (const level of ['regular', 'clear', 'frosted']) {
    await mount(`<glass-toggle-button variant="glass" glass-level="${level}">A</glass-toggle-button>`);
    expect(await page.evaluate(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('glass-surface') !== null)).toBe(true);
    expect(await hasState(`glass-level-${level}`)).toBe(true);
  }
});

test('the on label is the accent text colour in light and dark', async () => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await mount('<glass-toggle-button pressed>A</glass-toggle-button><glass-toggle-button variant="bordered-tinted" pressed>B</glass-toggle-button>');
    const off = await style('color', 'button', 1);
    const on = await style('color', 'button', 0);
    expect(on).not.toBe('');
    // Same look (bordered-tinted), so the same colours.
    expect(on).toBe(off);
  }
});

test('platform sizes: ios and macos heights follow control-size', async () => {
  const heights: Record<string, number> = {};
  for (const platform of ['ios', 'macos']) {
    await mount(`<glass-toggle-button platform="${platform}" control-size="medium">A</glass-toggle-button>`);
    heights[platform] = await page.evaluate(() => document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('button')!.getBoundingClientRect().height);
  }
  expect(Math.round(heights.ios!)).toBeGreaterThan(Math.round(heights.macos!));
});

test('Increase Contrast: bold label and a bordered fill, also when on', async () => {
  await mount('<glass-toggle-button pressed>A</glass-toggle-button>');
  await page.evaluate(() => window.glassToggle.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-toggle-button')!.matches(':state(more-contrast)'));
  expect(Number(await style('font-weight'))).toBeGreaterThanOrEqual(700);
  expect(parseFloat(await style('border-top-width', '.fill'))).toBeGreaterThan(0);
});

test('forced colours: system colours when off and on', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-toggle-button>A</glass-toggle-button><glass-toggle-button pressed>B</glass-toggle-button>');
  const probe = await page.evaluate(() => {
    const el = document.createElement('div');
    document.body.append(el);
    el.style.color = 'ButtonText';
    return getComputedStyle(el).color;
  });
  expect(await style('color', 'button', 0)).toBe(probe);
  expect(parseFloat(await style('border-top-width', '.fill', 1))).toBeGreaterThan(0);
  // On differs from off: the highlight pair (off keeps ButtonFace, ButtonText).
  const pair = await page.evaluate(() => {
    const read = (value: string, property: 'color' | 'backgroundColor') => {
      const el = document.createElement('div');
      document.body.append(el);
      el.style[property] = value;
      return getComputedStyle(el)[property];
    };
    return { highlight: read('Highlight', 'backgroundColor'), highlightText: read('HighlightText', 'color'), face: read('ButtonFace', 'backgroundColor') };
  });
  expect(await style('background-color', '.fill', 1)).toBe(pair.highlight);
  expect(await style('color', 'button', 1)).toBe(pair.highlightText);
  expect(await style('background-color', '.fill', 0)).toBe(pair.face);
  expect(await style('background-color', '.fill', 0)).not.toBe(await style('background-color', '.fill', 1));
  expect(await style('color', 'button', 0)).not.toBe(await style('color', 'button', 1));
});

test('forced colours: a focused on toggle button has a ring that differs from its fill, and disabled on differs from disabled off', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-toggle-button pressed>A</glass-toggle-button><glass-toggle-button disabled>B</glass-toggle-button><glass-toggle-button disabled pressed>C</glass-toggle-button>');
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const base = document.querySelector('glass-toggle-button')!.shadowRoot!.querySelector('button')!;
    const fill = getComputedStyle(base.parentElement!.querySelector('.fill')!).backgroundColor;
    const cs = getComputedStyle(base);
    return { focused: base.matches(':focus-visible'), color: cs.outlineColor, offset: cs.outlineOffset, width: cs.outlineWidth, fill };
  });
  expect(ring.focused).toBe(true);
  expect(ring.color).not.toBe(ring.fill);
  expect(parseFloat(ring.offset)).toBeGreaterThan(0);
  expect(parseFloat(ring.width)).toBeGreaterThan(0);
  // Disabled: on and off stay different.
  expect(await style('background-color', '.fill', 1)).not.toBe(await style('background-color', '.fill', 2));
  expect(await style('color', 'button', 1)).not.toBe(await style('color', 'button', 2));
});

test('RTL: the icon leads on the right', async () => {
  await mount('<glass-toggle-button dir="rtl" pressed><glass-tabler-icon slot="icon"></glass-tabler-icon>Bold</glass-toggle-button>');
  const positions = await page.evaluate(() => {
    const root = document.querySelector('glass-toggle-button')!.shadowRoot!;
    return { icon: root.querySelector('.icon')!.getBoundingClientRect().left, label: root.querySelector('.label')!.getBoundingClientRect().left };
  });
  expect(positions.icon).toBeGreaterThan(positions.label);
});

test('the accessible name is the label text', async () => {
  await mount('<glass-toggle-button>Bold</glass-toggle-button><glass-toggle-button aria-label="Italic">I</glass-toggle-button>');
  expect(await page.getByRole('button', { name: 'Bold' }).count()).toBe(1);
  expect(await page.getByRole('button', { name: 'Italic' }).count()).toBe(1);
});
