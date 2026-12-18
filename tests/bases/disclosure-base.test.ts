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

test('a real click on the summary flips the native details closed, open, closed (its expanded state); Chromium also reads the accessibility tree', async () => {
  await mount(GROUP);
  const expanded = () => page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('summary')!.matches('details[open] > summary'));
  expect(await expanded()).toBe(false);
  expect(await page.locator('glass-disclosure-group').ariaSnapshot()).toContain('Advanced');
  // The browser's accessibility tree carries the expanded state of the summary (Chromium only; the others have the native check).
  const axExpanded = async (): Promise<boolean | undefined> => {
    if (engineName !== 'chromium') return undefined;
    const client = await context.newCDPSession(page);
    const { nodes } = (await client.send('Accessibility.getFullAXTree')) as {
      nodes: { name?: { value?: string }; properties?: { name: string; value: { value: unknown } }[] }[];
    };
    await client.detach();
    const node = nodes.find((n) => n.name?.value === 'Advanced' && n.properties?.some((p) => p.name === 'expanded'));
    return node?.properties?.find((p) => p.name === 'expanded')?.value.value as boolean | undefined;
  };
  if (engineName === 'chromium') expect(await axExpanded()).toBe(false);
  await page.locator('glass-disclosure-group summary').click();
  await until(() => document.getElementById('g')!.hasAttribute('open'));
  expect(await expanded()).toBe(true);
  if (engineName === 'chromium') expect(await axExpanded()).toBe(true);
  await page.locator('glass-disclosure-group summary').click();
  await until(() => !document.getElementById('g')!.shadowRoot!.querySelector('details')!.open);
  expect(await expanded()).toBe(false);
  if (engineName === 'chromium') expect(await axExpanded()).toBe(false);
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

test('links and buttons in the accessory slot sit outside the summary, work on their own and never toggle; plain label text toggles', async () => {
  await mount(
    '<main><h1>Test</h1><glass-disclosure-group id="g" label="Plain label" motion="none"><a slot="accessory" id="lnk" href="#x">Edit</a><button slot="accessory" id="btn" type="button">Add</button>Hidden text</glass-disclosure-group></main>',
  );
  // The width of the accessory reaches the summary's end padding after the next resize observation.
  await until(() => parseFloat(getComputedStyle(document.getElementById('g')!.shadowRoot!.querySelector('summary')!).paddingInlineEnd) > 0);
  const result = await page.evaluate(() => {
    const host = document.getElementById('g')!;
    const summary = host.shadowRoot!.querySelector('summary')!;
    const slot = host.shadowRoot!.querySelector<HTMLSlotElement>('slot[name=accessory]')!;
    const prevented: Record<string, boolean> = {};
    for (const id of ['lnk', 'btn']) {
      const el = document.getElementById(id)!;
      el.addEventListener('click', (e) => (prevented[id] = e.defaultPrevented), { once: true });
      el.click();
    }
    const row = summary.getBoundingClientRect();
    const acc = slot.getBoundingClientRect();
    return {
      outside: !summary.contains(slot) && slot.assignedElements().length === 2,
      prevented,
      // The accessory is at the trailing edge (right in LTR) and the label does not run under it.
      trailing: acc.right <= row.right + 1 && acc.left > row.left,
      padded: parseFloat(getComputedStyle(summary).paddingInlineEnd) >= acc.width - 1,
    };
  });
  expect(result.outside).toBe(true);
  expect(result.prevented).toEqual({ lnk: false, btn: false });
  expect(result.trailing).toBe(true);
  expect(result.padded).toBe(true);
  expect((await state()).open).toBe(false);
  await page.locator('#btn').click();
  expect((await state()).open).toBe(false);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'accessory test';
  });
  const closed = await new AxeBuilder({ page }).analyze();
  expect(closed.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  await page.locator('glass-disclosure-group summary').click();
  await until(() => (document.getElementById('g') as HTMLElement & { open: boolean }).open);
  const open = await new AxeBuilder({ page }).analyze();
  expect(open.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('RTL: the accessory sits at the left (trailing) edge', async () => {
  await mount('<div dir="rtl"><glass-disclosure-group id="g" label="A"><button slot="accessory" type="button">Add</button>x</glass-disclosure-group></div>');
  const result = await page.evaluate(() => {
    const host = document.getElementById('g')!;
    const row = host.shadowRoot!.querySelector('summary')!.getBoundingClientRect();
    const acc = host.shadowRoot!.querySelector('slot[name=accessory]')!.getBoundingClientRect();
    return { atLeft: acc.left <= row.left + 1, right: acc.right < row.right };
  });
  expect(result).toEqual({ atLeft: true, right: true });
});

test('an interactive element in the label slot logs one development warning', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
  await mount('<glass-disclosure-group id="g" label="A"><span slot="label">See <a href="#x">link</a></span>x</glass-disclosure-group>');
  await until(() => document.getElementById('g')!.shadowRoot!.querySelector<HTMLSlotElement>('slot[name=label]')!.assignedElements().length === 1);
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(warnings.filter((text) => text.includes('"accessory" slot')).length).toBe(1);
  warnings.length = 0;
  await mount('<glass-disclosure-group id="g" label="A"><span slot="label">Plain <b>text</b></span>x</glass-disclosure-group>');
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(warnings.filter((text) => text.includes('"accessory" slot'))).toEqual([]);
});

test('a library-style control (shadow root with delegatesFocus, no tabindex) in the label slot also logs the warning, also nested', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
  await page.evaluate(() => {
    customElements.define(
      'x-control',
      class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<button type="button">x</button>';
        }
      },
    );
  });
  await mount(
    '<glass-disclosure-group id="a" label="A"><x-control slot="label"></x-control>x</glass-disclosure-group>' +
      '<glass-disclosure-group id="b" label="B"><span slot="label">See <x-control></x-control></span>y</glass-disclosure-group>',
  );
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(warnings.filter((text) => text.includes('"accessory" slot')).length).toBe(2);
  expect(warnings.length).toBe(2);
});

