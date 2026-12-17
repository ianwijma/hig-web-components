// Runs the press, hover and focus ring controllers in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, type CDPSession, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassPressTest } from './fixture';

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
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

/** Opens a fresh page that counts the calls a side-effect-free import must not make. */
async function open(options: { hasTouch?: boolean } = {}): Promise<void> {
  context = await browser.newContext(options);
  cdp = undefined;
  page = await context.newPage();
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__listenerCalls = [];
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<typeof add>) {
      // Every listener added while the bundle loads counts. The test tool's own listeners come from other tasks.
      if (window.__importing) window.__listenerCalls.push(String(args[0]));
      return add.apply(this, args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: `window.__importing = true;\ntry {\n${code}\n} finally { window.__importing = false; }` });
}

beforeEach(async () => {
  await open();
});

afterEach(async () => {
  await context.close();
});

/** Defines the fixture elements and puts markup on the page. */
async function mount(markup = '<glass-press-test id="el">Press</glass-press-test>'): Promise<void> {
  await page.evaluate((html) => {
    window.glassInteraction.define();
    document.body.innerHTML = `<div style="padding:60px">${html}</div>`;
  }, markup);
}

const state = (name: string): Promise<boolean> =>
  page.evaluate((n) => document.getElementById('el')!.matches(`:state(${n})`), name);
const clicks = (): Promise<number> => page.evaluate(() => (document.getElementById('el') as GlassPressTest).clicks);

async function center(): Promise<{ x: number; y: number }> {
  const box = (await page.locator('#el').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function outside(): Promise<{ x: number; y: number }> {
  const box = (await page.locator('#el').boundingBox())!;
  return { x: box.x + box.width + 30, y: box.y + box.height / 2 };
}

let cdp: CDPSession | undefined;

/** One DevTools session per test. Emulation set through a session ends when the session is gone. */
async function session(): Promise<CDPSession> {
  cdp ??= await context.newCDPSession(page);
  return cdp;
}

/** Waits until the check returns the wanted value. */
async function until(check: () => Promise<boolean>, wanted: boolean): Promise<void> {
  const end = Date.now() + 3000;
  let value = await check();
  while (value !== wanted && Date.now() < end) {
    await page.waitForTimeout(25);
    value = await check();
  }
  expect(value).toBe(wanted);
}

/** Sends a touch event through the DevTools protocol. */
async function touch(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', at?: { x: number; y: number }): Promise<void> {
  await (await session()).send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at.x, y: at.y, id: 1 }] : [] });
}

test('importing the interaction module registers, listens and queries nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    listeners: window.__listenerCalls,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, listeners: [] });
});

test('keyboard: Space presses on keydown and clicks once on keyup', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.down('Space');
  expect(await state('pressed')).toBe(true);
  expect(await clicks()).toBe(0);
  await page.keyboard.up('Space');
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(1);
});

test('keyboard: Enter presses and clicks once', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  expect(await state('pressed')).toBe(true);
  await page.keyboard.up('Enter');
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(1);
});

test('keyboard: Space down then Tab away un-presses and sends no click', async () => {
  await mount('<glass-press-test id="el">Press</glass-press-test><button id="other">Other</button>');
  await page.keyboard.press('Tab');
  await page.keyboard.down('Space');
  expect(await state('pressed')).toBe(true);
  await page.keyboard.press('Tab');
  expect(await state('pressed')).toBe(false);
  await page.keyboard.up('Space');
  expect(await clicks()).toBe(0);
});

test('keyboard: key repeat does not press again', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    const run = el.motion.run.bind(el.motion);
    (window as unknown as { runs: number }).runs = 0;
    el.motion.run = (...args) => {
      (window as unknown as { runs: number }).runs++;
      return run(...args);
    };
  });
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  expect(await page.evaluate(() => (window as unknown as { runs: number }).runs)).toBe(1);
  expect(await state('pressed')).toBe(true);
  await page.keyboard.up('Space');
  expect(await state('pressed')).toBe(false);
});

test('keyboard: a modifier key does not press', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.down('Shift');
  await page.keyboard.down('Space');
  expect(await state('pressed')).toBe(false);
  await page.keyboard.up('Space');
  await page.keyboard.up('Shift');
});

test('a disabled element is never pressed', async () => {
  await mount('<glass-press-test id="el" disabled>Press</glass-press-test>');
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(false);
  await page.mouse.up();
  const keyed = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
    return el.matches(':state(pressed)');
  });
  expect(keyed).toBe(false);
  expect(await clicks()).toBe(0);
});

test('mouse: down and up inside presses, then clicks once', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.mouse.up();
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(1);
});

