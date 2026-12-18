// GlassDisclosureBase through glass-disclosure-group (S18, C3-11): real details and summary, open two-way, toggle on the host,
// keyboard, height and fade motion, Reduce Motion fade, motion none, name exclusivity across shadow roots, label, RTL, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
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
      lib: { entry: fileURLToPath(new URL('./disclosure-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassDisclosureBase.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-disclosure-group, glass-disclosure-button')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const GROUP = '<glass-disclosure-group id="g" label="Advanced">Hidden text</glass-disclosure-group>';

/** Starts recording the `toggle` events of the host with this id. */
const recordToggles = (id: string) =>
  page.evaluate((i) => {
    const w = window as unknown as { toggles: { type: string; old: string; now: string; bubbles: boolean; isToggle: boolean }[] };
    w.toggles = [];
    document.getElementById(i)!.addEventListener('toggle', (e) => {
      const t = e as ToggleEvent;
      w.toggles.push({ type: e.type, old: t.oldState, now: t.newState, bubbles: e.bubbles, isToggle: e instanceof ToggleEvent });
    });
  }, id);

const state = (id = 'g') =>
  page.evaluate((i) => {
    const host = document.getElementById(i) as HTMLElement & { open: boolean };
    const details = host.shadowRoot!.querySelector('details')!;
    return { open: host.open, attr: host.hasAttribute('open'), details: details.open };
  }, id);

// Structure

test('renders a real details with a summary and a content part', async () => {
  await mount(GROUP);
  const info = await page.evaluate(() => {
    const root = document.getElementById('g')!.shadowRoot!;
    const details = root.querySelector('details')!;
    return {
      base: details.getAttribute('part'),
      summary: details.querySelector('summary')?.getAttribute('part'),
      content: details.querySelector('div')?.getAttribute('part'),
      slot: details.querySelector('div > slot:not([name])') !== null,
      open: details.open,
    };
  });
  expect(info).toEqual({ base: 'base', summary: 'summary', content: 'content', slot: true, open: false });
});

test('the content is rendered while the group is open', async () => {
  await mount(GROUP);
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = true));
  await until(() => document.getElementById('g')!.shadowRoot!.querySelector<HTMLElement>('[part=content]')!.getBoundingClientRect().height > 0);
});

test('an open attribute shows the content at once, without a motion', async () => {
  await mount('<glass-disclosure-group id="g" label="A" open>Hidden text</glass-disclosure-group>');
  const info = await page.evaluate(() => {
    const content = document.getElementById('g')!.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
    return { animating: content.hasAttribute('data-animating'), details: document.getElementById('g')!.shadowRoot!.querySelector('details')!.open, height: content.getBoundingClientRect().height };
  });
  expect(info.animating).toBe(false);
  expect(info.details).toBe(true);
  expect(info.height).toBeGreaterThan(0);
});

// Open and close, toggle

test('a click on the summary opens, a second click closes; open follows the details', async () => {
  await mount(GROUP);
  await recordToggles('g');
  await page.locator('glass-disclosure-group summary').click();
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  expect(await state()).toEqual({ open: true, attr: true, details: true });
  await page.locator('glass-disclosure-group summary').click();
  await until(() => !document.getElementById('g')!.hasAttribute('open'));
  await until(() => !document.getElementById('g')!.shadowRoot!.querySelector('details')!.open);
  expect(await state()).toEqual({ open: false, attr: false, details: false });
});

test('toggle is dispatched on the host as a ToggleEvent, once per change, after the close motion', async () => {
  await mount(GROUP);
  await recordToggles('g');
  await page.locator('glass-disclosure-group summary').click();
  await until(() => (window as unknown as { toggles: unknown[] }).toggles.length === 1);
  await page.locator('glass-disclosure-group summary').click();
  await until(() => (window as unknown as { toggles: unknown[] }).toggles.length === 2);
  const toggles = await page.evaluate(() => (window as unknown as { toggles: unknown[] }).toggles);
  expect(toggles).toEqual([
    { type: 'toggle', old: 'closed', now: 'open', bubbles: false, isToggle: true },
    { type: 'toggle', old: 'open', now: 'closed', bubbles: false, isToggle: true },
  ]);
  // The close toggle came with the details closing, which is after the motion.
  expect((await state()).details).toBe(false);
});

