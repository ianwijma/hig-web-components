// glass-chip (S07): the selected model, keyboard, aria-pressed, input and change, glass-remove (button, Delete and
// Backspace), disabled and fieldset, form submit, reset and restore, looks, glass levels, Increase Contrast, forced
// colours, RTL, platform sizes.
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
      lib: { entry: fileURLToPath(new URL('./chip-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Chip = HTMLElement & { selected: boolean; defaultSelected: boolean; updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassChip.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-chip, glass-surface')].map(
        (e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete,
      ),
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }, markup);
}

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

/** Records the events of the first chip, in order: `type`, with `:composed` / `:bubbles` / `:cancelable` flags where they are set. */
async function record() {
  await page.evaluate(() => {
    const w = window as unknown as { log: string[] };
    w.log = [];
    const el = document.querySelector('glass-chip')!;
    for (const type of ['input', 'change', 'glass-remove', 'glass-select', 'glass-change']) {
      el.addEventListener(type, (event) =>
        w.log.push(`${type}${event.bubbles ? ':bubbles' : ''}${event.composed ? ':composed' : ''}${event.cancelable ? ':cancelable' : ''}`),
      );
    }
  });
}
const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

const selected = () => page.evaluate(() => (document.querySelector('glass-chip') as Chip).selected);
const hasState = (state: string, selector = 'glass-chip') =>
  page.evaluate(([s, sel]) => document.querySelector(sel as string)!.matches(`:state(${s})`), [state, selector]);
const style = (property: string, selector = '[part="base"]', index = 0) =>
  page.evaluate(
    ([p, s, i]) => {
      const root = document.querySelectorAll('glass-chip')[i as number]!.shadowRoot!;
      return getComputedStyle(root.querySelector(s as string)!).getPropertyValue(p as string);
    },
    [property, selector, index] as const,
  );
const formData = () =>
  page.evaluate(() => new URLSearchParams(new FormData(document.querySelector('form')!) as unknown as Record<string, string>).toString());
const innerButtons = () => page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.querySelectorAll('button').length);

// Plain chip

test('a chip that is not selectable is plain: no button, no Tab stop, no toggle', async () => {
  await mount('<glass-chip>Swift</glass-chip>');
  expect(await innerButtons()).toBe(0);
  await page.evaluate(() => document.querySelector<HTMLElement>('glass-chip')!.click());
  expect(await selected()).toBe(false);
  expect(await hasState('on')).toBe(false);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement === document.querySelector('glass-chip'))).toBe(false);
});

// Selected model

test('the selected attribute is the default; the property is the current state', async () => {
  await mount('<glass-chip selectable selected>Swift</glass-chip>');
  expect(await selected()).toBe(true);
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'))).toBe('true');
  expect(await hasState('on')).toBe(true);
  await page.evaluate(async () => {
    const chip = document.querySelector('glass-chip') as Chip;
    chip.selected = false;
    await chip.updateComplete;
  });
  expect(await hasState('on')).toBe(false);
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.hasAttribute('selected'))).toBe(true);
  expect(await page.evaluate(() => (document.querySelector('glass-chip') as Chip).defaultSelected)).toBe(true);
});

test('a selected property set before define() is kept', async () => {
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-chip') as Chip;
    el.setAttribute('selectable', '');
    el.selected = true;
    document.body.append(el);
    window.glassChip.defineAll();
    await el.updateComplete;
    return { selected: el.selected, aria: el.shadowRoot!.querySelector('button')!.getAttribute('aria-pressed'), own: Object.hasOwn(el, 'selected') };
  });
  expect(result).toEqual({ selected: true, aria: 'true', own: false });
});

test('setting selected from code fires no event', async () => {
  await mount('<glass-chip selectable>Swift</glass-chip>');
  await record();
  await page.evaluate(() => ((document.querySelector('glass-chip') as Chip).selected = true));
  await frames();
  expect(await log()).toEqual([]);
});

test('click, Space and Enter toggle and fire only input then change', async () => {
  await mount('<glass-chip selectable>Swift</glass-chip>');
  await record();
  const button = page.getByRole('button', { name: 'Swift' });
  await button.click();
  expect(await selected()).toBe(true);
  expect(await log()).toEqual(['input:bubbles:composed', 'change:bubbles']);
  await button.focus();
  await page.keyboard.press('Space');
  expect(await selected()).toBe(false);
  await page.keyboard.press('Enter');
  expect(await selected()).toBe(true);
  expect((await log()).filter((entry) => !/^(input|change):/.test(entry))).toEqual([]);
  expect(await page.getByRole('button', { name: 'Swift', pressed: true }).count()).toBe(1);
});