test('mouse: onChange reports where the press started, relative to the host; a key press has no point (G8)', async () => {
  await mount();
  const box = (await page.locator('#el').boundingBox())!;
  await page.mouse.move(box.x + 17, box.y + 9);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  const during = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    return { origin: el.press.origin, changes: el.pressChanges };
  });
  await page.mouse.up();
  const near = (value: number | undefined, wanted: number) => Math.abs((value ?? Number.NaN) - wanted) < 0.5;
  expect(near(during.origin?.x, 17) && near(during.origin?.y, 9)).toBe(true);
  expect(during.changes.length).toBe(1);
  expect(during.changes[0]!.pressed).toBe(true);
  expect(near(during.changes[0]!.origin?.x, 17) && near(during.changes[0]!.origin?.y, 9)).toBe(true);
  const keyed = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    el.pressChanges.length = 0;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
    const origin = el.press.origin;
    el.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, composed: true }));
    return { origin, changes: el.pressChanges.map((change) => change.origin) };
  });
  expect(keyed).toEqual({ origin: null, changes: [null, null] });
});

test('mouse: dragging out un-presses and releasing outside sends no click', async () => {
  await mount();
  const at = await center();
  const away = await outside();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.mouse.move(away.x, away.y, { steps: 4 });
  expect(await state('pressed')).toBe(false);
  await page.mouse.up();
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(0);
});

test('after a drag-out release, programmatic click and keyboard Enter still count', async () => {
  await mount();
  const at = await center();
  const away = await outside();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(away.x, away.y, { steps: 4 });
  await page.mouse.up();
  expect(await clicks()).toBe(0);
  // Still armed, but a click with detail 0 is never swallowed.
  await page.evaluate(() => (document.getElementById('el') as GlassPressTest).shadowRoot!.querySelector('button')!.click());
  expect(await clicks()).toBe(1);
  await page.evaluate(() => (document.getElementById('el') as GlassPressTest).shadowRoot!.querySelector('button')!.focus());
  await page.keyboard.press('Enter');
  expect(await clicks()).toBe(2);
});

test('mouse: out and back in presses again, then clicks once', async () => {
  await mount();
  const at = await center();
  const away = await outside();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(away.x, away.y, { steps: 4 });
  expect(await state('pressed')).toBe(false);
  await page.mouse.move(at.x, at.y, { steps: 4 });
  expect(await state('pressed')).toBe(true);
  await page.mouse.up();
  expect(await clicks()).toBe(1);
});

test('mouse: a non-primary button does not press', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down({ button: 'right' });
  expect(await state('pressed')).toBe(false);
  await page.mouse.up({ button: 'right' });
});

test('touch: a tap clicks once', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const at = await center();
  await page.touchscreen.tap(at.x, at.y);
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(1);
});

test('touch: a long drag out un-presses and sends no click', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const at = await center();
  const away = await outside();
  await touch('touchStart', at);
  expect(await state('pressed')).toBe(true);
  await touch('touchMove', away);
  await touch('touchMove', { x: away.x + 20, y: away.y });
  expect(await state('pressed')).toBe(false);
  await touch('touchEnd');
  await page.waitForTimeout(50);
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(0);
});

/** A point just inside the right edge of the element, and one a few pixels outside it (within the tap slop). */
async function edge(): Promise<{ inside: { x: number; y: number }; out: { x: number; y: number } }> {
  const box = (await page.locator('#el').boundingBox())!;
  const y = box.y + box.height / 2;
  return { inside: { x: box.x + box.width - 3, y }, out: { x: box.x + box.width + 4, y } };
}

test('touch: released a few pixels outside, where Chromium still sends a click, the click is swallowed', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const { inside, out } = await edge();
  await touch('touchStart', inside);
  expect(await state('pressed')).toBe(true);
  await touch('touchMove', out);
  expect(await state('pressed')).toBe(false);
  await touch('touchEnd');
  await page.waitForTimeout(100);
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(0);
});

test('touch: out and back in does not press again and sends no click', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const { inside, out } = await edge();
  const at = await center();
  await touch('touchStart', inside);
  expect(await state('pressed')).toBe(true);
  await touch('touchMove', out);
  expect(await state('pressed')).toBe(false);
  await touch('touchMove', at);
  expect(await state('pressed')).toBe(false);
  await touch('touchEnd');
  await page.waitForTimeout(100);
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(0);
});

test('a swallow does not linger: a later real tap clicks', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const { inside, out } = await edge();
  await touch('touchStart', inside);
  await touch('touchMove', out);
  await touch('touchEnd');
  await page.waitForTimeout(100);
  expect(await clicks()).toBe(0);
  const at = await center();
  await page.touchscreen.tap(at.x, at.y);
  expect(await clicks()).toBe(1);
});

