// glass-segmented-control (S24 C2-03): structure, keys (LTR and RTL), tap, drag, form, validity, early values, changing segments,
// states and cleanup. The shared machinery has its own tests in tests/bases/segmented-base.test.ts.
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
      lib: { entry: fileURLToPath(new URL('./segmented-control-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Control = HTMLElement & {
  value: string;
  required: boolean;
  disabled: boolean;
  name: string;
  validity: ValidityState;
  updateComplete: Promise<unknown>;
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
        window.glassSegmentedControl.defineAll();
        await Promise.all([...document.querySelectorAll('glass-segmented-control')].map((e) => (e as Control).updateComplete));
      }
    },
    [markup, defined] as const,
  );
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

const THREE = `<glass-segmented-control id="s" aria-label="View" value="b" style="inline-size: 300px">
  <glass-segment value="a">Day</glass-segment><glass-segment value="b">Week</glass-segment><glass-segment value="c">Month</glass-segment>
</glass-segmented-control>`;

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
    const host = document.getElementById('s') as Control;
    const radios = [...host.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control')];
    return {
      value: host.value,
      radios: radios.map((radio) => ({ value: radio.value, checked: radio.checked, disabled: radio.disabled, label: radio.getAttribute('aria-label') })),
      form: host.closest('form') ? [...new FormData(host.closest('form')!).entries()] : null,
    };
  });

const centres = () =>
  page.evaluate(() =>
    [...document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')].map((label) => {
      const r = label.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );

// The element

test('the tag is defined with the segmented base, the radiogroup role and the name of the host', async () => {
  await mount(THREE);
  const result = await page.evaluate(() => {
    const host = document.getElementById('s') as Control;
    return {
      defined: customElements.get('glass-segmented-control') !== undefined,
      segment: customElements.get('glass-segment') !== undefined,
      surface: customElements.get('glass-surface') !== undefined,
      role: host.shadowRoot!.querySelector('.base')!.getAttribute('role'),
      name: host.shadowRoot!.querySelector('.base')!.getAttribute('aria-label'),
      radios: host.shadowRoot!.querySelectorAll('input[type=radio]').length,
    };
  });
  expect(result).toEqual({ defined: true, segment: true, surface: true, role: 'radiogroup', name: 'View', radios: 3 });
});

test('an icon-only segment is named by its label attribute, a text segment by its text', async () => {
  await mount(`<glass-segmented-control id="s" aria-label="V"><glass-segment value="a" label="Grid"></glass-segment><glass-segment value="b">List</glass-segment></glass-segmented-control>`);
  expect((await info()).radios.map((radio) => radio.label)).toEqual(['Grid', null]);
});

test('the thumb sits over the selected segment and the segments have equal widths', async () => {
  await mount(THREE);
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const labels = [...root.querySelectorAll('label[part=segment]')].map((l) => l.getBoundingClientRect());
    const thumb = root.querySelector('.thumb')!.getBoundingClientRect();
    return { thumb, labels };
  });
  expect(Math.abs(result.thumb.left - result.labels[1]!.left)).toBeLessThan(1);
  expect(Math.abs(result.labels[0]!.width - result.labels[2]!.width)).toBeLessThan(1);
});

// Keys

test('arrow keys move and select, fire input then change once each, and wrap (LTR)', async () => {
  await mount(THREE);
  await record();
  await page.locator('glass-segmented-control input.control').nth(1).focus();
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('a');
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('c');
  await page.keyboard.press('ArrowDown');
  expect((await info()).value).toBe('a');
  expect(await events()).toEqual(['input', 'change', 'input', 'change', 'input', 'change', 'input', 'change']);
});

test('in right-to-left text the left arrow selects the next segment and the right one the previous', async () => {
  await mount(`<div dir="rtl">${THREE}</div>`);
  await page.locator('glass-segmented-control input.control').nth(1).focus();
  await page.keyboard.press('ArrowLeft');
  expect((await info()).value).toBe('c');
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('b');
  // The first segment is at the inline-start (the right side).
  const left = await page.evaluate(() => {
    const labels = [...document.getElementById('s')!.shadowRoot!.querySelectorAll('label[part=segment]')].map((l) => l.getBoundingClientRect().left);
    return labels[0]! > labels[2]!;
  });
  expect(left).toBe(true);
});

