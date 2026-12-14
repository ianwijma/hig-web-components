// Runs the drag and drop helper and the drop test element in real Chromium.
// Needs the Playwright browser (see test:browser). Every test gets a fresh page.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassDropNested, GlassDropTest } from './dnd-fixture';

let browser: Browser;
let page: Page;
let code: string;
let pageErrors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./dnd-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  expect(pageErrors).toEqual([]);
  await page.close();
});

/** Defines the elements, puts the markup on the page and waits for the first render. */
async function mount(markup: string): Promise<void> {
  await page.evaluate(async (html) => {
    window.glassDnd.define();
    document.body.innerHTML = html;
    await (document.getElementById('el') as GlassDropTest).updateComplete;
  }, markup);
}

const DROP = '<glass-drop-test id="el"></glass-drop-test>';
const NESTED = '<glass-drop-nested id="el"></glass-drop-nested>';

/** Dispatches a drag event on an element inside the shadow root of `#el`, with the shared data transfer. */
async function fire(selector: string, type: string): Promise<boolean> {
  return page.evaluate(
    ([sel, kind]) => {
      const root = document.getElementById('el')!.shadowRoot!;
      const w = window as unknown as { __dt?: DataTransfer };
      w.__dt ??= new DataTransfer();
      const element = root.querySelector(sel!)!;
      const event = new DragEvent(kind!, { bubbles: true, cancelable: true, dataTransfer: w.__dt });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    },
    [selector, type],
  );
}

async function announced(text: string): Promise<void> {
  await page.waitForFunction(
    (expected) => document.querySelector('[data-glass-announcer]')?.textContent?.includes(expected) ?? false,
    text,
  );
}

const state = () =>
  page.evaluate(() => {
    const el = document.getElementById('el') as GlassDropTest;
    return { drops: el.drops, events: [...el.events], active: el.dnd.active?.dataset.source ?? null };
  });

test('importing the helper registers no element', async () => {
  expect(await page.evaluate(() => window.__defineCalls)).toBe(0);
});

test('a native drag from a source to a target delivers the data and the types', async () => {
  await mount(DROP);
  expect(await page.evaluate(() => document.getElementById('el')!.shadowRoot!.querySelector('[data-source=apple]')!.getAttribute('draggable'))).toBe('true');
  await fire('[data-source=apple]', 'dragstart');
  await fire('[data-target=any]', 'dragenter');
  expect(await fire('[data-target=any]', 'dragover')).toBe(true);
  await fire('[data-target=any]', 'drop');
  await fire('[data-source=apple]', 'dragend');
  const result = await state();
  expect(result.drops).toEqual([{ target: 'any', types: ['text/plain'], text: 'apple', keyboard: false }]);
  expect(result.events).toContain('start:apple:pointer');
  expect(result.events).toContain('enter:any');
  expect(result.events).toContain('leave:any');
});

test('dragover on a target that rejects the types is not prevented, and a drop there does nothing', async () => {
  await mount(NESTED);
  await fire('#picky', 'dragenter');
  expect(await fire('#picky', 'dragover')).toBe(false);
  await fire('#picky', 'drop');
  const log = await page.evaluate(() => (document.getElementById('el') as GlassDropNested).log);
  expect(log).toEqual([]);
});

test('dragover on a target that accepts is prevented, so the browser shows a valid target', async () => {
  await mount(NESTED);
  await page.evaluate(() => {
    const w = window as unknown as { __dt?: DataTransfer };
    w.__dt = new DataTransfer();
    w.__dt.setData('text/plain', 'x');
  });
  expect(await fire('#open', 'dragover')).toBe(true);
});

test('entering and leaving nested children fires onEnter and onLeave once', async () => {
  await mount(NESTED);
  await fire('#open', 'dragenter');
  await fire('#child', 'dragenter');
  await fire('#open', 'dragleave');
  await fire('#child', 'dragenter');
  await fire('#child', 'dragleave');
  expect(await page.evaluate(() => (document.getElementById('el') as GlassDropNested).log)).toEqual(['enter']);
  await fire('#open', 'dragleave');
  expect(await page.evaluate(() => (document.getElementById('el') as GlassDropNested).log)).toEqual(['enter', 'leave']);
});

test('keyboard: Space picks up, Tab and Enter drop with the same data and keyboard: true', async () => {
  await mount(DROP);
  await page.locator('[data-source=apple]').focus();
  await page.keyboard.press('Space');
  await announced('apple picked up');
  expect((await state()).active).toBe('apple');
  expect((await state()).events).toContain('start:apple:keyboard');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await announced('apple dropped on any');
  const result = await state();
  expect(result.drops).toEqual([{ target: 'any', types: ['text/plain'], text: 'apple', keyboard: true }]);
  expect(result.events).toContain('end:apple:true:keyboard');
  expect(result.active).toBeNull();
});