const HIT = '<glass-press-test id="el" hit-area>Press</glass-press-test>';

/** A point `gap` px right of the element's box: inside the 20px hit area of the `hit-area` fixture when gap < 20. */
async function beside(gap: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('#el').boundingBox())!;
  return { x: box.x + box.width + gap, y: box.y + box.height / 2 };
}

test('touch: a tap in the enlarged hit area, outside the host box, presses and clicks', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount(HIT);
  await page.touchscreen.tap((await beside(10)).x, (await beside(10)).y);
  expect(await clicks()).toBe(1);
});

test('touch: a tap beyond the hit area does nothing', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount(HIT);
  const away = await beside(30);
  await page.touchscreen.tap(away.x, away.y);
  expect(await clicks()).toBe(0);
});

test('touch: sliding from the box into the hit area stays pressed; sliding beyond it un-presses and sends no click', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount(HIT);
  await touch('touchStart', await center());
  expect(await state('pressed')).toBe(true);
  // Wait for the move to be delivered (touch moves reach the page on a later frame), then check it kept the press.
  await page.evaluate(() => {
    (window as unknown as { moved: boolean }).moved = false;
    document.addEventListener('pointermove', () => ((window as unknown as { moved: boolean }).moved = true), { once: true });
  });
  await touch('touchMove', await beside(10));
  await page.waitForFunction(() => (window as unknown as { moved: boolean }).moved);
  expect(await state('pressed')).toBe(true);
  await touch('touchMove', await beside(30));
  await until(() => state('pressed'), false);
  await touch('touchEnd');
  await page.waitForTimeout(100);
  expect(await clicks()).toBe(0);
});

test('mouse: releasing in the enlarged hit area clicks; dragging out beyond it still cancels', async () => {
  await mount(HIT);
  const at = await center();
  const near = await beside(10);
  const far = await beside(30);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(near.x, near.y, { steps: 4 });
  expect(await state('pressed')).toBe(true);
  await page.mouse.up();
  expect(await clicks()).toBe(1);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(far.x, far.y, { steps: 4 });
  expect(await state('pressed')).toBe(false);
  await page.mouse.up();
  expect(await clicks()).toBe(1);
});

test('keys option: Space presses a control that lists only Space; Enter does not', async () => {
  await mount('<glass-press-space-test id="el"></glass-press-space-test>');
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  expect(await state('pressed')).toBe(false);
  await page.keyboard.up('Enter');
  await page.keyboard.down('Space');
  expect(await state('pressed')).toBe(true);
  await page.keyboard.up('Space');
  expect(await state('pressed')).toBe(false);
});

test('a swallow expires after its window', async () => {
  await mount();
  const at = await center();
  const away = await outside();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(away.x, away.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  // A synthetic click with a detail would have been swallowed while the window was open.
  await page.evaluate(() => {
    const button = (document.getElementById('el') as GlassPressTest).shadowRoot!.querySelector('button')!;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  });
  expect(await clicks()).toBe(1);
});

test('disabled in its own click handler: hover and pressed end while the mouse stays over it', async () => {
  await mount('<glass-press-test id="el">Press</glass-press-test>');
  await page.evaluate(() => ((document.getElementById('el') as GlassPressTest).disableOnClick = true));
  const at = await center();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(true);
  await page.mouse.down();
  await page.mouse.up();
  expect(await clicks()).toBe(1);
  await until(() => state('hover'), false);
  expect(await state('pressed')).toBe(false);
});

test('disabled in its own click handler: a held Enter key drops pressed', async () => {
  await mount();
  await page.evaluate(() => ((document.getElementById('el') as GlassPressTest).disableOnClick = true));
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  expect(await clicks()).toBe(1);
  await until(() => state('pressed'), false);
  await page.keyboard.up('Enter');
  expect(await state('pressed')).toBe(false);
});

test('becoming disabled while the mouse is held ends the press and does not press again', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.evaluate(() => ((document.getElementById('el') as GlassPressTest).disabled = true));
  await until(() => state('pressed'), false);
  await page.mouse.move(at.x + 2, at.y + 2);
  expect(await state('pressed')).toBe(false);
  await page.mouse.up();
  expect(await state('pressed')).toBe(false);
});

