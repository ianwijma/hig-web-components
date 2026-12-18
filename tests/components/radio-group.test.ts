// glass-radio-group (S07 C1-09): fieldset and legend, passing name / disabled / required, value, roving arrows (LTR and RTL), form.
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
      lib: { entry: fileURLToPath(new URL('./radio-group-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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

type Radio = HTMLElement & {
  checked: boolean;
  required: boolean;
  disabled: boolean;
  name: string;
  value: string;
  updateComplete: Promise<unknown>;
  validity: ValidityState;
};
type Group = HTMLElement & { value: string; name: string; disabled: boolean; required: boolean; orientation: string; updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassRadioGroup.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-radio-group, glass-radio')].map((e) => (e as Radio).updateComplete));
  }, markup);
}

const RADIOS =
  '<glass-radio id="a" value="a">A</glass-radio><glass-radio id="b" value="b">B</glass-radio><glass-radio id="c" value="c">C</glass-radio>';
const GROUP = `<glass-radio-group id="g" name="size" label="Size">${RADIOS}</glass-radio-group>`;

const formData = (selector = 'form') =>
  page.evaluate((s) => [...new FormData(document.querySelector(s) as HTMLFormElement).entries()], selector);

const states = () => page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => (el as Radio).checked));
const tabs = () => page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => el.shadowRoot!.querySelector('input')!.tabIndex));
const focused = () => page.evaluate(() => document.activeElement?.id);
const click = (id: string) => page.evaluate((i) => document.getElementById(i)!.shadowRoot!.querySelector('input')!.click(), id);

test('the group is a fieldset with role radiogroup and a legend from the label attribute or the label slot', async () => {
  await mount(`${GROUP}<glass-radio-group id="h"><span slot="label">Colour</span>${RADIOS.replaceAll('id="', 'id="h')}</glass-radio-group>`);
  const result = await page.evaluate(() =>
    ['g', 'h'].map((id) => {
      const root = document.getElementById(id)!.shadowRoot!;
      const fieldset = root.querySelector('fieldset')!;
      const legend = root.querySelector('legend')!;
      return { role: fieldset.getAttribute('role'), part: fieldset.getAttribute('part'), legend: legend.textContent!.trim(), hidden: legend.hidden };
    }),
  );
  expect(result[0]).toEqual({ role: 'radiogroup', part: 'base', legend: 'Size', hidden: false });
  expect(result[1]!.role).toBe('radiogroup');
  expect(result[1]!.hidden).toBe(false);
  expect(await page.getByRole('radiogroup', { name: 'Size' }).count()).toBe(1);
  expect(await page.getByRole('radiogroup', { name: 'Colour' }).count()).toBe(1);
  expect(await page.getByRole('radio').count()).toBe(6);
});

test('the legend is hidden while there is no label', async () => {
  await mount(`<glass-radio-group id="g" name="x">${RADIOS}</glass-radio-group>`);
  expect(await page.evaluate(() => (document.getElementById('g')!.shadowRoot!.querySelector('legend') as HTMLElement).hidden)).toBe(true);
});

test('the group passes name, disabled and required to its radios, and takes back only what it set', async () => {
  await mount(
    '<glass-radio-group id="g" name="size" required>' +
      '<glass-radio id="a" value="a"></glass-radio><glass-radio id="b" value="b" name="own"></glass-radio><glass-radio id="c" value="c" disabled></glass-radio>' +
      '</glass-radio-group>',
  );
  const read = () =>
    page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => [(el as Radio).name, (el as Radio).required, (el as Radio).disabled]));
  expect(await read()).toEqual([
    ['size', true, false],
    ['own', true, false],
    ['size', true, true],
  ]);
  await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    group.disabled = true;
    await group.updateComplete;
  });
  expect((await read()).map((row) => row[2])).toEqual([true, true, true]);
  await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    group.disabled = false;
    group.required = false;
    group.name = '';
    await group.updateComplete;
  });
  // Back to what each radio had of its own: c stays disabled, b keeps its own name.
  expect(await read()).toEqual([
    ['', false, false],
    ['own', false, false],
    ['', false, true],
  ]);
});

test('a radio added later gets the name of the group', async () => {
  await mount(GROUP);
  const name = await page.evaluate(async () => {
    const radio = document.createElement('glass-radio') as Radio;
    radio.setAttribute('value', 'd');
    document.getElementById('g')!.append(radio);
    await radio.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    return radio.name;
  });
  expect(name).toBe('size');
});