test('Home and End do nothing (native radios)', async () => {
  await mount(THREE);
  await page.locator('glass-segmented-control input.control').nth(1).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  expect((await info()).value).toBe('b');
});

test('a disabled segment is skipped by the arrow keys and cannot be tapped', async () => {
  await mount(`<glass-segmented-control id="s" aria-label="V" value="a">
    <glass-segment value="a">A</glass-segment><glass-segment value="b" disabled>B</glass-segment><glass-segment value="c">C</glass-segment>
  </glass-segmented-control>`);
  await page.locator('glass-segmented-control input.control').nth(0).focus();
  await page.keyboard.press('ArrowRight');
  expect((await info()).value).toBe('c');
  await page.locator('glass-segmented-control label').nth(1).click({ force: true });
  expect((await info()).value).toBe('c');
  expect((await info()).radios.map((radio) => radio.disabled)).toEqual([false, true, false]);
});

test('the Tab stop is the checked radio, and the first enabled one while none is checked', async () => {
  await mount(`<button id="before">x</button>${THREE}`);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  const focused = () => page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value);
  expect(await focused()).toBe('b');
  await page.evaluate(() => ((document.getElementById('s') as Control).value = ''));
  await page.evaluate(() => (document.getElementById('s') as Control).updateComplete);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('a');
});

test('with nothing checked Shift+Tab does not land on the last radio: only the first enabled one is a Tab stop', async () => {
  await mount(`<button id="before">x</button>${THREE.replace('value="b"', '')}<button id="after">y</button>`);
  const focused = () => page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value);
  expect((await info()).radios.map((radio) => radio.checked)).toEqual([false, false, false]);
  await page.locator('#after').focus();
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('a');
});

test('a reset clears the invalid ring, and validity follows a value set from code at once', async () => {
  await mount(`<form id="f"><glass-segmented-control id="s" name="v" aria-label="V" required><glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment></glass-segmented-control></form>`);
  const touched = await page.evaluate(() => {
    const host = document.getElementById('s') as Control;
    (document.getElementById('f') as HTMLFormElement).checkValidity();
    return host.matches(':state(invalid)');
  });
  expect(touched).toBe(true);
  expect(
    await page.evaluate(() => {
      (document.getElementById('f') as HTMLFormElement).reset();
      return document.getElementById('s')!.matches(':state(invalid)');
    }),
  ).toBe(false);
  // No `checkValidity()` first: that would render and hide the stale validity.
  const submitted = await page.evaluate(() => {
    const host = document.getElementById('s') as Control;
    const form = document.getElementById('f') as HTMLFormElement;
    let count = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      count++;
    });
    host.value = 'a';
    host.value = '';
    form.requestSubmit();
    return count;
  });
  expect(submitted).toBe(0);
});

test('focus() lands on the checked radio, else the first enabled one; Space then selects that one', async () => {
  await mount(THREE);
  const focused = () => page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value);
  await page.evaluate(() => document.getElementById('s')!.focus());
  expect(await focused()).toBe('b');
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    (document.getElementById('s') as Control).value = '';
  });
  await page.evaluate(() => (document.getElementById('s') as Control).updateComplete);
  await page.evaluate(() => document.querySelectorAll('glass-segment')[0]!.setAttribute('disabled', ''));
  await until(() => (document.getElementById('s')!.shadowRoot!.querySelector('input.control') as HTMLInputElement).disabled);
  await page.evaluate(() => document.getElementById('s')!.focus());
  expect(await focused()).toBe('b');
  await page.keyboard.press('Space');
  expect((await info()).value).toBe('b');
});