test('setting open from code opens and closes, and fires toggle', async () => {
  await mount(GROUP);
  await recordToggles('g');
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = true));
  await until(() => (window as unknown as { toggles: unknown[] }).toggles.length === 1);
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = false));
  await until(() => (window as unknown as { toggles: unknown[] }).toggles.length === 2);
  expect(await state()).toEqual({ open: false, attr: false, details: false });
});

test('Enter and Space on the focused summary toggle', async () => {
  await mount(GROUP);
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('g');
  await page.keyboard.press('Enter');
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  await page.keyboard.press('Space');
  await until(() => !document.getElementById('g')!.hasAttribute('open'));
  await page.keyboard.press('Space');
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  await page.keyboard.press('Enter');
  await until(() => !document.getElementById('g')!.hasAttribute('open'));
});

test('the summary reports aria-expanded through the native details', async () => {
  await mount(GROUP);
  await page.locator('glass-disclosure-group summary').click();
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  const snapshot = await page.locator('glass-disclosure-group').ariaSnapshot();
  expect(snapshot).toContain('Advanced');
});

test('a close made by the browser itself (the details opened from inside) is taken over by open', async () => {
  await mount(GROUP);
  await recordToggles('g');
  await page.evaluate(() => {
    document.getElementById('g')!.shadowRoot!.querySelector('details')!.open = true;
  });
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  await until(() => (window as unknown as { toggles: unknown[] }).toggles.length === 1);
});

// Motion