test('keyboard: Escape cancels the pick up and announces it', async () => {
  await mount(DROP);
  await page.locator('[data-source=pear]').focus();
  await page.keyboard.press('Enter');
  await announced('pear picked up');
  await page.keyboard.press('Escape');
  await announced('pear cancelled');
  const result = await state();
  expect(result.active).toBeNull();
  expect(result.events).toContain('end:pear:false:keyboard');
  expect(result.drops).toEqual([]);
});

test('keyboard: a target that rejects keeps the pick up, Escape on the target cancels', async () => {
  await mount(DROP);
  await page.locator('[data-source=note]').focus();
  await page.keyboard.press('Space');
  await announced('note picked up');
  await page.keyboard.press('Tab'); // any
  await page.keyboard.press('Tab'); // text, takes only text/plain
  await page.keyboard.press('Enter');
  await announced('text does not take note');
  let result = await state();
  expect(result.active).toBe('note');
  expect(result.drops).toEqual([]);
  await page.keyboard.press('Escape');
  await announced('note cancelled');
  result = await state();
  expect(result.active).toBeNull();
});

test('picking up another source cancels the first', async () => {
  await mount(DROP);
  await page.locator('[data-source=apple]').focus();
  await page.keyboard.press('Space');
  await page.locator('[data-source=pear]').focus();
  await page.keyboard.press('Space');
  const result = await state();
  expect(result.active).toBe('pear');
  expect(result.events).toContain('end:apple:false:keyboard');
});

test('disconnect cancels a pick up', async () => {
  await mount(DROP);
  await page.locator('[data-source=apple]').focus();
  await page.keyboard.press('Space');
  await page.evaluate(() => (document.getElementById('el') as GlassDropTest).dnd.disconnect());
  const result = await state();
  expect(result.active).toBeNull();
  expect(result.events).toContain('end:apple:false:keyboard');
});

test('keyboard: an element that is both source and target takes the drop, it is not picked up instead', async () => {
  await mount(DROP);
  const result = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const first = document.createElement('div');
    const second = document.createElement('div');
    first.tabIndex = 0;
    second.tabIndex = 0;
    document.body.append(first, second);
    const calls: string[] = [];
    for (const [element, name] of [
      [first, 'first'],
      [second, 'second'],
    ] as const) {
      dnd.source(element, { label: () => name, data: () => ({ 'text/plain': name }) });
      dnd.target(element, { label: () => name, onDrop: (data) => calls.push(`${name}<-${data.getData('text/plain')}`) });
    }
    const key = (element: HTMLElement): void => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    };
    key(first);
    key(second);
    const active = dnd.active;
    dnd.disconnect();
    first.remove();
    second.remove();
    return { calls, active };
  });
  expect(result.calls).toEqual(['second<-first']);
  expect(result.active).toBeNull();
});

test('keyboard: the same, with the target registered before the source: the drop does not pick the element up again', async () => {
  await mount(DROP);
  const result = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const first = document.createElement('div');
    const second = document.createElement('div');
    first.tabIndex = 0;
    second.tabIndex = 0;
    document.body.append(first, second);
    const calls: string[] = [];
    for (const [element, name] of [
      [first, 'first'],
      [second, 'second'],
    ] as const) {
      dnd.target(element, { label: () => name, onDrop: (data) => calls.push(`${name}<-${data.getData('text/plain')}`) });
      dnd.source(element, { label: () => name, data: () => ({ 'text/plain': name }) });
    }
    const key = (element: HTMLElement): void => {
      element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    };
    key(first);
    key(second);
    const active = dnd.active;
    dnd.disconnect();
    first.remove();
    second.remove();
    return { calls, active };
  });
  expect(result.calls).toEqual(['second<-first']);
  expect(result.active).toBeNull();
});

test('a drop on a nested target reaches the innermost target only', async () => {
  await mount(DROP);
  const calls = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const outer = document.createElement('div');
    const inner = document.createElement('div');
    outer.append(inner);
    document.body.append(outer);
    const calls: string[] = [];
    dnd.target(outer, { label: () => 'outer', onDrop: () => calls.push('outer') });
    dnd.target(inner, { label: () => 'inner', onDrop: () => calls.push('inner') });
    inner.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
    dnd.disconnect();
    outer.remove();
    return calls;
  });
  expect(calls).toEqual(['inner']);
});