test('a selected segment that is disabled keeps the selected look and the control still has an enabled Tab stop', async () => {
  await mount(`<button id="before">x</button><glass-segmented-control id="s" aria-label="V" value="b">
    <glass-segment value="a">A</glass-segment><glass-segment value="b" disabled>B</glass-segment><glass-segment value="c">C</glass-segment>
  </glass-segmented-control>`);
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const radios = [...root.querySelectorAll<HTMLInputElement>('input.control')];
    return {
      value: (document.getElementById('s') as Control).value,
      thumb: root.querySelectorAll('.thumb').length,
      selectedClass: [...root.querySelectorAll('label[part=segment]')].map((label) => label.classList.contains('selected')),
      checkedAndDisabled: radios.filter((radio) => radio.checked && radio.disabled).length,
      tabbable: radios.filter((radio) => !radio.disabled && radio.tabIndex >= 0).length,
    };
  });
  expect(result).toEqual({ value: 'b', thumb: 1, selectedClass: [false, true, false], checkedAndDisabled: 0, tabbable: 1 });
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => (document.getElementById('s')!.shadowRoot!.activeElement as HTMLInputElement | null)?.value)).toBe('a');
});

// Tap and drag

test('a tap fires input then change once and sets the value; the same segment again fires nothing', async () => {
  await mount(THREE);
  await record();
  await page.locator('glass-segmented-control label').nth(2).click();
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  await page.locator('glass-segmented-control label').nth(2).click();
  expect(await events()).toEqual(['input', 'change']);
});

test('the thumb follows the pointer and a release settles on the nearest segment, firing input then change once', async () => {
  await mount(THREE);
  await record();
  const boxes = await centres();
  await page.mouse.move(boxes[1]!.x, boxes[1]!.y);
  await page.mouse.down();
  await until(() => document.getElementById('s')!.shadowRoot!.querySelector('glass-surface') !== null);
  const to = boxes[2]!.x - 10;
  for (let i = 1; i <= 8; i++) await page.mouse.move(boxes[1]!.x + ((to - boxes[1]!.x) * i) / 8, boxes[1]!.y);
  expect(await page.evaluate(() => document.getElementById('s')!.matches(':state(dragging)'))).toBe(true);
  // The thumb is between the second and the third segment now: its centre is near the finger.
  const thumb = await page.evaluate(() => {
    const r = document.getElementById('s')!.shadowRoot!.querySelector('.thumb')!.getBoundingClientRect();
    return r.left + r.width / 2;
  });
  expect(Math.abs(thumb - to)).toBeLessThan(boxes[1]!.x - boxes[0]!.x);
  expect(thumb).toBeGreaterThan(boxes[1]!.x + 20);
  await page.mouse.up();
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
  await until(() => !document.getElementById('s')!.matches(':state(dragging)'));
  expect(await events()).toEqual(['input', 'change']);
});

test('in right-to-left text a drag toward the left settles on the next segment', async () => {
  await mount(`<div dir="rtl">${THREE}</div>`);
  await record();
  const boxes = await centres();
  await page.mouse.move(boxes[1]!.x, boxes[1]!.y);
  await page.mouse.down();
  const to = boxes[2]!.x + 10;
  for (let i = 1; i <= 8; i++) await page.mouse.move(boxes[1]!.x + ((to - boxes[1]!.x) * i) / 8, boxes[1]!.y);
  await page.mouse.up();
  expect((await info()).value).toBe('c');
  expect(await events()).toEqual(['input', 'change']);
});

const FIVE = `<glass-segmented-control id="s" aria-label="View" value="a" style="inline-size: 500px">
  <glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment><glass-segment value="c">C</glass-segment><glass-segment value="d">D</glass-segment><glass-segment value="e">E</glass-segment>
</glass-segmented-control>`;