test('value is the value of the checked radio, empty while none; setting it checks that radio only', async () => {
  await mount(GROUP);
  const result = await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    const steps: unknown[] = [group.value];
    group.value = 'b';
    steps.push(group.value, [...document.querySelectorAll('glass-radio')].map((el) => (el as Radio).checked));
    group.value = 'c';
    steps.push(group.value, [...document.querySelectorAll('glass-radio')].map((el) => (el as Radio).checked));
    group.value = 'nope';
    steps.push(group.value);
    return steps;
  });
  expect(result).toEqual(['', 'b', [false, true, false], 'c', [false, false, true], '']);
  // Clicking updates it.
  await click('a');
  expect(await page.evaluate(() => (document.getElementById('g') as Group).value)).toBe('a');
});

test('a value set before the radios exist is applied when they arrive', async () => {
  await page.evaluate(async () => {
    window.glassRadioGroup.defineAll();
    const group = document.createElement('glass-radio-group') as Group;
    group.id = 'g';
    group.value = 'b';
    document.body.append(group);
    group.innerHTML = '<glass-radio value="a"></glass-radio><glass-radio value="b"></glass-radio>';
    await group.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
  });
  expect(await states()).toEqual([false, true]);
});

test('input and change bubble from the radio; the group fires no event of its own', async () => {
  await mount(GROUP);
  const seen = await page.evaluate(() => {
    const group = document.getElementById('g') as Group;
    const log: string[] = [];
    for (const type of ['input', 'change']) {
      group.addEventListener(type, (event) => log.push(`${type}:${(event.target as HTMLElement).id}:${!('detail' in event)}:${group.value}`));
    }
    // Any other event that is not a native one would show up here.
    group.addEventListener('glass-change', () => log.push('glass-change'));
    group.addEventListener('glass-input', () => log.push('glass-input'));
    document.getElementById('b')!.shadowRoot!.querySelector('input')!.click();
    return log;
  });
  expect(seen).toEqual(['input:b:true:b', 'change:b:true:b']);
});

test('one Tab stop: the checked radio, else the first; Tab leaves the group', async () => {
  await mount(`<button id="before">before</button>${GROUP}<button id="after">after</button>`);
  expect(await tabs()).toEqual([0, -1, -1]);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('a');
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('after');
  await page.evaluate(() => ((document.getElementById('g') as Group).value = 'c'));
  expect(await tabs()).toEqual([-1, -1, 0]);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('c');
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('before');
});

test('Space checks the focused radio; on a checked one it does nothing; Tab enters the group once', async () => {
  await mount(`<button id="before">before</button>${GROUP}<button id="after">after</button>`);
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.getElementById('g')!.addEventListener(type, (e) => log.push(`${type}:${(e.target as HTMLElement).id}`));
  });
  await page.locator('#before').focus();
  // Tab enters on the first radio (nothing is checked) and the next Tab leaves: one stop.
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('a');
  expect(await states()).toEqual([false, false, false]);
  await page.keyboard.press('Space');
  expect(await states()).toEqual([true, false, false]);
  expect(await focused()).toBe('a');
  // Space on the checked radio does nothing: no state change and no new events.
  await page.keyboard.press('Space');
  expect(await states()).toEqual([true, false, false]);
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['input:a', 'change:a']);
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('after');
  // Shift+Tab enters once more, on the checked radio.
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('a');
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('before');
});

test('arrow keys move focus and select, wrap, in a vertical group (Up and Down) and also Left and Right', async () => {
  await mount(GROUP);
  await page.evaluate(() => (document.getElementById('a') as HTMLElement).focus());
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.getElementById('g')!.addEventListener(type, (e) => log.push(`${type}:${(e.target as HTMLElement).id}`));
  });
  await page.keyboard.press('ArrowDown');
  expect([await focused(), await states()]).toEqual(['b', [false, true, false]]);
  await page.keyboard.press('ArrowRight');
  expect([await focused(), await states()]).toEqual(['c', [false, false, true]]);
  // Wraps at the end and at the start.
  await page.keyboard.press('ArrowDown');
  expect([await focused(), await states()]).toEqual(['a', [true, false, false]]);
  await page.keyboard.press('ArrowUp');
  expect([await focused(), await states()]).toEqual(['c', [false, false, true]]);
  await page.keyboard.press('ArrowLeft');
  expect([await focused(), await states()]).toEqual(['b', [false, true, false]]);
  expect(await tabs()).toEqual([-1, 0, -1]);
  // Each move fires the native input then change on the new radio, once.
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([
    'input:b',
    'change:b',
    'input:c',
    'change:c',
    'input:a',
    'change:a',
    'input:c',
    'change:c',
    'input:b',
    'change:b',
  ]);
  // Home and End are not radio keys.
  await page.keyboard.press('End');
  expect(await states()).toEqual([false, true, false]);
});