test('removed from the DOM while pressed by mouse: not pressed, no click later, no errors', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    (window as unknown as { held: GlassPressTest }).held = el;
    el.remove();
  });
  expect(await page.evaluate(() => (window as unknown as { held: GlassPressTest }).held.matches(':state(pressed)'))).toBe(false);
  await page.mouse.up();
  await page.mouse.move(at.x + 5, at.y + 5);
  expect(await page.evaluate(() => (window as unknown as { held: GlassPressTest }).held.clicks)).toBe(0);
  // Moved in the DOM (a list re-render): the scale is back at rest after it reconnects.
  const rest = await page.evaluate(() => {
    const el = (window as unknown as { held: GlassPressTest }).held;
    document.body.append(el);
    const button = el.shadowRoot!.querySelector('button')!;
    return {
      running: el.motion.isRunning('press'),
      scale: el.motion.current('scale', button),
      transform: getComputedStyle(button).scale,
    };
  });
  expect(rest.running).toBe(false);
  expect(rest.scale).toBe(1);
  expect(['none', '1']).toContain(rest.transform);
  expect(errors).toEqual([]);
});

test('an ancestor that stops pointerup propagation does not leave the press stuck', async () => {
  await mount();
  await page.evaluate(() => document.body.addEventListener('pointerup', (event) => event.stopPropagation()));
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.mouse.up();
  expect(await state('pressed')).toBe(false);
  // Moving over the element with no button down must not press, and a new press must work.
  await page.mouse.move(at.x + 2, at.y + 2);
  expect(await state('pressed')).toBe(false);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.mouse.up();
});

test('a pointermove with no buttons down ends the press', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.evaluate(() => {
    const el = document.getElementById('el')!;
    const box = el.getBoundingClientRect();
    document.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        buttons: 0,
        clientX: box.left + 2,
        clientY: box.top + 2,
        bubbles: true,
      }),
    );
  });
  expect(await state('pressed')).toBe(false);
  await page.mouse.up();
});

test('removed from the DOM while pressed by key: not pressed, no click later, no errors', async () => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await mount();
  await page.keyboard.press('Tab');
  await page.keyboard.down('Space');
  expect(await state('pressed')).toBe(true);
  await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    (window as unknown as { held: GlassPressTest }).held = el;
    el.remove();
  });
  expect(await page.evaluate(() => (window as unknown as { held: GlassPressTest }).held.matches(':state(pressed)'))).toBe(false);
  await page.keyboard.up('Space');
  expect(await page.evaluate(() => (window as unknown as { held: GlassPressTest }).held.clicks)).toBe(0);
  expect(errors).toEqual([]);
});

test('after removal, events change no state and no document listeners are left', async () => {
  await page.evaluate(() => {
    const docs: Record<string, number> = {};
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    document.addEventListener = ((type: string, ...rest: unknown[]) => {
      docs[type] = (docs[type] ?? 0) + 1;
      return (add as (...a: unknown[]) => void)(type, ...rest);
    }) as typeof document.addEventListener;
    document.removeEventListener = ((type: string, ...rest: unknown[]) => {
      docs[type] = (docs[type] ?? 0) - 1;
      return (remove as (...a: unknown[]) => void)(type, ...rest);
    }) as typeof document.removeEventListener;
    (window as unknown as { docs: Record<string, number> }).docs = docs;
  });
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  expect(await state('pressed')).toBe(true);
  await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    (window as unknown as { held: GlassPressTest }).held = el;
    el.remove();
  });
  const left = await page.evaluate(() => {
    const docs = (window as unknown as { docs: Record<string, number> }).docs;
    return ['pointermove', 'pointerup', 'pointercancel'].map((type) => docs[type] ?? 0);
  });
  expect(left).toEqual([0, 0, 0]);
  await page.mouse.up();
  // The detached element ignores pointer and key events.
  const after = await page.evaluate(() => {
    const el = (window as unknown as { held: GlassPressTest }).held;
    el.dispatchEvent(new PointerEvent('pointerdown', { isPrimary: true, button: 0, pointerId: 9 }));
    el.dispatchEvent(new PointerEvent('pointerenter', { pointerId: 9, pointerType: 'mouse' }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    return { pressed: el.matches(':state(pressed)'), hover: el.matches(':state(hover)') };
  });
  expect(after).toEqual({ pressed: false, hover: false });
});

test('touch: a cancelled touch un-presses and sends no click', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const at = await center();
  await touch('touchStart', at);
  expect(await state('pressed')).toBe(true);
  await touch('touchCancel');
  await page.waitForTimeout(50);
  expect(await state('pressed')).toBe(false);
  expect(await clicks()).toBe(0);
});

test('hover: with (hover: hover) the state follows the mouse', async () => {
  await mount();
  const at = await center();
  const away = await outside();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(true);
  await page.mouse.move(away.x, away.y);
  expect(await state('hover')).toBe(false);
});