test('a fast drag from the first to the fourth segment settles past the thumb, not past where the drag started', async () => {
  await mount(FIVE);
  const boxes = await centres();
  await page.mouse.move(boxes[0]!.x, boxes[0]!.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(boxes[0]!.x + ((boxes[3]!.x - boxes[0]!.x) * i) / 6, boxes[0]!.y);
  await page.mouse.up();
  expect(['d', 'e']).toContain((await info()).value);
});

test('a fast drag from the third segment to the last and a small flick back settles on the fourth, not the second', async () => {
  await mount(FIVE.replace('value="a"', 'value="c"'));
  const boxes = await centres();
  const cell = boxes[1]!.x - boxes[0]!.x;
  await page.mouse.move(boxes[2]!.x, boxes[2]!.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(boxes[2]!.x + ((boxes[4]!.x - boxes[2]!.x) * i) / 6, boxes[2]!.y);
  for (let i = 1; i <= 4; i++) await page.mouse.move(boxes[4]!.x - cell * 0.1 * i, boxes[4]!.y);
  await page.mouse.up();
  expect(['d', 'e']).toContain((await info()).value);
});

test('restoring no saved state (null) selects nothing, like the rating', async () => {
  await mount(`<form>${THREE.replace('id="s"', 'id="s" name="v"')}</form>`);
  await page.evaluate(() => (document.getElementById('s') as Control).formStateRestoreCallback(null, 'restore'));
  const state = await info();
  expect(state.value).toBe('');
  expect(state.form).toEqual([]);
});

test('Shift+Arrow moves and wraps like the plain arrow, and follows right-to-left text', async () => {
  await mount(`<div dir="rtl">${THREE.replace('value="b"', 'value="c"')}</div>`);
  await page.locator('glass-segmented-control input.control').nth(2).focus();
  // RTL: Shift+Left is the next segment, and it wraps from the last to the first.
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await info()).value).toBe('a');
  await page.keyboard.press('Shift+ArrowRight');
  expect((await info()).value).toBe('c');
});

test('the control keeps its width when another segment is selected (the bold label is reserved)', async () => {
  await mount(`<glass-segmented-control id="s" aria-label="View" value="c" style="inline-size: max-content">
    <glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment><glass-segment value="c">Monthly overview</glass-segment>
  </glass-segmented-control>`);
  const width = () => page.evaluate(() => document.getElementById('s')!.getBoundingClientRect().width);
  const selected = await width();
  await page.evaluate(() => ((document.getElementById('s') as Control).value = 'a'));
  await page.evaluate(() => (document.getElementById('s') as Control).updateComplete);
  expect(await width()).toBe(selected);
  // The hidden copy is not exposed.
  expect(await page.evaluate(() => document.getElementById('s')!.shadowRoot!.querySelector('.sizer')!.getAttribute('aria-hidden'))).toBe('true');
});