test('horizontal group: Right is next and Left is previous in LTR', async () => {
  await mount(`<glass-radio-group id="g" name="size" label="Size" orientation="horizontal">${RADIOS}</glass-radio-group>`);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('g')!.shadowRoot!.querySelector('.items')!).flexDirection)).toBe('row');
  await page.evaluate(() => (document.getElementById('a') as HTMLElement).focus());
  await page.keyboard.press('ArrowRight');
  expect([await focused(), await states()]).toEqual(['b', [false, true, false]]);
  await page.keyboard.press('ArrowLeft');
  expect([await focused(), await states()]).toEqual(['a', [true, false, false]]);
});

test('RTL flips Left and Right, horizontal and vertical', async () => {
  await mount(`<div dir="rtl"><glass-radio-group id="g" name="size" label="Size" orientation="horizontal">${RADIOS}</glass-radio-group></div>`);
  await page.evaluate(() => (document.getElementById('a') as HTMLElement).focus());
  await page.keyboard.press('ArrowLeft');
  expect([await focused(), await states()]).toEqual(['b', [false, true, false]]);
  await page.keyboard.press('ArrowRight');
  expect([await focused(), await states()]).toEqual(['a', [true, false, false]]);
  // Up and Down keep their meaning.
  await page.keyboard.press('ArrowDown');
  expect(await focused()).toBe('b');
  // Wraps backwards past the first radio, the way an RTL row reads.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect([await focused(), await states()]).toEqual(['c', [false, false, true]]);
});

test('disabled radios are skipped by the arrows and take no Tab stop', async () => {
  await mount(`<glass-radio-group id="g" name="size" label="Size"><glass-radio id="a" value="a" checked></glass-radio><glass-radio id="b" value="b" disabled></glass-radio><glass-radio id="c" value="c"></glass-radio></glass-radio-group>`);
  await page.evaluate(() => (document.getElementById('a') as HTMLElement).focus());
  await page.keyboard.press('ArrowDown');
  expect([await focused(), await states()]).toEqual(['c', [false, false, true]]);
  await page.keyboard.press('ArrowDown');
  expect([await focused(), await states()]).toEqual(['a', [true, false, false]]);
});

test('a disabled first radio hands the Tab stop to the next enabled one', async () => {
  await mount(`<glass-radio-group id="g" name="size"><glass-radio id="a" value="a" disabled></glass-radio><glass-radio id="b" value="b"></glass-radio></glass-radio-group>`);
  expect(await tabs()).toEqual([-1, 0]);
});

test('a disabled group disables every radio: no click, no keys, nothing in the form data', async () => {
  await mount(`<form><glass-radio-group id="g" name="size" disabled>${RADIOS.replace('id="b"', 'id="b" checked')}</glass-radio-group></form>`);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => el.matches(':state(disabled)')))).toEqual([true, true, true]);
  expect(await formData()).toEqual([]);
  await page.locator('#a').click({ force: true });
  expect(await states()).toEqual([false, true, false]);
  await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    group.disabled = false;
    await group.updateComplete;
  });
  expect(await formData()).toEqual([['size', 'b']]);
});

test('a disabled fieldset around the group disables its radios', async () => {
  await mount(`<form><fieldset id="f" disabled>${GROUP.replace('id="b"', 'id="b" checked')}</fieldset></form>`);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => el.matches(':state(disabled)')))).toEqual([true, true, true]);
  expect(await formData()).toEqual([]);
  await page.evaluate(() => ((document.getElementById('f') as HTMLFieldSetElement).disabled = false));
  expect(await formData()).toEqual([['size', 'b']]);
});