test('only the innermost target under the pointer is active: its dropEffect wins and the outer one leaves and re-enters', async () => {
  await mount(DROP);
  const result = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const outer = document.createElement('div');
    const inner = document.createElement('div');
    outer.append(inner);
    document.body.append(outer);
    const log: string[] = [];
    dnd.target(outer, { label: () => 'outer', dropEffect: 'copy', onEnter: () => log.push('enter:outer'), onLeave: () => log.push('leave:outer'), onDrop: () => {} });
    dnd.target(inner, { label: () => 'inner', dropEffect: 'move', onEnter: () => log.push('enter:inner'), onLeave: () => log.push('leave:inner'), onDrop: () => {} });
    const dt = new DataTransfer();
    // A synthetic transfer refuses drop effects: a plain property records what the targets set.
    Object.defineProperty(dt, 'dropEffect', { value: 'none', writable: true });
    const send = (el: HTMLElement, type: string): DragEvent => {
      const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
      el.dispatchEvent(event);
      return event;
    };
    send(outer, 'dragenter');
    send(inner, 'dragenter');
    send(outer, 'dragleave');
    send(inner, 'dragover');
    const effect = dt.dropEffect;
    send(outer, 'dragenter'); // the pointer comes back to the outer target
    send(inner, 'dragleave');
    dnd.disconnect();
    outer.remove();
    return { log, effect };
  });
  expect(result.effect).toBe('move');
  expect(result.log).toEqual(['enter:outer', 'enter:inner', 'leave:outer', 'enter:outer', 'leave:inner', 'leave:outer']);
});

test('dragend ends the highlight once when the dragleave never came (the child under the pointer was removed)', async () => {
  await mount(DROP);
  const calls = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const source = document.createElement('div');
    const target = document.createElement('div');
    const child = document.createElement('span');
    target.append(child);
    document.body.append(source, target);
    const calls: string[] = [];
    dnd.source(source, { label: () => 's', data: () => ({ 'text/plain': 'x' }) });
    dnd.target(target, { label: () => 't', onEnter: () => calls.push('enter'), onLeave: () => calls.push('leave'), onDrop: () => {} });
    const transfer = new DataTransfer();
    target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    child.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    child.remove(); // no dragleave for the child
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }));
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }));
    // A new drag enters again from a clean state.
    target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    dnd.disconnect();
    source.remove();
    target.remove();
    return calls;
  });
  expect(calls).toEqual(['enter', 'leave', 'enter', 'leave']);
});

test('keyboard: Escape cancels wherever the focus is, and the focus returns to the source', async () => {
  await mount(DROP);
  await page.locator('[data-source=apple]').focus();
  await page.keyboard.press('Space');
  await announced('apple picked up');
  await page.evaluate(() => {
    const away = document.createElement('input');
    away.id = 'away';
    document.body.append(away);
    away.focus();
  });
  await page.keyboard.press('Escape');
  await announced('apple cancelled');
  expect((await state()).active).toBeNull();
  expect(await page.evaluate(() => document.getElementById('el')!.shadowRoot!.activeElement?.getAttribute('data-source'))).toBe('apple');
});

test('keyboard: Escape on a target returns the focus to the source', async () => {
  await mount(DROP);
  await page.locator('[data-source=apple]').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await announced('apple cancelled');
  expect(await page.evaluate(() => document.getElementById('el')!.shadowRoot!.activeElement?.getAttribute('data-source'))).toBe('apple');
});

test('cleanup functions remove the listeners and restore draggable', async () => {
  await mount(DROP);
  const result = await page.evaluate(() => {
    const dnd = new window.glassDnd.DragAndDrop({
      messages: { pickedUp: () => 'a', dropped: () => 'b', cancelled: () => 'c' },
    });
    const source = document.createElement('div');
    source.setAttribute('draggable', 'false');
    const plain = document.createElement('div');
    const target = document.createElement('div');
    document.body.append(source, plain, target);
    const calls: string[] = [];
    const stopSource = dnd.source(source, { label: () => 's', data: () => ({ 'text/plain': 'x' }), onStart: () => calls.push('start') });
    const stopPlain = dnd.source(plain, { label: () => 'p', data: () => ({}) });
    const stopTarget = dnd.target(target, { label: () => 't', onDrop: () => calls.push('drop') });
    const during = { source: source.getAttribute('draggable'), plain: plain.getAttribute('draggable') };
    stopSource();
    stopPlain();
    stopTarget();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: new DataTransfer() }));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
    return { during, after: { source: source.getAttribute('draggable'), plain: plain.getAttribute('draggable') }, calls };
  });
  expect(result.during).toEqual({ source: 'true', plain: 'true' });
  expect(result.after).toEqual({ source: 'false', plain: null });
  expect(result.calls).toEqual([]);
});