test('a drag that ends on the same segment fires nothing, and gestures="off" turns the drag off', async () => {
  await mount(THREE);
  await record();
  const box = (await centres())[1]!;
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  // Slow moves and a pause before the release: a quick 16 px nudge (WebKit delivers the moves within a few ms) is a fling.
  for (let i = 1; i <= 4; i++) {
    await page.mouse.move(box.x + i * 4, box.y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(150);
  await page.mouse.up();
  expect(await events()).toEqual([]);
  await page.evaluate(() => document.getElementById('s')!.setAttribute('gestures', 'off'));
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + i * 12, box.y);
  expect(await page.evaluate(() => document.getElementById('s')!.matches(':state(dragging)'))).toBe(false);
  await page.mouse.up();
  expect((await info()).value).toBe('b');
});

// Form

test('submit holds the selected value, nothing while none is selected; reset goes back to the default; restore sets the value', async () => {
  await mount(`<form>${THREE.replace('id="s"', 'id="s" name="view"')}</form>`);
  expect((await info()).form).toEqual([['view', 'b']]);
  await page.locator('glass-segmented-control label').nth(0).click();
  expect((await info()).form).toEqual([['view', 'a']]);
  await page.evaluate(() => (document.getElementById('s')!.closest('form') as HTMLFormElement).reset());
  expect((await info()).value).toBe('b');
  expect((await info()).form).toEqual([['view', 'b']]);
  await page.evaluate(() => (document.getElementById('s') as Control).formStateRestoreCallback('c', 'restore'));
  expect((await info()).form).toEqual([['view', 'c']]);
  expect((await info()).radios.map((radio) => radio.checked)).toEqual([false, false, true]);
  await page.evaluate(() => ((document.getElementById('s') as Control).value = 'zzz'));
  expect((await info()).form).toEqual([]);
});

test('a segment without a value attribute submits its index', async () => {
  await mount(`<form><glass-segmented-control id="s" name="n" aria-label="V" value="1"><glass-segment>A</glass-segment><glass-segment>B</glass-segment></glass-segmented-control></form>`);
  expect((await info()).form).toEqual([['n', '1']]);
});

test('required with no selection is invalid; a selection makes it valid; a reset makes it invalid again', async () => {
  await mount(`<form id="f"><glass-segmented-control id="s" name="v" aria-label="V" required><glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment></glass-segmented-control></form>`);
  const state = () => page.evaluate(() => ({ valid: (document.getElementById('s') as Control).checkValidity(), missing: (document.getElementById('s') as Control).validity.valueMissing }));
  expect(await state()).toEqual({ valid: false, missing: true });
  await page.locator('glass-segmented-control label').nth(1).click();
  expect(await state()).toEqual({ valid: true, missing: false });
  await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
  expect(await state()).toEqual({ valid: false, missing: true });
});

test('setCustomValidity makes the control invalid, shows the invalid look and an empty message clears it', async () => {
  await mount(`<form><glass-segmented-control id="s" aria-label="V" value="a"><glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment></glass-segmented-control></form>`);
  const look = () =>
    page.evaluate(() => {
      const host = document.getElementById('s') as Control;
      return { valid: host.validity.valid, invalid: host.matches(':state(invalid)'), ring: getComputedStyle(host.shadowRoot!.querySelector('.base')!).boxShadow };
    });
  const red = await page.evaluate(() => {
    const probe = document.createElement('span');
    // The token is read where the control reads it: inside its track.
    probe.style.color = 'var(--glass-color-red)';
    document.getElementById('s')!.shadowRoot!.querySelector('.base')!.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  const before = await look();
  expect(before.invalid).toBe(false);
  expect(before.ring).not.toContain(red);
  // A check that fails shows the look (the invalid event touches the control).
  await page.evaluate(() => (document.getElementById('s') as Control).setCustomValidity('Pick another'));
  await page.evaluate(() => (document.getElementById('s') as Control).checkValidity());
  const bad = await look();
  expect(bad.valid).toBe(false);
  expect(bad.invalid).toBe(true);
  expect(bad.ring).toContain(red);
  // Touched now: a selection keeps the message and the look; clearing the message clears the look at once.
  await page.locator('glass-segmented-control label').nth(1).click();
  expect((await look()).invalid).toBe(true);
  await page.evaluate(() => (document.getElementById('s') as Control).setCustomValidity(''));
  const good = await look();
  expect(good.valid).toBe(true);
  expect(good.invalid).toBe(false);
  expect(good.ring).not.toContain(red);
  await page.evaluate(() => (document.getElementById('s') as Control).setCustomValidity('Again'));
  expect((await look()).invalid).toBe(true);
});

test('a disabled control leaves the form data, disables every radio and ignores a tap', async () => {
  await mount(`<form>${THREE.replace('id="s"', 'id="s" name="view" disabled')}</form>`);
  const result = await info();
  expect(result.form).toEqual([]);
  expect(result.radios.every((radio) => radio.disabled)).toBe(true);
  await page.locator('glass-segmented-control label').nth(2).click({ force: true });
  expect((await info()).value).toBe('b');
});

// Early values and changing segments

test('a value set before the tag is defined, and before the first render, is kept', async () => {
  await mount(THREE.replace(' value="b"', ''), false);
  await page.evaluate(() => {
    (document.getElementById('s') as Control).value = 'c';
  });
  await page.evaluate(async () => {
    window.glassSegmentedControl.defineAll();
    await (document.getElementById('s') as Control).updateComplete;
  });
  const result = await info();
  expect(result.value).toBe('c');
  expect(result.radios.map((radio) => radio.checked)).toEqual([false, false, true]);
});

test('segments added, removed, hidden and disabled update the radios', async () => {
  await mount(THREE);
  const radios = () =>
    page.evaluate(() => [...document.getElementById('s')!.shadowRoot!.querySelectorAll<HTMLInputElement>('input.control')].map((r) => `${r.value}${r.checked ? '*' : ''}${r.disabled ? '!' : ''}`));
  expect(await radios()).toEqual(['a', 'b*', 'c']);
  await page.evaluate(() => document.querySelectorAll('glass-segment')[0]!.setAttribute('hidden', ''));
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  expect(await radios()).toEqual(['b*', 'c']);
  await page.evaluate(() => document.querySelectorAll('glass-segment')[2]!.setAttribute('disabled', ''));
  await until(() => (document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control')[1] as HTMLInputElement).disabled);
  expect(await radios()).toEqual(['b*', 'c!']);
  await page.evaluate(() => {
    const segment = document.createElement('glass-segment');
    segment.setAttribute('value', 'd');
    segment.textContent = 'Year';
    document.getElementById('s')!.append(segment);
  });
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 3);
  expect(await radios()).toEqual(['b*', 'c!', 'd']);
  await page.evaluate(() => document.querySelectorAll('glass-segment')[1]!.remove());
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  // The selected segment is gone: the value stays, nothing is selected, and the Tab stop is the first enabled radio.
  expect(await radios()).toEqual(['c!', 'd']);
  expect((await info()).value).toBe('b');
  const stop = await page.evaluate(() => (document.getElementById('s') as Control & { nativeControl: HTMLInputElement }).nativeControl.value);
  expect(stop).toBe('d');
});

test('removing the label, value and hidden attributes of the segments does not throw', async () => {
  await mount(`<glass-segmented-control id="s" aria-label="V"><glass-segment value="a" label="One" hidden>1</glass-segment><glass-segment value="b" label="Two">2</glass-segment></glass-segmented-control>`);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(() => {
    for (const segment of document.querySelectorAll('glass-segment')) for (const name of ['label', 'value', 'hidden']) segment.removeAttribute(name);
    for (const name of ['aria-label', 'value', 'name']) document.getElementById('s')!.removeAttribute(name);
  });
  await page.evaluate(() => (document.getElementById('s') as Control).updateComplete);
  await until(() => document.getElementById('s')!.shadowRoot!.querySelectorAll('input.control').length === 2);
  expect((await info()).radios.map((radio) => radio.value)).toEqual(['0', '1']);
  expect(errors).toEqual([]);
});

// States

test('the 44 pt hit area on a coarse pointer is centred on the segment and does not grow the control', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(THREE.replace('id="s"', 'id="s" platform="ios"'));
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const radio = root.querySelector('input.control')!.getBoundingClientRect();
    const label = root.querySelector('label[part=segment]')!.getBoundingClientRect();
    const base = root.querySelector('.base')!.getBoundingClientRect();
    return { radio, label, base, coarse: matchMedia('(pointer: coarse)').matches };
  });
  expect(result.coarse).toBe(true);
  expect(result.radio.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(result.radio.top + result.radio.height / 2 - (result.label.top + result.label.height / 2))).toBeLessThan(1);
  expect(result.base.height).toBeLessThan(44);
});

test('the height grows with the text (a minimum, not a fixed height)', async () => {
  await mount(THREE);
  const heights = await page.evaluate(() => {
    const host = document.getElementById('s') as Control;
    const before = host.getBoundingClientRect().height;
    // Text scaling: a much bigger text size and line height (the tokens the control reads).
    host.style.setProperty('--glass-size-segmented-text', '40px');
    host.style.setProperty('--glass-size-segmented-line-height', '60px');
    return { before, after: host.getBoundingClientRect().height, min: getComputedStyle(host.shadowRoot!.querySelector('.base')!).minBlockSize };
  });
  expect(heights.min).not.toBe('0px');
  expect(heights.min).not.toBe('auto');
  // A fixed block size would keep it at `before`: it must grow by the extra line height (60 - 18, less the minimum's slack).
  expect(heights.after).toBeGreaterThan(heights.before + 20);
});

test('Increase Contrast draws a border on the track and the thumb', async () => {
  await mount(THREE);
  const read = () =>
    page.evaluate(() => {
      const host = document.getElementById('s') as Control;
      const root = host.shadowRoot!;
      return { state: host.matches(':state(more-contrast)'), track: getComputedStyle(root.querySelector('.base')!).boxShadow, thumb: getComputedStyle(root.querySelector('.fill')!).borderTopWidth };
    });
  const before = await read();
  expect(before.state).toBe(false);
  expect(before.thumb).toBe('0px');
  await page.evaluate(() => window.glassSegmentedControl.configure({ contrast: 'more' }));
  await until(() => document.getElementById('s')!.matches(':state(more-contrast)'));
  const after = await read();
  expect(after.track).not.toBe(before.track);
  expect(after.thumb).not.toBe('0px');
});

test('forced colours: selected, unselected, disabled and selected-disabled look different and the focus is an outline', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(`<glass-segmented-control id="s" aria-label="V" value="a" style="inline-size: 300px">
    <glass-segment value="a">A</glass-segment><glass-segment value="b">B</glass-segment><glass-segment value="c" disabled>C</glass-segment>
  </glass-segmented-control>`);
  const read = () =>
    page.evaluate(() => {
      const root = document.getElementById('s')!.shadowRoot!;
      const labels = [...root.querySelectorAll<HTMLElement>('label[part=segment]')];
      const color = (el: Element) => getComputedStyle(el).color;
      return {
        selected: color(labels[0]!),
        unselected: color(labels[1]!),
        disabled: color(labels[2]!),
        fill: getComputedStyle(root.querySelector('.fill')!).backgroundColor,
        track: getComputedStyle(root.querySelector('.base')!).backgroundColor,
      };
    });
  const colours = await read();
  expect(colours.selected).not.toBe(colours.unselected);
  expect(colours.disabled).not.toBe(colours.unselected);
  expect(colours.disabled).not.toBe(colours.selected);
  expect(colours.fill).not.toBe(colours.track);
  await page.locator('glass-segmented-control input.control').nth(0).focus();
  await page.keyboard.press('ArrowRight');
  const outline = await page.evaluate(() => {
    const radio = document.getElementById('s')!.shadowRoot!.querySelector<HTMLInputElement>('input.control:focus-visible')!;
    const style = getComputedStyle(radio);
    return { width: style.outlineWidth, style: style.outlineStyle };
  });
  expect(outline.style).not.toBe('none');
  expect(outline.width).not.toBe('0px');
  // Selected and disabled together: the thumb and the text differ from a selected enabled segment.
  await page.evaluate(() => ((document.getElementById('s') as Control).value = 'c'));
  await page.evaluate(() => (document.getElementById('s') as Control).updateComplete);
  const both = await read();
  expect(both.fill).not.toBe(colours.fill);
});