test('Tab order in an open group: accessory, summary, then the content controls', async () => {
  await mount(
    '<button id="before" type="button">before</button><glass-disclosure-group id="g" label="A" open motion="none"><button slot="accessory" id="acc" type="button">Add</button><button id="inner" type="button">Inside</button></glass-disclosure-group>',
  );
  await page.locator('#before').focus();
  const order: (string | undefined)[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    order.push(
      await page.evaluate(() => {
        const host = document.getElementById('g')!;
        const active = document.activeElement;
        if (active === host) return host.shadowRoot!.activeElement?.localName;
        return active?.id;
      }),
    );
  }
  expect(order).toEqual(['acc', 'summary', 'inner']);
});

test('a removed label or name attribute (null) does not throw', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount('<glass-disclosure-group id="g" label="A" name="n">x</glass-disclosure-group>');
  await page.evaluate(async () => {
    const host = document.getElementById('g') as HTMLElement & { updateComplete: Promise<unknown>; label: string | null; name: string | null; open: boolean };
    host.removeAttribute('label');
    host.removeAttribute('name');
    await host.updateComplete;
    host.name = null;
    host.label = null;
    host.open = true;
    await host.updateComplete;
  });
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('.label')!.textContent!.trim())).toBe('');
});

test('with a mouse the group row keeps the macOS size (under 44)', async () => {
  await mount('<glass-disclosure-group id="g" label="A">x</glass-disclosure-group>');
  expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
  const fine = await page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelector('summary')!.getBoundingClientRect().height);
  expect(fine).toBeLessThan(44);
});

test('on touch the group row is at least 44 high', async () => {
  const touch = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox', viewport: { width: 400, height: 400 } });
  const touchPage = await touch.newPage();
  await touchPage.goto('about:blank');
  await touchPage.addScriptTag({ content: code });
  const result = await touchPage.evaluate(async () => {
    window.glassDisclosureBase.defineAll();
    document.body.innerHTML = '<glass-disclosure-group id="g" label="A">x</glass-disclosure-group>';
    const host = document.getElementById('g') as HTMLElement & { updateComplete: Promise<unknown> };
    await host.updateComplete;
    return { coarse: matchMedia('(pointer: coarse)').matches, height: host.shadowRoot!.querySelector('summary')!.getBoundingClientRect().height };
  });
  await touch.close();
  if (!result.coarse) return console.warn(`${engineName}: no coarse pointer, skipped`);
  expect(result.height).toBeGreaterThanOrEqual(44);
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