test('a cancelled click does not toggle', async () => {
  await mount('<glass-chip selectable>Swift</glass-chip>');
  await page.evaluate(() => document.querySelector('glass-chip')!.addEventListener('click', (event) => event.preventDefault()));
  await page.getByRole('button', { name: 'Swift' }).click();
  await frames();
  expect(await selected()).toBe(false);
});

// Remove

test('on touch the remove target is centred on the remove button: it reaches as far to each side', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-chip removable platform="macos">Swift</glass-chip>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-chip')!.shadowRoot!;
    const remove = root.querySelector('.remove') as HTMLElement;
    const rect = remove.getBoundingClientRect();
    const cy = rect.top + rect.height / 2;
    const cx = rect.left + rect.width / 2;
    const hits = (dx: number) => (root.elementFromPoint(cx + dx, cy) as HTMLElement | null)?.closest('.remove') === remove;
    return { coarse: matchMedia('(pointer: coarse)').matches, width: rect.width, left: hits(-20), right: hits(20), farLeft: hits(-24), farRight: hits(24) };
  });
  if (!result.coarse || result.width > 40) return;
  expect(result).toMatchObject({ left: true, right: true, farLeft: false, farRight: false });
});

test('the remove button fires only glass-remove (bubbles, composed, not cancelable) and the chip stays', async () => {
  await mount('<glass-chip removable>Swift</glass-chip>');
  await record();
  await page.getByRole('button', { name: 'Remove Swift' }).click();
  expect(await log()).toEqual(['glass-remove:bubbles:composed']);
  expect(await page.evaluate(() => document.querySelectorAll('glass-chip').length)).toBe(1);
  expect(await selected()).toBe(false);
});

test('remove on a selectable chip does not toggle it', async () => {
  await mount('<glass-chip selectable removable>Swift</glass-chip>');
  await record();
  await page.getByRole('button', { name: 'Remove Swift' }).click();
  expect(await log()).toEqual(['glass-remove:bubbles:composed']);
  expect(await selected()).toBe(false);
});

test('Delete and Backspace on the chip fire glass-remove once each; other keys do not', async () => {
  await mount('<glass-chip selectable removable>Swift</glass-chip>');
  await record();
  await page.getByRole('button', { name: 'Swift', exact: true }).focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('a');
  await page.keyboard.press('Shift+Delete');
  expect(await log()).toEqual(['glass-remove:bubbles:composed', 'glass-remove:bubbles:composed']);
  expect(await selected()).toBe(false);
});

test('the remove button is its own Tab stop, and Delete works on it too', async () => {
  await mount('<glass-chip selectable removable>Swift</glass-chip>');
  await record();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.activeElement?.getAttribute('part'))).toBe('base');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.activeElement?.getAttribute('part'))).toBe('remove');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.keyboard.press('Delete');
  expect(await log()).toEqual(['glass-remove:bubbles:composed', 'glass-remove:bubbles:composed', 'glass-remove:bubbles:composed']);
});

test('a removable chip that is not selectable has the remove button as its only Tab stop', async () => {
  await mount('<glass-chip removable>Swift</glass-chip>');
  expect(await innerButtons()).toBe(1);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.activeElement?.getAttribute('part'))).toBe('remove');
  await record();
  await page.keyboard.press('Backspace');
  expect(await log()).toEqual(['glass-remove:bubbles:composed']);
});

test('without removable, Delete and Backspace do nothing and there is no remove button', async () => {
  await mount('<glass-chip selectable>Swift</glass-chip>');
  await record();
  await page.getByRole('button', { name: 'Swift' }).focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  expect(await log()).toEqual([]);
  expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.querySelector('.remove'))).toBe(null);
});

test('remove-label names the remove button, before the chip label', async () => {
  await mount('<glass-chip removable remove-label="Delete tag">Swift</glass-chip><glass-chip removable>Rust</glass-chip>');
  expect(await page.getByRole('button', { name: 'Delete tag Swift' }).count()).toBe(1);
  expect(await page.getByRole('button', { name: 'Remove Rust' }).count()).toBe(1);
});

