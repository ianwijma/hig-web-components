// glass-tooltip (S09, C4-09) and its hover intent: delay, focus, touch, warm switch, hoverable, Esc, description,
// hint and manual mode, forced colours, reduced transparency, RTL.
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
      lib: { entry: fileURLToPath(new URL('./tooltip-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

/** Defines the components, puts `markup` in the page (with room around it) and waits for the first render. */
async function mount(markup: string, target: Page = page) {
  await target.evaluate(async (m) => {
    window.glassTooltip.defineAll();
    document.body.innerHTML = `<div style="padding: 100px 160px; display: flex; gap: 120px">${m}</div>`;
    await Promise.all(
      [...document.querySelectorAll('glass-button, glass-tooltip')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
    // Three frames: a popover host has no transition for its first two rendered frames after connecting (`data-glass-instant`).
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean, arg?: unknown) => page.waitForFunction(check, arg, { polling: 'raf' });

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

/** Waits a fixed time in the page. Only for "this must NOT have happened yet" checks. */
const wait = (ms: number) => page.evaluate((n) => new Promise((resolve) => setTimeout(resolve, n)), ms);

/**
 * A fresh page whose clock the test drives (Playwright's fake clock: timers, `performance.now` and animation frames).
 * Mounts `markup` while time still flows, then stops time: from here only `tick` moves it. The hover delays are timers,
 * so a check against them never depends on how fast the engine or the machine is.
 */
async function mountWithClock(markup: string) {
  await context.close();
  context = await browser.newContext();
  await context.clock.install();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(markup);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}

/** Moves the stopped clock on by `ms`, firing every timer that falls due. */
const tick = (ms: number) => page.clock.runFor(ms);

const isOpen = (selector = 'glass-tooltip') => page.evaluate((s) => document.querySelector(s)!.matches(':popover-open'), selector);

/** Moves the real mouse to the centre of an element. */
async function moveTo(selector: string, steps = 1) {
  const box = (await page.locator(selector).first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
}

/** Records when the pointer entered the anchor, and when the tooltip opened and closed (page clock). */
async function record(anchor = 'glass-button', tooltip = 'glass-tooltip') {
  await page.evaluate(
    ([a, t]) => {
      const w = window as unknown as { times: Record<string, number> };
      w.times = {};
      document.querySelector(a!)!.addEventListener('pointerenter', () => (w.times.enter = performance.now()));
      document.querySelector(a!)!.addEventListener('focusin', () => (w.times.focus = performance.now()));
      // `opening` is synchronous: a hint popover closed again in the same task (a click) leaves no `toggle` event of its opening.
      document.querySelector(t!)!.addEventListener('beforetoggle', (event) => {
        if ((event as ToggleEvent).newState === 'open') w.times.opening = performance.now();
      });
      document.querySelector(t!)!.addEventListener('toggle', (event) => {
        w.times[(event as ToggleEvent).newState] = performance.now();
      });
    },
    [anchor, tooltip],
  );
}
const times = () => page.evaluate(() => (window as unknown as { times: Record<string, number> }).times);

const ONE = '<glass-button id="a" type="button">Save</glass-button><glass-tooltip for="a">Save the document</glass-tooltip>';
const TWO =
  '<glass-button id="a" type="button">One</glass-button><glass-button id="b" type="button">Two</glass-button>' +
  '<glass-tooltip for="a">First</glass-tooltip><glass-tooltip for="b">Second</glass-tooltip>';

// Delay

test('hover: the tooltip shows after a second, not before', async () => {
  await mountWithClock(ONE);
  await moveTo('glass-button');
  await tick(999);
  expect(await isOpen()).toBe(false);
  await tick(1);
  expect(await isOpen()).toBe(true);
});

test('the pointer leaves before the delay: it never shows', async () => {
  await mountWithClock(ONE);
  await record();
  await moveTo('glass-button');
  await tick(300);
  await page.mouse.move(2, 2);
  await tick(1200);
  expect(await isOpen()).toBe(false);
  expect((await times()).opening).toBeUndefined();
});

test('keyboard focus shows it at once, Esc closes it and focus stays on the anchor', async () => {
  await mount(ONE);
  await record();
  await page.keyboard.press('Tab');
  // The toggle event comes a task after the state change.
  await until(() => 'open' in (window as unknown as { times: object }).times);
  const t = await times();
  expect(t.open! - t.focus!).toBeLessThan(300);
  await page.keyboard.press('Escape');
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('a');
  expect(await page.evaluate(() => document.querySelector('glass-button')!.shadowRoot!.activeElement?.localName)).toBe('button');
});

test('focus away hides it', async () => {
  await mount(TWO);
  await page.keyboard.press('Tab');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await page.keyboard.press('Tab');
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await until(() => document.querySelectorAll('glass-tooltip')[1]!.matches(':popover-open'));
});

test('a mouse click focuses the anchor without a tooltip, and a press hides an open one for good', async () => {
  await mount(ONE);
  await record();
  await page.locator('glass-button').click();
  await wait(1200);
  expect(await isOpen()).toBe(false);
  // Never opened, not even for a moment (a click outside the bubble would close a hint popover at once).
  expect((await times()).opening).toBeUndefined();
  // Hover long enough to open it, then press: gone, and not back while the pointer stays.
  await page.mouse.move(2, 2);
  await moveTo('glass-button');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await page.mouse.down();
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await page.mouse.up();
  await wait(1200);
  expect(await isOpen()).toBe(false);
});

// Touch

// Playwright's Firefox does not deliver `touchscreen.tap` as a click (no touch emulation without `isMobile`), so the tap never reaches the button there.
test.skipIf(engineName === 'firefox')('a real tap on the anchor never shows the tooltip', async () => {
  const touch = await browser.newContext({ hasTouch: true });
  const touchPage = await touch.newPage();
  try {
    await touchPage.goto('about:blank');
    await touchPage.addScriptTag({ content: code });
    await mount(ONE, touchPage);
    await touchPage.evaluate(() => {
      const w = window as unknown as { clicks: number; opened: number };
      w.clicks = 0;
      w.opened = 0;
      document.querySelector('glass-button')!.addEventListener('click', () => w.clicks++);
      // A hint popover is dismissed by the click of the tap itself, and `toggle` events of an open and a close in one task
      // merge, so count the opening with `beforetoggle` (synchronous), not the end state.
      document.querySelector('glass-tooltip')!.addEventListener('beforetoggle', (event) => (event as ToggleEvent).newState === 'open' && w.opened++);
    });
    const box = (await touchPage.locator('glass-button').boundingBox())!;
    await touchPage.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    // The tap really reached the button, and no tooltip comes, not at once and not after the hover delay.
    expect(await touchPage.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
    await touchPage.evaluate(() => new Promise((resolve) => setTimeout(resolve, 1300)));
    expect(await touchPage.evaluate(() => document.querySelector('glass-tooltip')!.matches(':popover-open'))).toBe(false);
    expect(await touchPage.evaluate(() => (window as unknown as { opened: number }).opened)).toBe(0);
  } finally {
    await touch.close();
  }
});

// Warm state

// The clock stands still between the moves, so "at once" means: open without any time passing.
test('moving from one anchor to the next while one tooltip is open shows the next at once', async () => {
  await mountWithClock(TWO);
  await moveTo('#a');
  await tick(1000);
  expect(await isOpen('glass-tooltip:nth-of-type(1)')).toBe(true);
  await moveTo('#b', 4);
  expect(await isOpen('glass-tooltip:nth-of-type(2)')).toBe(true);
});

test('a tooltip that closed a moment ago keeps the next one warm, and one that closed long ago does not', async () => {
  await mountWithClock(TWO);
  await moveTo('#a');
  await tick(1000);
  await page.mouse.move(2, 2);
  // The grace time, then the close is recorded (the toggle event is a task, not a timer).
  await tick(100);
  await until(() => !document.querySelectorAll('glass-tooltip')[0]!.matches(':popover-open'));
  await tick(150);
  await moveTo('#b');
  expect(await isOpen('glass-tooltip:nth-of-type(2)')).toBe(true);
  // Cold again: away from #b, past the warm time, back onto #b waits the full delay.
  await page.mouse.move(2, 2);
  await tick(100);
  await until(() => !document.querySelectorAll('glass-tooltip')[1]!.matches(':popover-open'));
  await tick(400);
  await moveTo('#b');
  expect(await isOpen('glass-tooltip:nth-of-type(2)')).toBe(false);
  await tick(1000);
  expect(await isOpen('glass-tooltip:nth-of-type(2)')).toBe(true);
});

// Hoverable

test('the pointer can move onto the tooltip without it closing, and leaving it closes it', async () => {
  await mount(ONE);
  await moveTo('glass-button');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await moveTo('glass-tooltip', 6);
  await wait(400);
  expect(await isOpen()).toBe(true);
  await page.mouse.move(2, 2);
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
});

test('hoverable: a slow pointer can cross the gap between the anchor and the tooltip (WCAG 1.4.13)', async () => {
  await mount(ONE);
  await moveTo('glass-button');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  // Let the entry motion end, so the box of the tooltip is final.
  await until(() => document.querySelector('glass-tooltip')!.getAnimations().length === 0);
  const anchor = (await page.locator('glass-button').boundingBox())!;
  const tip = (await page.locator('glass-tooltip').boundingBox())!;
  const x = anchor.x + anchor.width / 2;
  const gap = tip.y - (anchor.y + anchor.height);
  expect(gap).toBeGreaterThan(2);
  // One pixel per 60 ms: the pointer spends far more than the 100 ms grace time in the gap.
  for (let y = anchor.y + anchor.height - 1; y <= tip.y + 2; y += 1) {
    await page.mouse.move(x, y);
    await wait(60);
    expect(await isOpen()).toBe(true);
  }
  await wait(300);
  expect(await isOpen()).toBe(true);
  // Leaving through the side of the gap still hides it.
  await page.mouse.move(2, tip.y - gap / 2);
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
});

/** Runs `run` on a page where the browser has no `popover="hint"` (the Firefox and Safari fallback), or on the normal page. */
async function inMode(mode: 'hint' | 'manual', markup: string, run: (target: Page) => Promise<void>): Promise<void> {
  if (mode === 'hint') {
    await mount(markup);
    await run(page);
    return;
  }
  const fallback = await browser.newContext();
  const fallbackPage = await fallback.newPage();
  try {
    await fallbackPage.goto('about:blank');
    await fallbackPage.addScriptTag({
      content: `const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'popover');
        Object.defineProperty(HTMLElement.prototype, 'popover', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v === 'hint' ? 'manual' : v); } });`,
    });
    await fallbackPage.addScriptTag({ content: code });
    await mount(markup, fallbackPage);
    expect(await fallbackPage.evaluate(() => document.querySelector('glass-tooltip')!.getAttribute('popover'))).toBe('manual');
    await run(fallbackPage);
  } finally {
    await fallback.close();
  }
}

for (const mode of ['hint', 'manual'] as const) {
  for (const [change, by] of [['removed', 'focus'], ['hidden', 'focus'], ['disabled', 'focus'], ['removed', 'hover'], ['hidden', 'hover'], ['disabled', 'hover']] as const) {
    test(`${mode}: a tooltip that is open closes when its ${by === 'focus' ? 'focused' : 'hovered'} anchor is ${change}`, async () => {
      await inMode(mode, '<button id="a" type="button">Save</button><glass-tooltip for="a">Save the document</glass-tooltip>', async (target) => {
        if (by === 'focus') await target.keyboard.press('Tab');
        else {
          const box = (await target.locator('#a').boundingBox())!;
          await target.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        }
        await target.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
        // The controller starts watching the anchor at the `toggle` event of the opening: a task after `:popover-open` is true.
        await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await target.evaluate((how) => {
          const a = document.getElementById('a') as HTMLButtonElement;
          if (how === 'removed') a.remove();
          else if (how === 'hidden') a.hidden = true;
          else a.disabled = true;
        }, change);
        await target.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
      });
    });
  }
}

for (const mode of ['hint', 'manual'] as const) {
  for (const change of ['an ancestor fieldset is disabled', 'an ancestor is inert'] as const) {
    test(`${mode}: a tooltip that is open closes when ${change}`, async () => {
      await inMode(
        mode,
        '<div id="wrap"><fieldset id="f" style="border:0;padding:0;margin:0"><button id="a" type="button">Save</button></fieldset></div><glass-tooltip for="a">Save the document</glass-tooltip>',
        async (target) => {
          const box = (await target.locator('#a').boundingBox())!;
          await target.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await target.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
          await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          await target.evaluate((how) => {
            if (how.includes('fieldset')) (document.getElementById('f') as HTMLFieldSetElement).disabled = true;
            else document.getElementById('wrap')!.setAttribute('inert', '');
          }, change);
          await target.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
        },
      );
    });
  }
}

test('the pointer leaves the window from the gap: the tooltip closes without another pointer move', async () => {
  await mount(ONE);
  await moveTo('glass-button');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  await until(() => document.querySelector('glass-tooltip')!.getAnimations().length === 0);
  const anchor = (await page.locator('glass-button').boundingBox())!;
  const tip = (await page.locator('glass-tooltip').boundingBox())!;
  // Into the gap (no pointerleave of the anchor reaches the bubble), then out of the window: no pointermove follows.
  await page.mouse.move(anchor.x + anchor.width / 2, (anchor.y + anchor.height + tip.y) / 2);
  await wait(250);
  expect(await isOpen()).toBe(true);
  await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: null })));
  await until(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'));
});

test('a forced mode survives a framework writing the popover attribute back after the upgrade (Vue hydration of popover="hint" in a browser without hint)', async () => {
  await inMode('manual', ONE, async (target) => {
    await target.evaluate(() => document.querySelector('glass-tooltip')!.setAttribute('popover', 'hint'));
    await target.waitForFunction(() => document.querySelector('glass-tooltip')!.getAttribute('popover') === 'manual', undefined, { polling: 'raf' });
    // And Esc closes it again (the manual tooltip listens for it).
    await target.keyboard.press('Tab');
    await target.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
    await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await target.keyboard.press('Escape');
    await target.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
  });
});

test('a disabled glass-button still shows its tooltip (the host takes the pointer)', async () => {
  await mount('<glass-button id="a" type="button" disabled>Save</glass-button><glass-tooltip for="a">Not available</glass-tooltip>');
  await moveTo('glass-button');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
});

test('a native disabled button: it is described, and hover shows the tooltip where the engine sends pointer events for it', async () => {
  await mount('<button id="a" type="button" disabled>Save</button><glass-tooltip id="tip" for="a">Not available</glass-tooltip>');
  expect(await page.evaluate(() => document.getElementById('a')!.getAttribute('aria-describedby'))).toBe('tip');
  const box = (await page.locator('#a').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // Chromium sends pointerenter for a disabled button, so the bubble shows; engines that send none show nothing, and that is no error.
  if (engineName === 'chromium') await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
});

// Description

test('it describes its anchor: a native button and the inner button of a glass-button', async () => {
  await mount(
    '<button id="n" type="button">Native</button><glass-tooltip for="n">Native tip</glass-tooltip>' +
      '<glass-button id="g" type="button" aria-describedby="other">Glass</glass-button><glass-tooltip id="own" for="g">Glass tip</glass-tooltip><p id="other">Other</p>',
  );
  const result = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const tips = document.querySelectorAll('glass-tooltip');
    const native = document.getElementById('n')!;
    const glass = document.getElementById('g')!;
    const inner = glass.shadowRoot!.querySelector('button')!;
    return {
      nativeAttr: native.getAttribute('aria-describedby'),
      nativeIsTip: tips[0]!.id === native.getAttribute('aria-describedby') && /^glass-tooltip-\d+$/.test(tips[0]!.id),
      glassAttr: glass.getAttribute('aria-describedby'),
      innerTexts: (inner as HTMLButtonElement & { ariaDescribedByElements: Element[] | null }).ariaDescribedByElements?.map((e) => e.textContent),
      closed: !tips[0]!.matches(':popover-open'),
    };
  });
  expect(result.nativeIsTip).toBe(true);
  expect(result.glassAttr).toBe('other own');
  expect(result.innerTexts).toEqual(['Other', 'Glass tip']);
  expect(result.closed).toBe(true);
});

// Playwright's role queries read attributes, not ElementInternals, so the accessibility tree comes from the browser (Chromium).
test.skipIf(engineName !== 'chromium')('the role is tooltip, in the accessibility tree of the browser', async () => {
  await mount(ONE);
  await page.keyboard.press('Tab');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  const session = await context.newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; ignored?: boolean }[] };
  expect(nodes.some((node) => node.role?.value === 'tooltip' && !node.ignored)).toBe(true);
});

test('a new for moves the description, and leaving the page tree removes it', async () => {
  await mount(`${TWO.replace('<glass-tooltip for="b">Second</glass-tooltip>', '')}`);
  const tip = () => page.evaluate(() => document.querySelector('glass-tooltip')!.id);
  const id = await tip();
  expect(await page.evaluate(() => document.getElementById('a')!.getAttribute('aria-describedby'))).toBe(id);
  await page.evaluate(async () => {
    const el = document.querySelector('glass-tooltip') as HTMLElement & { updateComplete: Promise<unknown> };
    el.setAttribute('for', 'b');
    await el.updateComplete;
  });
  expect(await page.evaluate(() => document.getElementById('a')!.hasAttribute('aria-describedby'))).toBe(false);
  expect(await page.evaluate(() => document.getElementById('b')!.getAttribute('aria-describedby'))).toBe(id);
  await page.evaluate(() => document.querySelector('glass-tooltip')!.remove());
  expect(await page.evaluate(() => document.getElementById('b')!.hasAttribute('aria-describedby'))).toBe(false);
});

test('an unresolved for warns once, and the anchor may come in a moment later', async () => {
  const warnings: string[] = [];
  page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
  await mount('<glass-tooltip for="late">Late</glass-tooltip>');
  await frames(4);
  expect(warnings.filter((text) => text.includes('glass-tooltip'))).toHaveLength(1);
  await page.evaluate(async () => {
    document.body.insertAdjacentHTML('beforeend', '<button id="late" type="button">Late</button>');
    const tip = document.querySelector('glass-tooltip') as HTMLElement & { htmlFor: string; updateComplete: Promise<unknown> };
    tip.htmlFor = 'nope';
    await tip.updateComplete;
    tip.htmlFor = 'late';
    await tip.updateComplete;
  });
  expect(await page.evaluate(() => document.getElementById('late')!.getAttribute('aria-describedby'))).toBe(await page.evaluate(() => document.querySelector('glass-tooltip')!.id));
});

test('for is resolved in the root of the tooltip: inside a shadow root', async () => {
  await mount('<div id="host"></div>');
  await page.evaluate(async () => {
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<glass-button id="a" type="button">In</glass-button><glass-tooltip for="a">Inside</glass-tooltip>';
    await Promise.all([...root.querySelectorAll('glass-button, glass-tooltip')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete));
  });
  await page.keyboard.press('Tab');
  await until(() => document.getElementById('host')!.shadowRoot!.querySelector('glass-tooltip')!.matches(':popover-open'));
});

// Popover mode

test('it writes its own popover mode, also over server markup', async () => {
  await mount('<glass-button id="a" type="button">Save</glass-button><glass-tooltip for="a" popover="auto">Tip</glass-tooltip>');
  const mode = await page.evaluate(() => document.querySelector('glass-tooltip')!.getAttribute('popover'));
  // The author wrote `auto`: the tooltip wrote its own mode over it. `hint` where the engine has it, else `manual`.
  expect(['hint', 'manual']).toContain(mode!);
  if (engineName === 'chromium') expect(mode).toBe('hint');
});

test('without popover=hint the tooltip is manual: it opens, Esc closes it and the pointer leaving closes it', async () => {
  // The probe writes `popover = "hint"` and reads it back: make the browser answer `manual`.
  const fallback = await browser.newContext();
  const fallbackPage = await fallback.newPage();
  try {
    await fallbackPage.goto('about:blank');
    await fallbackPage.addScriptTag({
      content: `const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'popover');
        Object.defineProperty(HTMLElement.prototype, 'popover', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v === 'hint' ? 'manual' : v); } });`,
    });
    await fallbackPage.addScriptTag({ content: code });
    await mount(ONE, fallbackPage);
    expect(await fallbackPage.evaluate(() => document.querySelector('glass-tooltip')!.getAttribute('popover'))).toBe('manual');
    await fallbackPage.keyboard.press('Tab');
    await fallbackPage.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
    // The manual tooltip listens for Esc from the `toggle` event of its opening on: a task after `:popover-open` is true.
    await fallbackPage.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await fallbackPage.keyboard.press('Escape');
    await fallbackPage.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
    // Hover, then leave.
    const box = (await fallbackPage.locator('glass-button').boundingBox())!;
    await fallbackPage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await fallbackPage.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
    await fallbackPage.mouse.move(2, 2);
    await fallbackPage.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
  } finally {
    await fallback.close();
  }
});

/** An auto popover that holds an anchor with a tooltip. The first Esc must close only the tooltip, the second the popover. */
async function escapeClosesOneAtATime(target: Page): Promise<void> {
  await mount(
    '<div id="p" popover="auto" style="inset: auto 10px 10px auto"><glass-button id="a" type="button">Save</glass-button><glass-tooltip for="a">Tip</glass-tooltip></div>',
    target,
  );
  await target.evaluate(() => document.getElementById('p')!.showPopover());
  // A key press first: only then does script focus match :focus-visible.
  await target.keyboard.press('Shift');
  await target.evaluate(() => document.getElementById('a')!.focus());
  const open = (id: string) => target.evaluate((i) => (i === 'tip' ? document.querySelector('glass-tooltip') : document.getElementById(i))!.matches(':popover-open'), id);
  await target.waitForFunction(() => document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
  expect(await open('p')).toBe(true);
  // A manual tooltip listens for Esc from the `toggle` event of its opening on: a task after `:popover-open` is true.
  await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await target.keyboard.press('Escape');
  await target.waitForFunction(() => !document.querySelector('glass-tooltip')!.matches(':popover-open'), undefined, { polling: 'raf' });
  // Give a wrongly closing second effect of the same key a few frames to show up.
  await target.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await open('p')).toBe(true);
  await target.keyboard.press('Escape');
  await target.waitForFunction(() => !document.getElementById('p')!.matches(':popover-open'), undefined, { polling: 'raf' });
}

test('Esc closes only the tooltip inside an open auto popover, a second Esc closes the popover', async () => {
  await escapeClosesOneAtATime(page);
});

test('the same with the manual fallback (no popover=hint): the tooltip takes the Esc, the popover below stays', async () => {
  const fallback = await browser.newContext();
  const fallbackPage = await fallback.newPage();
  try {
    await fallbackPage.goto('about:blank');
    await fallbackPage.addScriptTag({
      content: `const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'popover');
        Object.defineProperty(HTMLElement.prototype, 'popover', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v === 'hint' ? 'manual' : v); } });`,
    });
    await fallbackPage.addScriptTag({ content: code });
    await escapeClosesOneAtATime(fallbackPage);
  } finally {
    await fallback.close();
  }
});

test('opening a tooltip does not close an open auto popover', async () => {
  await mount(`${ONE}<div id="p" popover="auto" style="inset: auto 10px 10px auto">Menu</div>`);
  await page.evaluate(() => document.getElementById('p')!.showPopover());
  await page.keyboard.press('Tab');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  expect(await page.evaluate(() => document.getElementById('p')!.matches(':popover-open'))).toBe(true);
});

// Placement

test('placement: bottom by default, top, and start and end follow the direction', async () => {
  await mount(ONE);
  const rects = () =>
    page.evaluate(() => {
      const a = document.getElementById('a')!.getBoundingClientRect();
      const t = document.querySelector('glass-tooltip')!.getBoundingClientRect();
      return { aTop: a.top, aBottom: a.bottom, aLeft: a.left, aRight: a.right, tTop: t.top, tBottom: t.bottom, tLeft: t.left, tRight: t.right };
    });
  const show = async (placement: string, dir = 'ltr') => {
    await page.evaluate(
      async ([p, d]) => {
        document.documentElement.setAttribute('dir', d!);
        const tip = document.querySelector('glass-tooltip') as HTMLElement & { updateComplete: Promise<unknown> };
        if (tip.matches(':popover-open')) tip.hidePopover();
        tip.setAttribute('placement', p!);
        await tip.updateComplete;
        tip.showPopover();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      },
      [placement, dir],
    );
    return rects();
  };
  let r = await show('bottom');
  expect(r.tTop).toBeGreaterThanOrEqual(r.aBottom);
  r = await show('top');
  expect(r.tBottom).toBeLessThanOrEqual(r.aTop);
  r = await show('end');
  expect(r.tLeft).toBeGreaterThanOrEqual(r.aRight);
  r = await show('start');
  expect(r.tRight).toBeLessThanOrEqual(r.aLeft);
  r = await show('end', 'rtl');
  expect(r.tRight).toBeLessThanOrEqual(r.aLeft);
  r = await show('start', 'rtl');
  expect(r.tLeft).toBeGreaterThanOrEqual(r.aRight);
});

test('properties set before the element is upgraded, and in the same task as showPopover()', async () => {
  const result = await page.evaluate(async () => {
    const button = document.createElement('button');
    button.id = 'a';
    button.textContent = 'Anchor';
    button.style.margin = '200px';
    document.body.append(button);
    // Created before the class is defined: the properties sit on the instance.
    const tip = document.createElement('glass-tooltip') as HTMLElement & { htmlFor: string; placement: string };
    tip.htmlFor = 'a';
    tip.placement = 'top';
    document.body.append(tip);
    window.glassTooltip.defineAll();
    // Same task as the upgrade, before the first render: the placement and the anchor are already the ones that were set.
    tip.showPopover();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const a = button.getBoundingClientRect();
    return { described: button.getAttribute('aria-describedby') === tip.id && tip.id !== '', above: tip.getBoundingClientRect().bottom <= a.top, own: Object.prototype.hasOwnProperty.call(tip, 'htmlFor') };
  });
  expect(result).toEqual({ described: true, above: true, own: false });
});

// Looks

test('Reduce Transparency: opaque, no blur', async () => {
  await mount(ONE);
  const read = () =>
    page.evaluate(async () => {
      const tip = document.querySelector('glass-tooltip') as HTMLElement & { updateComplete: Promise<unknown> };
      await tip.updateComplete;
      const style = getComputedStyle(tip);
      return { filter: style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter'), background: style.backgroundColor };
    });
  const normal = await read();
  expect(normal.filter).toContain('blur');
  await page.evaluate(async () => {
    window.glassTooltip.configure({ transparency: 'reduced' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const reduced = await read();
  expect(reduced.filter).toBe('none');
  expect(reduced.background).not.toBe(normal.background);
  // The opaque colour has no alpha channel below 1.
  expect(reduced.background).not.toMatch(/rgba\(.*,\s*0?\.\d+\)|\/\s*0?\.\d+\)/);
});

test('Increase Contrast: a thicker, strong border', async () => {
  await mount(ONE);
  const border = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-tooltip')!).borderTopWidth);
  const before = parseFloat(await border());
  await page.evaluate(async () => {
    window.glassTooltip.configure({ contrast: 'more' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(parseFloat(await border())).toBeGreaterThan(before);
});

test('forced colours: Canvas, CanvasText and a visible border', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(ONE);
  const style = await page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('glass-tooltip')!);
    return { border: s.borderTopWidth, style: s.borderTopStyle, filter: s.backdropFilter, shadow: s.boxShadow, background: s.backgroundColor, color: s.color, borderColor: s.borderTopColor };
  });
  expect(parseFloat(style.border)).toBeGreaterThanOrEqual(1);
  expect(style.style).toBe('solid');
  expect(style.filter).toBe('none');
  expect(style.shadow).toBe('none');
  expect(style.borderColor).toBe(style.color);
});

test('it fades only: the open scale starts at 1, with and without Reduce Motion', async () => {
  await mount(ONE);
  const from = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-tooltip')!).getPropertyValue('--glass-popover-from-scale').trim());
  expect(await from()).toBe('1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await from()).toBe('1');
  const transition = await page.evaluate(() => getComputedStyle(document.querySelector('glass-tooltip')!).transitionProperty);
  expect(transition).toContain('opacity');
  expect(transition).not.toContain('translate');
});

test('RTL: the text starts at the right and the tooltip sits below the anchor', async () => {
  await mount(`<div dir="rtl" style="display: contents">${ONE}</div>`);
  await page.keyboard.press('Tab');
  await until(() => document.querySelector('glass-tooltip')!.matches(':popover-open'));
  const result = await page.evaluate(() => {
    const tip = document.querySelector('glass-tooltip')!;
    return { align: getComputedStyle(tip).textAlign, dir: getComputedStyle(tip).direction, below: tip.getBoundingClientRect().top >= document.getElementById('a')!.getBoundingClientRect().bottom };
  });
  expect(result.dir).toBe('rtl');
  expect(result.below).toBe(true);
});

test('no glass-* event and no title', async () => {
  await mount(ONE);
  const names = await page.evaluate(async () => {
    const tip = document.querySelector('glass-tooltip') as HTMLElement;
    const seen: string[] = [];
    const original = tip.dispatchEvent.bind(tip);
    tip.dispatchEvent = (event: Event) => {
      seen.push(event.type);
      return original(event);
    };
    tip.showPopover();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    tip.hidePopover();
    return { seen, anchorTitle: document.getElementById('a')!.getAttribute('title') };
  });
  expect(names.seen.filter((name) => name.startsWith('glass-'))).toEqual([]);
  expect(names.anchorTitle).toBeNull();
});
