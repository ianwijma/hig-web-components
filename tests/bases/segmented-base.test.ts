// GlassSegmentedBase through a throwaway subclass (S24): radios in the shadow root with manual slot assignment, form association,
// keys, the thumb and its drag, states and cleanup. The real control has its own tests.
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
      lib: { entry: fileURLToPath(new URL('./segmented-base-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
type Segmented = Updatable & {
  value: string;
  required: boolean;
  disabled: boolean;
  validity: ValidityState;
  requestUpdate(...args: unknown[]): void;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formResetCallback(): void;
  formStateRestoreCallback(state: string | null, mode: 'restore' | 'autocomplete'): void;
};

/** Puts markup in the page. `defined: false` leaves the tag undefined, to test what happens before the upgrade. */
async function mount(markup: string, defined = true) {
  await page.evaluate(
    async ([m, def]) => {
      document.body.innerHTML = m as string;
      if (def) {
        window.glassSegmentedBase.defineAll();
        await Promise.all([...document.querySelectorAll('glass-test-segmented')].map((e) => (e as Updatable).updateComplete));
      }
    },
    [markup, defined] as const,
  );
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const THREE = `<glass-test-segmented id="s" aria-label="View" value="b" style="inline-size: 300px">
  <glass-segment value="a">Day</glass-segment><glass-segment value="b">Week</glass-segment><glass-segment value="c">Month</glass-segment>
</glass-test-segmented>`;

/** Records the `input` and `change` events of the host, in order. */
const record = () =>
  page.evaluate(() => {
    const w = window as unknown as { events: string[] };
    w.events = [];
    const host = document.getElementById('s')!;
    for (const type of ['input', 'change']) host.addEventListener(type, () => w.events.push(type));
  });

const events = () => page.evaluate(() => (window as unknown as { events: string[] }).events);

const info = () =>
  page.evaluate(() => {
    const host = document.getElementById('s') as Segmented;
    const radios = [...host.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control')];
    return {
      value: host.value,
      radios: radios.map((radio) => ({ value: radio.value, checked: radio.checked, disabled: radio.disabled, label: radio.getAttribute('aria-label') })),
      form: host.closest('form') ? [...new FormData(host.closest('form')!).entries()] : null,
    };
  });

// Structure

test('renders one radio per visible segment, in one label each, with the segment assigned by hand', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="View" value="b">
    <glass-segment value="a">Day</glass-segment><glass-segment value="b">Week</glass-segment>
    <glass-segment hidden>Hidden</glass-segment><glass-segment label="Grid">G</glass-segment>
  </glass-test-segmented>`);
  const result = await page.evaluate(() => {
    const host = document.getElementById('s') as Segmented;
    const root = host.shadowRoot!;
    const base = root.querySelector('.base')!;
    const labels = [...root.querySelectorAll('label[part=segment]')];
    return {
      role: base.getAttribute('role'),
      name: base.getAttribute('aria-label'),
      manual: root.querySelector('slot')!.assignedNodes().length,
      count: labels.length,
      assigned: labels.map((label) => (label.querySelector('slot')!.assignedNodes()[0] as HTMLElement).textContent),
      names: [...root.querySelectorAll('input.control')].map((radio) => radio.getAttribute('name')),
      types: [...root.querySelectorAll('input.control')].map((radio) => (radio as HTMLInputElement).type),
      keys: [...root.querySelectorAll<HTMLInputElement>('input.control')].map((radio) => radio.value),
      label: root.querySelector('input.control:last-of-type')?.getAttribute('aria-label'),
    };
  });
  expect(result.role).toBe('radiogroup');
  expect(result.name).toBe('View');
  expect(result.count).toBe(3);
  expect(result.assigned).toEqual(['Day', 'Week', 'G']);
  expect(new Set(result.names).size).toBe(1);
  expect(result.types).toEqual(['radio', 'radio', 'radio']);
  // The key of a segment without `value` is its index among all segment children (the hidden one counts).
  expect(result.keys).toEqual(['a', 'b', '3']);
});

test('the radio of an icon-only segment is named by its label attribute', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="View"><glass-segment value="a" label="Grid"></glass-segment><glass-segment value="b">List</glass-segment></glass-test-segmented>`);
  const radios = (await info()).radios;
  expect(radios.map((radio) => radio.label)).toEqual(['Grid', null]);
});

test('only the selected segment has a thumb, and none selected draws none', async () => {
  await mount(THREE);
  const thumb = () => page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('.thumb').length);
  expect(await thumb()).toBe(1);
  await page.evaluate(() => ((document.getElementById('s') as Segmented).value = 'nothing'));
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('.thumb').length === 0);
  expect((await info()).radios.every((radio) => !radio.checked)).toBe(true);
});

test('the thumb covers the selected segment', async () => {
  await mount(THREE);
  const boxes = () =>
    page.evaluate(() => {
      const root = document.getElementById('s')!.shadowRoot!;
      const rect = (el: Element) => el.getBoundingClientRect();
      const labels = [...root.querySelectorAll('label[part=segment]')].map(rect);
      const thumb = rect(root.querySelector('.thumb')!);
      return { thumb: { left: thumb.left, width: thumb.width }, labels: labels.map((r) => ({ left: r.left, width: r.width })) };
    });
  const result = await boxes();
  expect(Math.abs(result.thumb.left - result.labels[1]!.left)).toBeLessThan(1);
  expect(Math.abs(result.thumb.width - result.labels[1]!.width)).toBeLessThan(1);
  // Equal widths.
  expect(Math.abs(result.labels[0]!.width - result.labels[2]!.width)).toBeLessThan(1);
});

// Keys and clicks

test('arrow keys move the selection and fire input then change once each (LTR)', async () => {
  await mount(THREE);
  await record();
  await page.locator('glass-test-segmented input.control').nth(1).focus();
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('b');
});

test('in right-to-left text the left arrow selects the next segment', async () => {
  await mount(`<div dir="rtl">${THREE}</div>`);
  await page.locator('glass-test-segmented input.control').nth(1).focus();
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('c');
});

test('a disabled segment is skipped by the arrow keys and cannot be clicked', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="V" value="a">
    <glass-segment value="a">A</glass-segment><glass-segment value="b" disabled>B</glass-segment><glass-segment value="c">C</glass-segment>
  </glass-test-segmented>`);
  await page.locator('glass-test-segmented input.control').nth(0).focus();
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('c');
  await page.locator('glass-test-segmented label').nth(1).click({ force: true });
  expect((await info()).value).toBe('c');
  expect((await info()).radios.map((radio) => radio.disabled)).toEqual([false, true, false]);
});

test('a tap fires input then change once and sets the value', async () => {
  await mount(THREE);
  await record();
  await page.locator('glass-test-segmented label').nth(2).click();
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  // The same segment again: nothing.
  await page.locator('glass-test-segmented label').nth(2).click();
  expect(await events()).toEqual(['input', 'change']);
});

test('the Tab stop is the checked radio', async () => {
  await mount(`<button id="before">x</button>${THREE}`);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value);
  expect(focused).toBe('b');
});

const activeValue = () => page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value ?? null);

test('focus() on the host lands on the checked radio, and Space there keeps the selection', async () => {
  await mount(THREE);
  await record();
  await page.evaluate(() => document.getElementById('s')!.focus());
  expect(await activeValue()).toBe('b');
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('b');
  expect(await events()).toEqual([]);
});

test('focus() on the host lands on the first enabled radio while none is checked or the checked one is disabled', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="V" value="zzz">
    <glass-segment value="a" disabled>A</glass-segment><glass-segment value="b">B</glass-segment><glass-segment value="c">C</glass-segment>
  </glass-test-segmented>`);
  await page.evaluate(() => document.getElementById('s')!.focus());
  expect(await activeValue()).toBe('b');
  await page.evaluate(() => ((document.getElementById('s') as Segmented).value = 'a'));
  await page.evaluate(() => (document.getElementById('s') as Segmented).updateComplete);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.evaluate(() => document.getElementById('s')!.focus());
  expect(await activeValue()).toBe('b');
});