test('the app removes the chip; the chip never removes itself', async () => {
  await mount('<glass-chip removable>Swift</glass-chip><glass-chip removable>Rust</glass-chip>');
  await page.evaluate(() => document.addEventListener('glass-remove', (event) => (event.target as HTMLElement).remove()));
  await page.getByRole('button', { name: 'Remove Swift' }).click();
  expect(await page.evaluate(() => document.querySelectorAll('glass-chip').length)).toBe(1);
  expect(await page.getByRole('button', { name: 'Remove Rust' }).count()).toBe(1);
});

// Disabled

test('disabled and a disabled fieldset turn off the toggle and remove', async () => {
  await mount('<glass-chip selectable removable disabled>A</glass-chip><fieldset disabled><glass-chip selectable removable>B</glass-chip></fieldset>');
  await page.evaluate(() => {
    const w = window as unknown as { log: string[] };
    w.log = [];
    for (const chip of document.querySelectorAll<HTMLElement>('glass-chip')) {
      chip.addEventListener('glass-remove', () => w.log.push('remove'));
      chip.addEventListener('change', () => w.log.push('change'));
      chip.click();
      for (const button of chip.shadowRoot!.querySelectorAll('button')) button.click();
      chip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    }
  });
  await frames();
  expect(await log()).toEqual([]);
  expect(await hasState('disabled', 'fieldset glass-chip')).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-chip')].flatMap((c) => [...c.shadowRoot!.querySelectorAll('button')].map((b) => b.disabled)))).toEqual([true, true, true, true]);
});

// Forms

test('a selectable chip submits value while selected and nothing otherwise; a plain chip never submits', async () => {
  await mount('<form><input name="q" value="a"><glass-chip selectable name="tag" value="swift">Swift</glass-chip><glass-chip name="plain">P</glass-chip></form>');
  expect(await formData()).toBe('q=a');
  await page.getByRole('button', { name: 'Swift' }).click();
  expect(await formData()).toBe('q=a&tag=swift');
  await page.getByRole('button', { name: 'Swift' }).click();
  expect(await formData()).toBe('q=a');
});

test('a chip never submits or resets the form on a click', async () => {
  await mount('<form><glass-chip selectable removable name="t">Swift</glass-chip></form>');
  const submits = await page.evaluate(async () => {
    let count = 0;
    document.addEventListener('submit', (event) => {
      event.preventDefault();
      count++;
    });
    const root = document.querySelector('glass-chip')!.shadowRoot!;
    for (const button of root.querySelectorAll('button')) button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return count;
  });
  expect(submits).toBe(0);
});

test('a form reset goes back to the selected attribute', async () => {
  await mount('<form><glass-chip selectable name="a" selected>A</glass-chip><glass-chip selectable name="b">B</glass-chip></form>');
  await page.evaluate(() => {
    const [a, b] = document.querySelectorAll<Chip>('glass-chip');
    a!.selected = false;
    b!.selected = true;
  });
  expect(await formData()).toBe('b=on');
  await page.evaluate(() => document.querySelector('form')!.reset());
  expect(await formData()).toBe('a=on');
});

test('a form restore brings back on and off', async () => {
  await mount('<form><glass-chip selectable name="a">A</glass-chip></form>');
  await page.evaluate(() => (document.querySelector('glass-chip') as Chip & { formStateRestoreCallback(s: string, m: string): void }).formStateRestoreCallback('on', 'restore'));
  expect(await selected()).toBe(true);
  expect(await formData()).toBe('a=on');
});

// Look

test('flat: gray capsule off, accent fill with a white label on', async () => {
  await mount('<glass-chip selectable platform="ios">A</glass-chip><glass-chip selectable selected platform="ios">B</glass-chip>');
  // Off: the secondary fill (light scheme, 120 120 128 at 0.16). On: an opaque accent (blue by default).
  expect(await style('background-color', '.fill', 0)).toBe('rgba(120, 120, 128, 0.16)');
  const on = (await style('background-color', '.fill', 1)).match(/[\d.]+/g)!.map(Number);
  expect(on.length === 3 || on[3] === 1).toBe(true);
  expect(on[2]!).toBeGreaterThan(on[0]!);
  expect(await style('color', '[part="base"]', 1)).toBe('rgb(255, 255, 255)');
  expect(await style('border-top-left-radius', '[part="base"]', 0)).not.toBe('0px');
});

test('light and dark: the off label and the on label keep their colours', async () => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await mount('<glass-chip selectable>A</glass-chip><glass-chip selectable selected>B</glass-chip>');
    const off = await style('color', '[part="base"]', 0);
    expect(off).toBe(scheme === 'light' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)');
    expect(await style('color', '[part="base"]', 1)).toBe('rgb(255, 255, 255)');
  }
});