test('hover: with (hover: none) the mouse gives no hover state', async () => {
  // A touch device context reports `(hover: none)`, and a mouse still moves in it.
  await context.close();
  await open({ hasTouch: true });
  expect(await page.evaluate(() => matchMedia('(hover: hover)').matches)).toBe(false);
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(false);
});

test('hover: the query flipping to none clears the hover state, flipping back allows it', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(true);
  const cdpSession = await session();
  // Touch emulation turns `(hover: hover)` off live.
  await cdpSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await until(() => state('hover'), false);
  await cdpSession.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await page.mouse.move(at.x + 400, at.y + 400);
  await page.mouse.move(at.x, at.y);
  await until(() => state('hover'), true);
});

test('hover: a disabled element is never hovered', async () => {
  await mount('<glass-press-test id="el" disabled>Press</glass-press-test>');
  const at = await center();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(false);
});

test('hover: a touch tap does not clear a mouse hover', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  expect(await state('hover')).toBe(true);
  // A finger tap on the same element enters and leaves with its own pointer id.
  await page.evaluate(() => {
    const el = document.getElementById('el')!;
    const send = (type: string): void => {
      el.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', isPrimary: true }));
    };
    send('pointerenter');
    send('pointerleave');
  });
  expect(await state('hover')).toBe(true);
  await page.mouse.move(at.x + 400, at.y + 400);
  expect(await state('hover')).toBe(false);
});

test('hover: touch never sets the hover state', async () => {
  await context.close();
  await open({ hasTouch: true });
  await mount();
  const at = await center();
  await touch('touchStart', at);
  expect(await state('hover')).toBe(false);
  await touch('touchEnd');
  expect(await state('hover')).toBe(false);
});

/** Computed outline and shadow of the inner button. */
function ring(): Promise<{ outlineStyle: string; boxShadow: string }> {
  return page.evaluate(() => {
    const button = document.getElementById('el')!.shadowRoot!.querySelector('button')!;
    const css = getComputedStyle(button);
    return { outlineStyle: css.outlineStyle, boxShadow: css.boxShadow };
  });
}

test('focus ring: the browser ring is the default', async () => {
  await mount();
  await page.keyboard.press('Tab');
  const result = await ring();
  expect(result.outlineStyle).not.toBe('none');
  expect(result.boxShadow).toBe('none');
  expect(await state('focus-ring-apple')).toBe(false);
});

test('focus ring: apple mode draws a shadow and no outline, and switches back live', async () => {
  await mount();
  await page.keyboard.press('Tab');
  await page.evaluate(() => window.glassInteraction.configure({ focusRing: 'apple' }));
  await until(() => state('focus-ring-apple'), true);
  const apple = await ring();
  expect(apple.outlineStyle).toBe('none');
  expect(apple.boxShadow).not.toBe('none');
  // Ring is 3.5px outside plus a 1px inset line (G12a-b): two shadows, one of them inset.
  expect(apple.boxShadow).toContain('3.5px');
  expect(apple.boxShadow).toContain('inset');
  expect(apple.boxShadow).not.toContain('4.5px');
  await page.evaluate(() => window.glassInteraction.configure({ focusRing: 'browser' }));
  await until(() => state('focus-ring-apple'), false);
  const browserAgain = await ring();
  expect(browserAgain.outlineStyle).not.toBe('none');
  expect(browserAgain.boxShadow).toBe('none');
});

test('focus ring: in forced colours apple mode keeps an outline', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount();
  await page.evaluate(() => window.glassInteraction.configure({ focusRing: 'apple' }));
  await page.keyboard.press('Tab');
  await until(() => state('focus-ring-apple'), true);
  const result = await ring();
  expect(result.outlineStyle).not.toBe('none');
  expect(result.boxShadow).toBe('none');
});

test('press motion: with Reduce Motion the scale jumps, with full motion it springs', async () => {
  await mount();
  const at = await center();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  const full = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    const button = el.shadowRoot!.querySelector('button')!;
    return { running: el.motion.isRunning('press'), scale: el.motion.current('scale', button) };
  });
  expect(full.running).toBe(true);
  await page.mouse.up();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.down();
  const reduced = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    const button = el.shadowRoot!.querySelector('button')!;
    return { running: el.motion.isRunning('press'), scale: el.motion.current('scale', button) };
  });
  expect(reduced).toEqual({ running: false, scale: 0.96 });
  await page.mouse.up();
  const released = await page.evaluate(() => {
    const el = document.getElementById('el') as GlassPressTest;
    return el.motion.current('scale', el.shadowRoot!.querySelector('button')!);
  });
  expect(released).toBe(1);
});