test('a selected segment that is disabled keeps the value and the thumb, and an enabled radio is the Tab stop', async () => {
  await mount(`<button id="before">x</button><glass-test-segmented id="s" aria-label="V" value="b" required style="inline-size: 300px">
    <glass-segment value="a">A</glass-segment><glass-segment value="b" disabled>B</glass-segment><glass-segment value="c">C</glass-segment>
  </glass-test-segmented>`);
  const result = await page.evaluate(() => {
    const host = document.getElementById('s') as Segmented;
    const root = host.shadowRoot!;
    return {
      value: host.value,
      checked: [...root.querySelectorAll<HTMLInputElement>('input.control')].filter((radio) => radio.checked).length,
      thumb: root.querySelectorAll('.thumb').length,
      selectedLabel: [...root.querySelectorAll('label[part=segment]')].map((label) => label.classList.contains('selected')),
      state: host.matches(':state(selected-disabled)'),
      valid: host.checkValidity(),
    };
  });
  expect(result.value).toBe('b');
  expect(result.thumb).toBe(1);
  expect(result.selectedLabel).toEqual([false, true, false]);
  expect(result.state).toBe(true);
  // No checked radio is left for the browser to skip the group over (WebKit does), and the disabled selection does not make `required` fail.
  expect(result.checked).toBe(0);
  expect(result.valid).toBe(true);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  const stop = await activeValue();
  expect(stop).not.toBeNull();
  expect(['a', 'c']).toContain(stop!);
});