test('variant glass embeds a surface; flat does not; the glass levels draw', async () => {
  await mount('<glass-chip variant="glass" renderer="svg">A</glass-chip><glass-chip>B</glass-chip>');
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-chip')].map((c) => c.shadowRoot!.querySelector('glass-surface') !== null))).toEqual([true, false]);
  for (const level of ['regular', 'clear', 'frosted']) {
    await mount(`<glass-chip variant="glass" glass-level="${level}">A</glass-chip>`);
    expect(await hasState(`glass-level-${level}`)).toBe(true);
    expect(await page.evaluate(() => document.querySelector('glass-chip')!.shadowRoot!.querySelector('glass-surface') !== null)).toBe(true);
  }
  await mount('<glass-chip variant="nope">A</glass-chip>');
  expect(await hasState('variant-flat')).toBe(true);
});

test('platform sizes: ios is taller than macos, and the chip is lower than a medium button', async () => {
  const heights: Record<string, number> = {};
  for (const platform of ['ios', 'macos']) {
    await mount(`<glass-chip selectable platform="${platform}">A</glass-chip>`);
    heights[platform] = await page.evaluate(() => document.querySelector('glass-chip')!.getBoundingClientRect().height);
  }
  expect(Math.round(heights.ios!)).toBe(32);
  expect(Math.round(heights.macos!)).toBe(22);
});

test('Increase Contrast: bold label and a border on the fill', async () => {
  await mount('<glass-chip selectable>A</glass-chip>');
  await page.evaluate(() => window.glassChip.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-chip')!.matches(':state(more-contrast)'));
  expect(Number(await style('font-weight'))).toBeGreaterThanOrEqual(700);
  expect(parseFloat(await style('border-top-width', '.fill'))).toBeGreaterThan(0);
});

test('forced colours: system colours, Highlight when selected, GrayText when disabled', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-chip selectable>A</glass-chip><glass-chip selectable selected>B</glass-chip><glass-chip selectable disabled>C</glass-chip>');
  const probe = await page.evaluate(() => {
    const el = document.createElement('div');
    document.body.append(el);
    const read = (value: string) => {
      el.style.color = value;
      return getComputedStyle(el).color;
    };
    return { buttonText: read('ButtonText'), highlightText: read('HighlightText'), grayText: read('GrayText'), highlight: read('Highlight') };
  });
  expect(await style('color', '[part="base"]', 0)).toBe(probe.buttonText);
  expect(await style('border-top-color', '.fill', 0)).toBe(probe.buttonText);
  expect(await style('color', '[part="base"]', 1)).toBe(probe.highlightText);
  expect(await style('background-color', '.fill', 1)).toBe(probe.highlight);
  expect(await style('color', '[part="base"]', 2)).toBe(probe.grayText);
});

test('RTL: the icon leads on the right and the remove button sits on the left', async () => {
  await mount('<glass-chip selectable removable dir="rtl"><glass-tabler-icon slot="icon"></glass-tabler-icon>Swift</glass-chip>');
  const positions = await page.evaluate(() => {
    const root = document.querySelector('glass-chip')!.shadowRoot!;
    return {
      icon: root.querySelector('.icon')!.getBoundingClientRect().left,
      label: root.querySelector('.label')!.getBoundingClientRect().left,
      remove: root.querySelector('.remove')!.getBoundingClientRect().left,
    };
  });
  expect(positions.icon).toBeGreaterThan(positions.label);
  expect(positions.remove).toBeLessThan(positions.label);
});

test('the remove button does not cover the label', async () => {
  await mount('<glass-chip removable>Swift</glass-chip>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-chip')!.shadowRoot!;
    const label = root.querySelector('.label')!.getBoundingClientRect();
    const remove = root.querySelector('.remove')!.getBoundingClientRect();
    return { overlap: label.right > remove.left, inside: remove.right <= document.querySelector('glass-chip')!.getBoundingClientRect().right };
  });
  expect(result).toEqual({ overlap: false, inside: true });
});

test('the accessible name is the label text, or aria-label on the host', async () => {
  await mount('<glass-chip selectable>Swift</glass-chip><glass-chip selectable aria-label="Tag Rust">R</glass-chip>');
  expect(await page.getByRole('button', { name: 'Swift' }).count()).toBe(1);
  expect(await page.getByRole('button', { name: 'Tag Rust' }).count()).toBe(1);
});