test('form: the radios submit their value under the group name, the group adds nothing of its own (S07-d)', async () => {
  await mount(`<form>${GROUP}</form>`);
  expect(await formData()).toEqual([]);
  await click('b');
  expect(await formData()).toEqual([['size', 'b']]);
  await click('c');
  expect(await formData()).toEqual([['size', 'c']]);
  // The group host is no form control.
  expect(await page.evaluate(() => (document.querySelector('form') as HTMLFormElement).elements.length)).toBe(3);
});

test('form submit sends the checked radio in a plain form', async () => {
  await mount(`<form action="http://form.test/submit" method="get">${GROUP.replace('id="c"', 'id="c" checked')}</form>`);
  await page.route('http://form.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  await Promise.all([
    page.waitForURL('http://form.test/submit?size=c'),
    page.evaluate(() => (document.querySelector('form') as HTMLFormElement).requestSubmit()),
  ]);
});

test('form reset goes back to the checked attribute, and value follows', async () => {
  await mount(`<form>${GROUP.replace('id="b"', 'id="b" checked')}</form>`);
  await click('c');
  expect(await page.evaluate(() => (document.getElementById('g') as Group).value)).toBe('c');
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    await Promise.all([...document.querySelectorAll('glass-radio')].map((r) => (r as Radio).updateComplete));
    return { value: (document.getElementById('g') as Group).value, entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(after).toEqual({ value: 'b', entries: [['size', 'b']] });
  expect(await tabs()).toEqual([-1, 0, -1]);
});

test('the state is restored on history navigation', async () => {
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassRadioGroup.defineAll()</script><form>${GROUP}</form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await click('c');
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-radio');
  const restored = await page.evaluate(async () => {
    await Promise.all([...document.querySelectorAll('glass-radio')].map((r) => (r as Radio).updateComplete));
    return { value: (document.getElementById('g') as Group).value, entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(restored).toEqual({ value: 'c', entries: [['size', 'c']] });
});

test('required on the group: invalid while none is checked, valid once one is; aria-required on the fieldset', async () => {
  await mount(`<form><glass-radio-group id="g" name="size" label="Size" required>${RADIOS}</glass-radio-group></form>`);
  const result = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    const none = { form: form.checkValidity(), each: radios.map((r) => r.validity.valueMissing) };
    radios[1]!.shadowRoot!.querySelector('input')!.click();
    await Promise.all(radios.map((r) => r.updateComplete));
    return { none, one: form.checkValidity(), aria: document.getElementById('g')!.shadowRoot!.querySelector('fieldset')!.getAttribute('aria-required') };
  });
  expect(result).toEqual({ none: { form: false, each: [true, true, true] }, one: true, aria: 'true' });
});

test('required set on the group after the first render keeps the form valid while a radio is checked', async () => {
  await mount(`<form><glass-radio-group id="g" name="s">${RADIOS.replace('id="a"', 'id="a" checked')}</glass-radio-group></form>`);
  const result = await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    const form = document.querySelector('form')!;
    group.required = true;
    await group.updateComplete;
    await Promise.all(radios.map((r) => r.updateComplete));
    const checked = form.checkValidity();
    radios[0]!.checked = false;
    return { checked, cleared: form.checkValidity() };
  });
  expect(result).toEqual({ checked: true, cleared: false });
});

test('a radio defined after its group still gets the name, disabled and required of the group', async () => {
  const result = await page.evaluate(async (radios) => {
    const w = window as unknown as { glassRadioGroup: { defineGroup(): void; defineRadio(): void } };
    w.glassRadioGroup.defineGroup();
    document.body.innerHTML = `<form><glass-radio-group id="g" name="s" disabled required>${radios}</glass-radio-group></form>`;
    await (document.getElementById('g') as Group).updateComplete;
    w.glassRadioGroup.defineRadio();
    await customElements.whenDefined('glass-radio');
    await new Promise((resolve) => setTimeout(resolve));
    const list = [...document.querySelectorAll('glass-radio')] as Radio[];
    await Promise.all(list.map((r) => r.updateComplete));
    return list.map((r) => ({ name: r.name, disabled: r.disabled, required: r.required }));
  }, RADIOS);
  expect(result).toEqual([1, 2, 3].map(() => ({ name: 's', disabled: true, required: true })));
});