// Drag

test('a drag of the thumb settles on the nearest segment and fires input then change once', async () => {
  await mount(THREE);
  await record();
  const boxes = await page.evaluate(() =>
    [...document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')].map((label) => {
      const r = label.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  await page.mouse.move(boxes[1]!.x, boxes[1]!.y);
  await page.mouse.down();
  // Lens while pressed.
  await until(() => document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') !== null);
  const to = boxes[2]!.x - 10;
  for (let i = 1; i <= 8; i++) await page.mouse.move(boxes[1]!.x + ((to - boxes[1]!.x) * i) / 8, boxes[1]!.y);
  expect(await page.evaluate(() => document.getElementById('s')!.matches(':state(dragging)'))).toBe(true);
  await page.mouse.up();
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  // The click after the drag is swallowed: still one pair.
  await until(() => !document.getElementById('s')!.matches(':state(dragging)'));
  expect(await events()).toEqual(['input', 'change']);
  // The lens goes when the thumb is back at rest size.
  await until(() => document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') === null);
});

test('a drag that ends on the same segment fires nothing', async () => {
  await mount(THREE);
  await record();
  const box = await page.evaluate(() => {
    const r = document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')[1]!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  // Slow moves and a pause before the release: a quick 16 px nudge (WebKit delivers the moves within a few ms) is a fling.
  for (let i = 1; i <= 4; i++) {
    await page.mouse.move(box.x + i * 4, box.y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(150);
  await page.mouse.up();
  expect((await info()).value).toBe('b');
  expect(await events()).toEqual([]);
});

test('gestures off: no drag, and a tap still selects', async () => {
  await mount(THREE.replace('id="s"', 'id="s" gestures="off"'));
  const boxes = await page.evaluate(() =>
    [...document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')].map((label) => {
      const r = label.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );
  await page.mouse.move(boxes[1]!.x, boxes[1]!.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(boxes[1]!.x + i * 12, boxes[1]!.y);
  expect(await page.evaluate(() => document.getElementById('s')!.matches(':state(dragging)'))).toBe(false);
  await page.mouse.up();
  // A drag to the third segment would have selected it.
  expect((await info()).value).toBe('b');
  await page.locator('glass-test-segmented label').nth(2).click();
  expect((await info()).value).toBe('c');
});

// Form

test('submit holds the selected value, nothing while none is selected; reset goes back to the default; restore sets the value', async () => {
  await mount(`<form>${THREE.replace('id="s"', 'id="s" name="view"')}</form>`);
  expect((await info()).form).toEqual([['view', 'b']]);
  await page.locator('glass-test-segmented label').nth(0).click();
  expect((await info()).form).toEqual([['view', 'a']]);
  await page.evaluate(() => (document.getElementById('s') as Segmented).formResetCallback());
  expect((await info()).value).toBe('b');
  expect((await info()).form).toEqual([['view', 'b']]);
  await page.evaluate(() => (document.getElementById('s') as Segmented).formStateRestoreCallback('c', 'restore'));
  expect((await info()).form).toEqual([['view', 'c']]);
  await page.evaluate(() => ((document.getElementById('s') as Segmented).value = 'zzz'));
  expect((await info()).form).toEqual([]);
  // The radios keep the value of their segments, whatever `value` says.
  expect((await info()).radios.map((radio) => radio.value)).toEqual(['a', 'b', 'c']);
});

test('required with no selection is invalid; a selection makes it valid; the real form reset works', async () => {
  await mount(`<form id="f"><glass-test-segmented id="s" name="v" aria-label="V" required><glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment></glass-test-segmented></form>`);
  const state = () => page.evaluate(() => ({ valid: (document.getElementById('s') as Segmented).checkValidity(), missing: (document.getElementById('s') as Segmented).validity.valueMissing }));
  expect(await state()).toEqual({ valid: false, missing: true });
  await page.locator('glass-test-segmented label').nth(1).click();
  expect(await state()).toEqual({ valid: true, missing: false });
  await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
  expect(await state()).toEqual({ valid: false, missing: true });
  expect((await info()).radios.every((radio) => !radio.checked)).toBe(true);
});

test('setCustomValidity makes the control invalid and an empty message clears it', async () => {
  await mount(`<form><glass-test-segmented id="s" aria-label="V" value="a"><glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment></glass-test-segmented></form>`);
  const valid = () => page.evaluate(() => (document.getElementById('s') as Segmented).checkValidity());
  expect(await valid()).toBe(true);
  await page.evaluate(() => (document.getElementById('s') as Segmented).setCustomValidity('Pick another'));
  expect(await valid()).toBe(false);
  // Still invalid after the selection moved to another radio.
  await page.locator('glass-test-segmented label').nth(1).click();
  expect(await valid()).toBe(false);
  await page.evaluate(() => (document.getElementById('s') as Segmented).setCustomValidity(''));
  expect(await valid()).toBe(true);
});

test('a disabled control leaves the form data and disables every radio', async () => {
  await mount(`<form>${THREE.replace('id="s"', 'id="s" name="view" disabled')}</form>`);
  const result = await info();
  expect(result.form).toEqual([]);
  expect(result.radios.every((radio) => radio.disabled)).toBe(true);
});

// Early values and changing segments

test('a value set before the tag is defined, and before the first render, is kept', async () => {
  await mount(THREE.replace(' value="b"', ''), false);
  await page.evaluate(() => {
    (document.getElementById('s') as Segmented).value = 'c';
  });
  await page.evaluate(async () => {
    window.glassSegmentedBase.defineAll();
    await (document.getElementById('s') as Segmented).updateComplete;
  });
  const result = await info();
  expect(result.value).toBe('c');
  expect(result.radios.map((radio) => radio.checked)).toEqual([false, false, true]);
});

test('a value that matches no segment yet selects it when the segment arrives', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="V" value="late"><glass-segment value="a">A</glass-segment></glass-test-segmented>`);
  expect((await info()).radios.map((radio) => radio.checked)).toEqual([false]);
  await page.evaluate(() => {
    const segment = document.createElement('glass-segment');
    segment.setAttribute('value', 'late');
    segment.textContent = 'Late';
    document.getElementById('s')!.append(segment);
  });
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  await until(() => (document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control')[1] as HTMLInputElement).checked);
});

test('segments added, removed, hidden and disabled update the radios and the Tab stop', async () => {
  await mount(`<button id="before">x</button>${THREE}`);
  const radios = () => page.evaluate(() => [...document.getElementById('s')!.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control')].map((r) => `${r.value}${r.checked ? '*' : ''}${r.disabled ? '!' : ''}`));
  /** Tab from the button before the control: the value of the radio that takes the focus. */
  const tabStop = async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    return activeValue();
  };
  expect(await radios()).toEqual(['a', 'b*', 'c']);
  expect(await tabStop()).toBe('b');
  await page.evaluate(() => document.querySelectorAll('glass-segment')[0]!.setAttribute('hidden', ''));
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  expect(await radios()).toEqual(['b*', 'c']);
  expect(await tabStop()).toBe('b');
  await page.evaluate(() => document.querySelectorAll('glass-segment')[2]!.setAttribute('disabled', ''));
  await until(() => (document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control')[1] as HTMLInputElement).disabled);
  expect(await radios()).toEqual(['b*', 'c!']);
  expect(await tabStop()).toBe('b');
  await page.evaluate(() => document.querySelectorAll('glass-segment')[1]!.remove());
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 1);
  expect(await radios()).toEqual(['c!']);
  // The selected segment is gone: the value stays, nothing is selected and the form has nothing.
  expect((await info()).value).toBe('b');
});

test('removing the label, value and hidden attributes does not throw', async () => {
  await mount(`<glass-test-segmented id="s" aria-label="V"><glass-segment value="a" label="One" hidden>1</glass-segment><glass-segment value="b" label="Two">2</glass-segment></glass-test-segmented>`);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(() => {
    for (const segment of document.querySelectorAll('glass-segment')) for (const name of ['label', 'value', 'hidden']) segment.removeAttribute(name);
    document.getElementById('s')!.removeAttribute('aria-label');
    document.getElementById('s')!.removeAttribute('value');
  });
  await page.evaluate(() => (document.getElementById('s') as Segmented).updateComplete);
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  expect((await info()).radios.map((radio) => radio.value)).toEqual(['0', '1']);
  expect(errors).toEqual([]);
});

// Cleanup

test('a control removed in the middle of a drag leaves nothing dragging, and no observer reacts after disconnect', async () => {
  await mount(THREE);
  const box = await page.evaluate(() => {
    const r = document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')[1]!.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(box.x + i * 10, box.y);
  const result = await page.evaluate(async () => {
    const host = document.getElementById('s') as Segmented;
    host.remove();
    const dragging = host.matches(':state(dragging)');
    // A child change on the detached host must not draw again.
    let updates = 0;
    const original = host.requestUpdate.bind(host);
    host.requestUpdate = (...args: Parameters<typeof original>) => {
      updates++;
      return original(...args);
    };
    host.append(document.createElement('glass-segment'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { dragging, updates };
  });
  await page.mouse.up();
  expect(result.dragging).toBe(false);
  expect(result.updates).toBe(0);
});