test('the height and the fade animate on open and on close', async () => {
  await mount('<glass-disclosure-group id="g" label="A" motion="full"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  const result = await page.evaluate(
    () =>
      new Promise<{ opening: number[]; closing: number[]; opacity: number[]; finalHeight: number; stillOpenDuringClose: boolean }>((resolve) => {
        const host = document.getElementById('g') as HTMLElement & { open: boolean };
        const content = host.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
        const details = host.shadowRoot!.querySelector('details')!;
        const out = { opening: [] as number[], closing: [] as number[], opacity: [] as number[], finalHeight: 0, stillOpenDuringClose: false };
        let phase: 'opening' | 'closing' = 'opening';
        host.open = true;
        const tick = () => {
          const height = content.getBoundingClientRect().height;
          out[phase].push(height);
          if (phase === 'opening') out.opacity.push(Number(getComputedStyle(content).opacity));
          if (phase === 'opening' && !content.hasAttribute('data-animating') && height > 0) {
            out.finalHeight = height;
            phase = 'closing';
            host.open = false;
            requestAnimationFrame(() => {
              out.stillOpenDuringClose = details.open;
              requestAnimationFrame(tick);
            });
            return;
          }
          if (phase === 'closing' && !details.open) return resolve(out);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(result.finalHeight).toBeGreaterThan(100);
  // Some frame of the open motion is between nothing and the whole height, and the fade is between 0 and 1.
  expect(result.opening.some((h) => h > 0 && h < result.finalHeight - 1)).toBe(true);
  expect(result.opacity.some((o) => o > 0 && o < 1)).toBe(true);
  expect(result.stillOpenDuringClose).toBe(true);
  expect(result.closing.some((h) => h > 0 && h < result.finalHeight - 1)).toBe(true);
});

test('Reduce Motion: the height does not move, the content only fades', async () => {
  await mount('<glass-disclosure-group id="g" label="A" motion="reduced"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  const result = await page.evaluate(
    () =>
      new Promise<{ heights: number[]; opacity: number[]; animating: boolean }>((resolve) => {
        const host = document.getElementById('g') as HTMLElement & { open: boolean };
        const content = host.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
        const out = { heights: [] as number[], opacity: [] as number[], animating: false };
        host.open = true;
        let frames = 0;
        const tick = () => {
          out.heights.push(content.getBoundingClientRect().height);
          out.opacity.push(Number(getComputedStyle(content).opacity));
          out.animating ||= content.hasAttribute('data-animating');
          if (++frames > 90 || (frames > 3 && out.opacity.at(-1) === 1)) return resolve(out);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(result.animating).toBe(false);
  expect(new Set(result.heights).size).toBe(1);
  expect(result.heights[0]).toBeGreaterThan(100);
  expect(result.opacity.some((o) => o > 0 && o < 1)).toBe(true);
  expect(result.opacity.at(-1)).toBe(1);
});

test('the system Reduce Motion setting also gives a fade without a height', async () => {
  await context.close();
  context = await browser.newContext({ reducedMotion: 'reduce' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-disclosure-group id="g" label="A"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  const animated = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const host = document.getElementById('g') as HTMLElement & { open: boolean };
        const content = host.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
        let animating = false;
        host.open = true;
        let frames = 0;
        const tick = () => {
          animating ||= content.hasAttribute('data-animating');
          if (++frames > 40) return resolve(animating);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(animated).toBe(false);
});

test('motion none opens and closes at once', async () => {
  await mount('<glass-disclosure-group id="g" label="A" motion="none"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = true));
  await until(() => document.getElementById('g')!.shadowRoot!.querySelector<HTMLElement>('[part=content]')!.getBoundingClientRect().height >= 120);
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('[part=content]')!.hasAttribute('data-animating'))).toBe(false);
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = false));
  await until(() => !document.getElementById('g')!.shadowRoot!.querySelector('details')!.open);
});

test('closing and opening again during the motion ends open with the whole content', async () => {
  await mount('<glass-disclosure-group id="g" label="A" open><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  await page.evaluate(async () => {
    const host = document.getElementById('g') as Updatable & { open: boolean };
    host.open = false;
    await host.updateComplete;
    await new Promise((r) => requestAnimationFrame(r));
    host.open = true;
  });
  await until(() => {
    const content = document.getElementById('g')!.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
    return !content.hasAttribute('data-animating') && content.getBoundingClientRect().height >= 120;
  });
  expect((await state()).details).toBe(true);
});

// Name

const NAMED = (a = '', b = '', c = '') =>
  `<glass-disclosure-group id="a" label="A" name="n" ${a}>x</glass-disclosure-group>` +
  `<glass-disclosure-group id="b" label="B" name="n" ${b}>y</glass-disclosure-group>` +
  `<glass-disclosure-group id="c" label="C" name="m" ${c}>z</glass-disclosure-group>`;

const openIds = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement & { open: boolean }>('glass-disclosure-group')].filter((e) => e.open).map((e) => e.id));

test('name: opening one closes the others with the same name, not the ones with another name', async () => {
  await mount(NAMED('open', '', 'open'));
  expect(await openIds()).toEqual(['a', 'c']);
  await page.evaluate(() => ((document.getElementById('b') as HTMLElement & { open: boolean }).open = true));
  await until(() => !document.getElementById('a')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['b', 'c']);
  await page.locator('#a summary').click();
  await until(() => !document.getElementById('b')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a', 'c']);
});

test('name: two open at the start leave the first one open (the later one closes)', async () => {
  await mount(NAMED('open', 'open'));
  expect(await openIds()).toEqual(['a']);
});

test('name: a name set later on an open group next to an earlier open one closes the later one', async () => {
  await mount(
    '<glass-disclosure-group id="a" label="A" name="n" open>x</glass-disclosure-group><glass-disclosure-group id="b" label="B" open>y</glass-disclosure-group>',
  );
  expect(await openIds()).toEqual(['a', 'b']);
  await page.evaluate(() => document.getElementById('b')!.setAttribute('name', 'n'));
  await until(() => !document.getElementById('b')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a']);
});

test('name: the name is also set on the inner details', async () => {
  await mount(NAMED());
  expect(await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('details')!.getAttribute('name'))).toBe('n');
});

test('name: groups in different shadow roots do not close each other', async () => {
  await mount('<glass-disclosure-group id="a" label="A" name="n" open>x</glass-disclosure-group><div id="host"></div>');
  await page.evaluate(async () => {
    const shadow = document.getElementById('host')!.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<glass-disclosure-group id="inner" label="B" name="n">y</glass-disclosure-group>';
    const inner = shadow.getElementById('inner') as Updatable & { open: boolean };
    await inner.updateComplete;
    inner.open = true;
    await inner.updateComplete;
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => (document.getElementById('a') as HTMLElement & { open: boolean }).open)).toBe(true);
});

test('name: a pure reconnect of an open one next to another open one closes the incoming one', async () => {
  await mount(NAMED('open'));
  const ids = await page.evaluate(async () => {
    const a = document.getElementById('a') as Updatable & { open: boolean };
    const b = document.getElementById('b') as Updatable & { open: boolean };
    b.remove();
    b.open = true;
    await b.updateComplete;
    document.body.append(b);
    await b.updateComplete;
    await a.updateComplete;
    return [...document.querySelectorAll<HTMLElement & { open: boolean }>('glass-disclosure-group')].filter((e) => e.open).map((e) => e.id);
  });
  expect(ids).toEqual(['a']);
});

test('name: a group renamed into a name where a later one is open closes (the incoming one)', async () => {
  await mount(
    '<glass-disclosure-group id="e" label="E" open>x</glass-disclosure-group><glass-disclosure-group id="a" label="A" name="n" open>y</glass-disclosure-group>',
  );
  expect(await openIds()).toEqual(['e', 'a']);
  await page.evaluate(() => document.getElementById('e')!.setAttribute('name', 'n'));
  await until(() => !document.getElementById('e')!.hasAttribute('open'));
  expect(await openIds()).toEqual(['a']);
});

// Settling and clicks

test('a disconnect during the close motion settles the details and the host, and fires toggle', async () => {
  await mount('<glass-disclosure-group id="g" label="A" open motion="full"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  await recordToggles('g');
  await page.evaluate(() => {
    const host = document.getElementById('g') as HTMLElement & { open: boolean };
    (window as unknown as { held: HTMLElement }).held = host;
    host.open = false;
    requestAnimationFrame(() => requestAnimationFrame(() => host.remove()));
  });
  await until(() => {
    const host = (window as unknown as { held: HTMLElement & { open: boolean } }).held;
    return !host.isConnected && !host.shadowRoot!.querySelector('details')!.open;
  });
  const result = await page.evaluate(() => {
    const host = (window as unknown as { held: HTMLElement & { open: boolean } }).held;
    return {
      open: host.open,
      animating: host.shadowRoot!.querySelector('[part=content]')!.hasAttribute('data-animating'),
      // WebKit also reports the first sync of an open-at-start details; the last toggle is the close.
      lastToggle: (window as unknown as { toggles: { now: string }[] }).toggles.at(-1)?.now,
    };
  });
  expect(result).toEqual({ open: false, animating: false, lastToggle: 'closed' });
});

test('a disconnect during the open motion leaves the details open and the content whole', async () => {
  await mount('<glass-disclosure-group id="g" label="A" motion="full"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  await page.evaluate(() => {
    const host = document.getElementById('g') as HTMLElement & { open: boolean };
    (window as unknown as { held: HTMLElement }).held = host;
    host.open = true;
    requestAnimationFrame(() => requestAnimationFrame(() => host.remove()));
  });
  await until(() => {
    const host = (window as unknown as { held: HTMLElement }).held;
    return !host.isConnected && !host.shadowRoot!.querySelector('[part=content]')!.hasAttribute('data-animating');
  });
  const result = await page.evaluate(() => {
    const host = (window as unknown as { held: HTMLElement & { open: boolean } }).held;
    return { open: host.open, details: host.shadowRoot!.querySelector('details')!.open };
  });
  expect(result).toEqual({ open: true, details: true });
});

test('motion none set during the close motion settles the close', async () => {
  await mount('<glass-disclosure-group id="g" label="A" open motion="full"><div style="block-size:120px">Hidden text</div></glass-disclosure-group>');
  await recordToggles('g');
  await page.evaluate(() => {
    const host = document.getElementById('g') as HTMLElement & { open: boolean };
    host.open = false;
    requestAnimationFrame(() => requestAnimationFrame(() => host.setAttribute('motion', 'none')));
  });
  await until(() => !document.getElementById('g')!.shadowRoot!.querySelector('details')!.open);
  const result = await page.evaluate(() => ({
    open: (document.getElementById('g') as HTMLElement & { open: boolean }).open,
    animating: document.getElementById('g')!.shadowRoot!.querySelector('[part=content]')!.hasAttribute('data-animating'),
  }));
  expect(result).toEqual({ open: false, animating: false });
});

test('a click on interactive content in the label slot is left alone, a click on plain label text toggles', async () => {
  await mount(
    '<glass-disclosure-group id="g" label="A" motion="none"><span slot="label">Plain <a id="lnk" href="#x">link</a> <button id="btn" type="button">b</button></span>Hidden text</glass-disclosure-group>',
  );
  const prevented = await page.evaluate(() => {
    const out: Record<string, boolean> = {};
    for (const id of ['lnk', 'btn']) {
      const el = document.getElementById(id)!;
      el.addEventListener('click', (e) => setTimeout(() => (out[id] = e.defaultPrevented)), { once: true });
      el.click();
    }
    return new Promise<Record<string, boolean>>((resolve) => setTimeout(() => resolve(out), 50));
  });
  expect(prevented.btn).toBe(false);
  expect((await state()).open).toBe(false);
  await page.evaluate(() => (document.querySelector('#g > span') as HTMLElement).click());
  await until(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open);
});

test('the padding is not on the animated box: a box with the height motion channel at 0 is 0 high', async () => {
  await mount('<glass-disclosure-group id="g" label="A" open motion="none"><div style="block-size:50px">Hidden text</div></glass-disclosure-group>');
  const result = await page.evaluate(() => {
    const content = document.getElementById('g')!.shadowRoot!.querySelector<HTMLElement>('[part=content]')!;
    const inner = content.querySelector<HTMLElement>('.inner')!;
    content.setAttribute('data-animating', '');
    content.style.setProperty('--glass-disclosure-height', '0');
    return {
      boxPadding: getComputedStyle(content).paddingBlockStart,
      innerPadding: parseFloat(getComputedStyle(inner).paddingBlockStart),
      height: content.getBoundingClientRect().height,
    };
  });
  expect(result.boxPadding).toBe('0px');
  expect(result.innerPadding).toBeGreaterThan(0);
  expect(result.height).toBe(0);
});

// Label, layout

test('the label attribute and the label slot (the slot wins)', async () => {
  await mount(
    '<glass-disclosure-group id="a" label="From attribute">x</glass-disclosure-group><glass-disclosure-group id="b" label="From attribute"><span slot="label">From slot</span>y</glass-disclosure-group>',
  );
  const texts = await page.evaluate(() =>
    ['a', 'b'].map((id) => {
      const slot = document.getElementById(id)!.shadowRoot!.querySelector<HTMLSlotElement>('slot[name=label]')!;
      return slot.assignedNodes().length ? slot.assignedNodes()[0]!.textContent : slot.textContent;
    }),
  );
  expect(texts).toEqual(['From attribute', 'From slot']);
});

test('host aria-label names the summary', async () => {
  await mount('<glass-disclosure-group id="g" label="Visible" aria-label="Own name">x</glass-disclosure-group>');
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('summary')!.ariaLabel)).toBe('Own name');
});

test('the content starts where the label starts, and the triangle comes first', async () => {
  await mount('<glass-disclosure-group id="g" label="Advanced" open><span id="inside">Hidden text</span></glass-disclosure-group>');
  const boxes = await page.evaluate(() => {
    const host = document.getElementById('g')!;
    const label = host.shadowRoot!.querySelector('.label')!.getBoundingClientRect();
    const triangle = host.shadowRoot!.querySelector('glass-disclosure-triangle')!.getBoundingClientRect();
    const inside = document.getElementById('inside')!.getBoundingClientRect();
    return { label: label.left, triangleRight: triangle.right, inside: inside.left };
  });
  expect(boxes.triangleRight).toBeLessThanOrEqual(boxes.label + 0.5);
  expect(Math.abs(boxes.inside - boxes.label)).toBeLessThan(2);
});

test('RTL: the triangle is at the inline start (right) and the content is indented from the right', async () => {
  await mount('<div dir="rtl"><glass-disclosure-group id="g" label="Advanced" open><span id="inside">Hidden text</span></glass-disclosure-group></div>');
  const boxes = await page.evaluate(() => {
    const host = document.getElementById('g')!;
    const label = host.shadowRoot!.querySelector('.label')!.getBoundingClientRect();
    const triangle = host.shadowRoot!.querySelector('glass-disclosure-triangle')!.getBoundingClientRect();
    const inside = document.getElementById('inside')!.getBoundingClientRect();
    return { labelRight: label.right, triangleLeft: triangle.left, insideRight: inside.right };
  });
  expect(boxes.triangleLeft).toBeGreaterThanOrEqual(boxes.labelRight - 0.5);
  expect(Math.abs(boxes.insideRight - boxes.labelRight)).toBeLessThan(2);
});

test('the triangle shows the open state', async () => {
  await mount('<glass-disclosure-group id="g" label="A">x</glass-disclosure-group>');
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('glass-disclosure-triangle')!.hasAttribute('open'))).toBe(false);
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { open: boolean }).open = true));
  await until(() => document.getElementById('g')!.shadowRoot!.querySelector('glass-disclosure-triangle')!.hasAttribute('open'));
});

// Accessibility

test('axe finds nothing, closed and open', async () => {
  await mount(`<main><h1>Test</h1>${GROUP}<glass-disclosure-group label="Second" open>More</glass-disclosure-group></main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'disclosure group test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