test('a radio moved to another group gives back what the old group passed and takes what the new one passes', async () => {
  await mount(
    `<glass-radio-group id="a" name="a" disabled required><glass-radio id="r" value="r">R</glass-radio></glass-radio-group><glass-radio-group id="b" name="b"></glass-radio-group>`,
  );
  const result = await page.evaluate(async () => {
    const r = document.getElementById('r') as Radio;
    const read = () => ({ name: r.name, disabled: r.disabled, required: r.required });
    document.getElementById('b')!.append(r);
    await r.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    const moved = read();
    document.body.append(r);
    await new Promise((resolve) => setTimeout(resolve));
    return { moved, out: read() };
  });
  expect(result).toEqual({ moved: { name: 'b', disabled: false, required: false }, out: { name: '', disabled: false, required: false } });
});

test('a radio moved out of a group is a Tab stop again: no tabindex is left on its input', async () => {
  await mount(`<glass-radio-group id="g" name="s"><glass-radio id="a" value="a" checked>A</glass-radio><glass-radio id="b" value="b">B</glass-radio></glass-radio-group>`);
  expect(await tabs()).toEqual([0, -1]);
  await page.evaluate(async () => {
    const b = document.getElementById('b') as Radio;
    document.body.append(b);
    await b.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
  });
  const input = await page.evaluate(() => {
    const el = document.getElementById('b')!.shadowRoot!.querySelector('input')!;
    return { attribute: el.getAttribute('tabindex'), tabIndex: el.tabIndex };
  });
  expect(input).toEqual({ attribute: null, tabIndex: 0 });
  // Tab from the checked radio of the group reaches it.
  await page.evaluate(() => document.getElementById('a')!.shadowRoot!.querySelector('input')!.focus());
  await page.keyboard.press('Tab');
  expect(await focused()).toBe('b');
});

test('a group value set before the radios are defined is applied once they are', async () => {
  const result = await page.evaluate(async () => {
    const w = window as unknown as { glassRadioGroup: { defineGroup(): void; defineRadio(): void } };
    w.glassRadioGroup.defineGroup();
    document.body.innerHTML =
      '<glass-radio-group id="g" name="s"><glass-radio value="a">A</glass-radio><glass-radio value="b">B</glass-radio></glass-radio-group>';
    const group = document.getElementById('g') as Group;
    await group.updateComplete;
    group.value = 'b';
    w.glassRadioGroup.defineRadio();
    await customElements.whenDefined('glass-radio');
    await new Promise((resolve) => setTimeout(resolve));
    return { value: group.value, checked: [...document.querySelectorAll('glass-radio')].map((r) => (r as Radio).checked) };
  });
  expect(result).toEqual({ value: 'b', checked: [false, true] });
});

test('a pending group value that matches no radio is dropped by a later choice: a radio added after does not override it', async () => {
  const result = await page.evaluate(async () => {
    const w = window as unknown as { glassRadioGroup: { defineGroup(): void; defineRadio(): void } };
    w.glassRadioGroup.defineGroup();
    document.body.innerHTML = '<glass-radio-group id="g" name="s"><glass-radio value="a">A</glass-radio><glass-radio id="b" value="b">B</glass-radio></glass-radio-group>';
    const group = document.getElementById('g') as Group;
    await group.updateComplete;
    group.value = 'x';
    w.glassRadioGroup.defineRadio();
    await customElements.whenDefined('glass-radio');
    await new Promise((resolve) => setTimeout(resolve));
    document.getElementById('b')!.shadowRoot!.querySelector('input')!.click();
    await new Promise((resolve) => setTimeout(resolve));
    const late = document.createElement('glass-radio') as Radio;
    late.value = 'x';
    group.append(late);
    await late.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    return group.value;
  });
  expect(result).toBe('b');
});

test('a group detached before its radios are defined and attached again still passes its props to them', async () => {
  const result = await page.evaluate(async () => {
    const w = window as unknown as { glassRadioGroup: { defineGroup(): void; defineRadio(): void } };
    w.glassRadioGroup.defineGroup();
    document.body.innerHTML = '<glass-radio-group id="g" name="s" disabled><glass-radio value="a">A</glass-radio></glass-radio-group>';
    const group = document.getElementById('g') as Group;
    await group.updateComplete;
    group.remove();
    w.glassRadioGroup.defineRadio();
    await customElements.whenDefined('glass-radio');
    document.body.append(group);
    await new Promise((resolve) => setTimeout(resolve));
    const radio = group.querySelector('glass-radio') as Radio;
    return { name: radio.name, disabled: radio.disabled };
  });
  expect(result).toEqual({ name: 's', disabled: true });
});