test('forced colours with the Apple focus ring: the focus is still a system-colour outline, and the accent shadow is gone', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(THREE);
  await page.evaluate(() => window.glassSegmentedControl.configure({ focusRing: 'apple' }));
  await until(() => document.getElementById('s')!.matches(':state(focus-ring-apple)'));
  await page.locator('glass-segmented-control input.control').nth(1).focus();
  await page.keyboard.press('ArrowRight');
  const result = await page.evaluate(() => {
    const root = document.getElementById('s')!.shadowRoot!;
    const radio = root.querySelector<HTMLInputElement>('input.control:focus-visible')!;
    const style = getComputedStyle(radio);
    const segment = getComputedStyle(radio.parentElement!);
    return { width: style.outlineWidth, style: style.outlineStyle, colour: style.outlineColor, shadow: segment.boxShadow };
  });
  expect(result.style).toBe('solid');
  expect(result.width).not.toBe('0px');
  // CanvasText under forced colours with the default scheme is black; the accent is never an outline colour here.
  expect(result.colour).toBe('rgb(0, 0, 0)');
  expect(result.shadow).toBe('none');
});

test('axe finds nothing on a labelled control with text and icon-only segments', async () => {
  await mount(`<glass-segmented-control id="s" aria-label="View" value="a" style="inline-size: 300px"><glass-segment value="a">Day</glass-segment><glass-segment value="b" label="Grid">G</glass-segment></glass-segmented-control>`);
  const results = await new AxeBuilder({ page }).include('glass-segmented-control').disableRules(['color-contrast']).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
});

// Cleanup

test('a control removed in the middle of a drag leaves nothing dragging, and nothing reacts after disconnect', async () => {
  await mount(THREE);
  const box = (await centres())[1]!;
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(box.x + i * 10, box.y);
  const result = await page.evaluate(async () => {
    const host = document.getElementById('s') as Control;
    host.remove();
    const dragging = host.matches(':state(dragging)');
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