test('a radio added to the group later gets the name, and submits', async () => {
  await mount(`<form><glass-radio-group id="g" name="s">${RADIOS}</glass-radio-group></form>`);
  await page.evaluate(async () => {
    const radio = document.createElement('glass-radio') as Radio;
    radio.value = 'd';
    radio.checked = true;
    document.getElementById('g')!.append(radio);
    await radio.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
  });
  expect(await formData()).toEqual([['s', 'd']]);
});

test('the group has input and change in its events: listening on the group works, and the value is already the new one', async () => {
  await mount(GROUP);
  const log = await page.evaluate(async () => {
    const group = document.getElementById('g') as Group;
    const seen: string[] = [];
    for (const type of ['input', 'change']) group.addEventListener(type, () => seen.push(`${type}:${group.value}`));
    document.getElementById('c')!.shadowRoot!.querySelector('input')!.click();
    return seen;
  });
  expect(log).toEqual(['input:c', 'change:c']);
});

test('the label of a radio in the group toggles once; the group has no other effect on a label click', async () => {
  await mount(GROUP);
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.getElementById('g')!.addEventListener(type, () => log.push(type));
  });
  await page.getByText('B', { exact: true }).click();
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['input', 'change']);
  expect(await states()).toEqual([false, true, false]);
});

test('removing the checked radio moves the Tab stop to the first enabled radio', async () => {
  await mount(GROUP.replace('id="b"', 'id="b" checked'));
  expect(await tabs()).toEqual([-1, 0, -1]);
  await page.evaluate(async () => {
    document.getElementById('b')!.remove();
    await new Promise((resolve) => setTimeout(resolve));
  });
  expect(await tabs()).toEqual([0, -1]);
});

test('platform sizes: the radios keep the macOS look at 16 and 22', async () => {
  await mount(
    `<glass-radio-group name="m">${RADIOS.replaceAll('id="', 'platform="macos" id="m')}</glass-radio-group><glass-radio-group name="i">${RADIOS.replaceAll('id="', 'platform="ios" id="i')}</glass-radio-group>`,
  );
  const sizes = await page.evaluate(() => ['ma', 'ia'].map((id) => document.getElementById(id)!.shadowRoot!.querySelector('.box')!.getBoundingClientRect().width));
  expect(sizes).toEqual([16, 22]);
});

test('light and dark: the legend colour follows the colour scheme', async () => {
  await mount(`<div style="color-scheme: light dark">${GROUP}</div>`);
  const legend = () => page.evaluate(() => getComputedStyle(document.getElementById('g')!.shadowRoot!.querySelector('legend')!).color);
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await legend();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await legend()).not.toBe(light);
});

test('Increase Contrast reaches the radios of the group', async () => {
  await mount(GROUP);
  await page.evaluate(() => window.glassRadioGroup.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.getElementById('a') as HTMLElement).matches(':state(more-contrast)'));
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('a')!.shadowRoot!.querySelector('.box')!).boxShadow)).toMatch(/\b2px\b/);
});

test('forced colours: the legend and the checked radio use system colours', async () => {
  await mount(GROUP.replace('id="b"', 'id="b" checked'));
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const probe = (color: string, property: 'backgroundColor' | 'color') => {
      const element = document.createElement('div');
      element.style[property] = color;
      document.body.append(element);
      return getComputedStyle(element)[property];
    };
    const box = document.getElementById('b')!.shadowRoot!.querySelector('.box')!;
    return {
      canvasText: probe('CanvasText', 'color'),
      legend: getComputedStyle(document.getElementById('g')!.shadowRoot!.querySelector('legend')!).color,
      highlight: probe('Highlight', 'backgroundColor'),
      fill: getComputedStyle(box, '::before').backgroundColor,
    };
  });
  expect(result.legend).toBe(result.canvasText);
  expect(result.fill).toBe(result.highlight);
});

test('axe finds nothing on a labelled radio group', async () => {
  await mount(`<main><h1>Settings</h1>${GROUP.replace('id="b"', 'id="b" checked')}</main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'radio group test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
