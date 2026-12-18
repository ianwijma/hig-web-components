// glass-radio (S07 C1-08): model, exclusivity, own label, form, validity, keyboard without a group, look, motion.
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
      lib: { entry: fileURLToPath(new URL('./radio-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  value: string;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassRadio.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-radio')].map((e) => (e as Radio).updateComplete));
  }, markup);
}

const formData = (selector = 'form') =>
  page.evaluate((s) => [...new FormData(document.querySelector(s) as HTMLFormElement).entries()], selector);

/** The `checked` of every radio, in document order (or only those matching `selector`). */
const states = (selector = 'glass-radio') =>
  page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => (el as Radio).checked), selector);

/** The tabindex of the inner input of every radio, in document order. */
const tabs = () => page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => el.shadowRoot!.querySelector('input')!.tabIndex));

const THREE =
  '<glass-radio id="a" name="g" value="a">A</glass-radio><glass-radio id="b" name="g" value="b">B</glass-radio><glass-radio id="c" name="g" value="c">C</glass-radio>';

test('the wrapped input is a native radio named by its own label and by an outer label', async () => {
  await mount('<label for="r">Outer</label><glass-radio id="r">Inner</glass-radio>');
  const result = await page.evaluate(() => {
    const control = document.querySelector('glass-radio')!.shadowRoot!.querySelector('input')!;
    return { type: control.type, labelled: control.ariaLabelledByElements?.length ?? 0 };
  });
  expect(result).toEqual({ type: 'radio', labelled: 2 });
  expect(await page.getByRole('radio', { name: /Outer/ }).count()).toBe(1);
  expect(await page.getByRole('radio', { name: /Inner/ }).count()).toBe(1);
});

test('checking a radio unchecks the others of its name, by click, by property and by label', async () => {
  await mount(THREE);
  await page.locator('#a').click({ position: { x: 4, y: 4 } });
  expect(await states()).toEqual([true, false, false]);
  await page.locator('#b').click({ position: { x: 4, y: 4 } });
  expect(await states()).toEqual([false, true, false]);
  // The own label text.
  await page.getByText('C', { exact: true }).click();
  expect(await states()).toEqual([false, false, true]);
  // By property: the others follow at once and the inner inputs with them.
  const inner = await page.evaluate(() => {
    (document.getElementById('a') as Radio).checked = true;
    return [...document.querySelectorAll('glass-radio')].map((el) => el.shadowRoot!.querySelector('input')!.checked);
  });
  expect(inner).toEqual([true, false, false]);
  expect(await page.evaluate(() => document.getElementById('c')!.matches(':state(checked)'))).toBe(false);
});

test('a click on a checked radio does nothing: no events, still checked', async () => {
  await mount(THREE);
  await page.locator('#a').click({ position: { x: 4, y: 4 } });
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.getElementById('a')!.addEventListener(type, () => log.push(type));
  });
  await page.locator('#a').click({ position: { x: 4, y: 4 } });
  await page.getByText('A', { exact: true }).click();
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([]);
  expect(await states()).toEqual([true, false, false]);
});

test('the group is the name within the same form: other forms and other names are separate, no name stands alone', async () => {
  await mount(
    '<form id="f1"><glass-radio id="a1" name="g"></glass-radio><glass-radio id="b1" name="g"></glass-radio></form>' +
      '<form id="f2"><glass-radio id="a2" name="g"></glass-radio></form>' +
      '<glass-radio id="x" name="other"></glass-radio><glass-radio id="n1"></glass-radio><glass-radio id="n2"></glass-radio>',
  );
  const clickRadio = (id: string) => page.evaluate((i) => document.getElementById(i)!.shadowRoot!.querySelector('input')!.click(), id);
  await clickRadio('a1');
  await clickRadio('a2');
  await clickRadio('x');
  await clickRadio('n1');
  await clickRadio('n2');
  expect(await states()).toEqual([true, false, true, true, true, true]);
  await clickRadio('b1');
  expect(await states()).toEqual([false, true, true, true, true, true]);
});

test('formless radios of the same name in the same tree are a group', async () => {
  await mount(THREE);
  await page.evaluate(() => {
    (document.getElementById('b') as Radio).shadowRoot!.querySelector('input')!.click();
    (document.getElementById('c') as Radio).shadowRoot!.querySelector('input')!.click();
  });
  expect(await states()).toEqual([false, false, true]);
});

test('input then change fire on the checked radio only, native, and the radio unchecked quietly fires nothing', async () => {
  await mount(THREE);
  await page.locator('#a').click({ position: { x: 4, y: 4 } });
  const seen = await page.evaluate(() => {
    const seen: string[] = [];
    for (const id of ['a', 'b']) {
      const el = document.getElementById(id) as Radio;
      for (const type of ['input', 'change']) {
        el.addEventListener(type, (event) => seen.push(`${id}:${type}:${el.checked}:${event.target === el}:${!('detail' in event)}`));
      }
    }
    document.getElementById('b')!.shadowRoot!.querySelector('input')!.click();
    return seen;
  });
  expect(seen).toEqual(['b:input:true:true:true', 'b:change:true:true:true']);
});

test('each radio submits its own value while checked, one entry for the group (S07-d)', async () => {
  await mount(`<form>${THREE}<glass-radio name="solo" value="x" checked></glass-radio></form>`);
  expect(await formData()).toEqual([['solo', 'x']]);
  await page.locator('#b').click({ position: { x: 4, y: 4 } });
  expect(await formData()).toEqual([
    ['g', 'b'],
    ['solo', 'x'],
  ]);
  await page.locator('#c').click({ position: { x: 4, y: 4 } });
  expect(await formData()).toEqual([
    ['g', 'c'],
    ['solo', 'x'],
  ]);
  // The default value is "on".
  const on = await page.evaluate(() => {
    const el = document.createElement('glass-radio') as Radio;
    el.setAttribute('name', 'n');
    document.querySelector('form')!.append(el);
    el.checked = true;
    return [...new FormData(document.querySelector('form')!).entries()].filter(([k]) => k === 'n');
  });
  expect(on).toEqual([['n', 'on']]);
});

test('removing the value attribute of a checked radio sends "on", as a native one does', async () => {
  await mount('<form><glass-radio name="n" value="x" checked></glass-radio></form>');
  const after = await page.evaluate(async () => {
    const el = document.querySelector('glass-radio') as Radio;
    el.removeAttribute('value');
    await el.updateComplete;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(after).toEqual([['n', 'on']]);
});

test('form submit sends the checked radio in a plain form', async () => {
  await mount(`<form action="http://form.test/submit" method="get">${THREE.replace('id="b"', 'id="b" checked')}</form>`);
  await page.route('http://form.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  await Promise.all([
    page.waitForURL('http://form.test/submit?g=b'),
    page.evaluate(() => (document.querySelector('form') as HTMLFormElement).requestSubmit()),
  ]);
});

test('form reset goes back to the checked attribute', async () => {
  await mount(`<form>${THREE.replace('id="b"', 'id="b" checked')}</form>`);
  await page.locator('#c').click({ position: { x: 4, y: 4 } });
  expect(await states()).toEqual([false, false, true]);
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    await Promise.all(radios.map((r) => r.updateComplete));
    return { checked: radios.map((r) => r.checked), inner: radios.map((r) => r.shadowRoot!.querySelector('input')!.checked), entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(after).toEqual({ checked: [false, true, false], inner: [false, true, false], entries: [['g', 'b']] });
});

test('the state is restored on history navigation', async () => {
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassRadio.defineAll()</script><form>${THREE}</form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await page.locator('#c').click({ position: { x: 4, y: 4 } });
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-radio');
  const restored = await page.evaluate(async () => {
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    await Promise.all(radios.map((r) => r.updateComplete));
    return { checked: radios.map((r) => r.checked), values: radios.map((r) => r.value), entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(restored).toEqual({ checked: [false, false, true], values: ['a', 'b', 'c'], entries: [['g', 'c']] });
});

test('required on any radio makes the group invalid while none is checked, valid once one is', async () => {
  await mount(`<form>${THREE.replace('id="b"', 'id="b" required')}</form>`);
  const result = await page.evaluate(async () => {
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    const form = document.querySelector('form')!;
    const none = { form: form.checkValidity(), each: radios.map((r) => r.validity.valueMissing) };
    radios[2]!.shadowRoot!.querySelector('input')!.click();
    await Promise.all(radios.map((r) => r.updateComplete));
    const one = { form: form.checkValidity(), each: radios.map((r) => r.validity.valueMissing) };
    // By property too, in the same task.
    radios[2]!.checked = false;
    const cleared = form.checkValidity();
    radios[0]!.checked = true;
    return { none, one, cleared, again: form.checkValidity() };
  });
  expect(result).toEqual({
    none: { form: false, each: [true, true, true] },
    one: { form: true, each: [false, false, false] },
    cleared: false,
    again: true,
  });
});

test('required set after the first render on an unchecked radio keeps the group valid while another radio is checked', async () => {
  await mount(`<form>${THREE.replace('id="a"', 'id="a" checked')}</form>`);
  const result = await page.evaluate(async () => {
    const radios = [...document.querySelectorAll('glass-radio')] as Radio[];
    const form = document.querySelector('form')!;
    radios[1]!.required = true;
    const sync = form.checkValidity();
    await Promise.all(radios.map((r) => r.updateComplete));
    return { sync, after: form.checkValidity(), each: radios.map((r) => r.validity.valueMissing) };
  });
  expect(result).toEqual({ sync: true, after: true, each: [false, false, false] });
});

test('required: the invalid event is fired on the host by the browser', async () => {
  await mount(`<form>${THREE.replace('id="a"', 'id="a" required')}</form>`);
  const count = await page.evaluate(() => {
    let invalid = 0;
    document.getElementById('a')!.addEventListener('invalid', () => invalid++);
    (document.getElementById('a') as Radio).checkValidity();
    return invalid;
  });
  expect(count).toBe(1);
});

test('a disabled fieldset disables the radio: no change, nothing in the form data', async () => {
  await mount('<form><fieldset id="f" disabled><glass-radio id="a" name="g" checked></glass-radio><glass-radio id="b" name="g"></glass-radio></fieldset></form>');
  expect(await page.evaluate(() => document.getElementById('a')!.matches(':state(disabled)'))).toBe(true);
  expect(await formData()).toEqual([]);
  await page.locator('#b').click({ force: true });
  expect(await states()).toEqual([true, false]);
  await page.evaluate(() => ((document.getElementById('f') as HTMLFieldSetElement).disabled = false));
  expect(await formData()).toEqual([['g', 'on']]);
});

test('disabled and on dims less than disabled and off, so the dot stays visible on a dark page', async () => {
  await mount('<glass-radio disabled>A</glass-radio><glass-radio disabled checked>B</glass-radio>');
  const opacity = await page.evaluate(() => [...document.querySelectorAll('glass-radio')].map((el) => Number(getComputedStyle(el).opacity)));
  expect(opacity).toEqual([0.5, 0.75]);
});

test('disabled uses the disabled opacity token, and a disabled radio ignores a click', async () => {
  await mount('<glass-radio disabled>Text</glass-radio>');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-radio')!).opacity)).toBe('0.5');
  await page.locator('glass-radio').click({ force: true });
  expect(await states()).toEqual([false]);
});

test('without a group element: one Tab stop (the checked radio, else the first), Tab leaves the set', async () => {
  await mount(`<button id="before">before</button>${THREE}<button id="after">after</button>`);
  expect(await tabs()).toEqual([0, -1, -1]);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('a');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  // A checked radio becomes the Tab stop.
  await page.evaluate(() => ((document.getElementById('c') as Radio).checked = true));
  expect(await tabs()).toEqual([-1, -1, 0]);
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('c');
});

test('without a group element: arrow keys move and select, wrap, skip disabled; native input and change fire', async () => {
  await mount(`${THREE.replace('id="b"', 'id="b" disabled')}`);
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const el of document.querySelectorAll('glass-radio')) {
      for (const type of ['input', 'change']) el.addEventListener(type, () => log.push(`${el.id}:${type}`));
    }
    (document.getElementById('a') as HTMLElement).focus();
  });
  await page.keyboard.press('ArrowDown');
  expect(await states()).toEqual([false, false, true]);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('c');
  // Wraps past the end, skipping the disabled one.
  await page.keyboard.press('ArrowRight');
  expect(await states()).toEqual([true, false, false]);
  await page.keyboard.press('ArrowUp');
  expect(await states()).toEqual([false, false, true]);
  await page.keyboard.press('ArrowLeft');
  expect(await states()).toEqual([true, false, false]);
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([
    'c:input',
    'c:change',
    'a:input',
    'a:change',
    'c:input',
    'c:change',
    'a:input',
    'a:change',
  ]);
});

test('without a group element in RTL: Left is next and Right is previous', async () => {
  await mount(`<div dir="rtl">${THREE}</div>`);
  await page.evaluate(() => (document.getElementById('a') as HTMLElement).focus());
  await page.keyboard.press('ArrowLeft');
  expect(await states()).toEqual([false, true, false]);
  await page.keyboard.press('ArrowRight');
  expect(await states()).toEqual([true, false, false]);
});

test('a name change moves a radio out of its group, and the Tab stops follow', async () => {
  await mount(THREE);
  await page.evaluate(async () => {
    (document.getElementById('a') as Radio).checked = true;
    document.getElementById('b')!.setAttribute('name', 'h');
    await (document.getElementById('b') as Radio).updateComplete;
  });
  // b is alone now: it does not uncheck a, and a still is the stop of the first group.
  await page.evaluate(() => ((document.getElementById('b') as Radio).checked = true));
  expect(await states()).toEqual([true, true, false]);
  expect(await tabs()).toEqual([0, 0, -1]);
});

test('a radio that leaves the document hands the group back: validity and the Tab stop follow', async () => {
  await mount(`<form>${THREE.replace('id="a"', 'id="a" required')}</form>`);
  const result = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const before = form.checkValidity();
    document.getElementById('a')!.remove();
    await new Promise((resolve) => setTimeout(resolve));
    // b and c stay, neither is required: valid. The Tab stop is b now.
    return { before, after: form.checkValidity(), tabs: [...document.querySelectorAll('glass-radio')].map((el) => el.shadowRoot!.querySelector('input')!.tabIndex) };
  });
  expect(result).toEqual({ before: false, after: true, tabs: [0, -1] });
});

test('a radio that comes in checked takes the check from its group (the last one wins)', async () => {
  await mount('<glass-radio id="a" name="g" checked></glass-radio><glass-radio id="b" name="g" checked></glass-radio>');
  expect(await states()).toEqual([false, true]);
});

test('platform sizes: 16 on macOS, 22 on iOS, the dot is 6 or 8, a circle on both', async () => {
  await mount('<glass-radio platform="macos" checked></glass-radio><glass-radio platform="ios" checked></glass-radio>');
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('glass-radio')].map((el) => {
      const box = el.shadowRoot!.querySelector('.box')!.getBoundingClientRect();
      const dot = el.shadowRoot!.querySelector('.dot')!.getBoundingClientRect();
      return [box.width, box.height, dot.width, getComputedStyle(el.shadowRoot!.querySelector('.box')!).borderRadius];
    }),
  );
  expect(sizes).toEqual([
    [16, 16, 6, '50%'],
    [22, 22, 8, '50%'],
  ]);
});

test('the label takes no room until the default slot holds something', async () => {
  await mount('<glass-radio id="a"></glass-radio><glass-radio id="b">Text</glass-radio>');
  const result = await page.evaluate(() =>
    ['a', 'b'].map((id) => {
      const el = document.getElementById(id)!;
      return [el.matches(':state(has-label)'), getComputedStyle(el.shadowRoot!.querySelector('.label')!).display];
    }),
  );
  expect(result).toEqual([
    [false, 'none'],
    [true, 'block'],
  ]);
});

test('light and dark: the off circle and the on fill follow the colour scheme', async () => {
  await mount('<div style="color-scheme: light dark"><glass-radio></glass-radio><glass-radio checked></glass-radio></div>');
  const read = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-radio')].map((el) => {
        const box = el.shadowRoot!.querySelector('.box')!;
        return [getComputedStyle(box).backgroundColor, getComputedStyle(box, '::before').backgroundColor];
      }),
    );
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await read();
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await read();
  expect(light[0]![0]).toBe('rgb(255, 255, 255)');
  expect(dark[0]![0]).not.toBe(light[0]![0]);
  expect(light[1]![1]).not.toBe('rgba(0, 0, 0, 0)');
  expect(dark[1]![1]).not.toBe('rgba(0, 0, 0, 0)');
});

test('Increase Contrast: a strong edge in the label colour', async () => {
  await mount('<glass-radio></glass-radio>');
  const shadow = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-radio')!.shadowRoot!.querySelector('.box')!).boxShadow);
  const before = await shadow();
  await page.evaluate(() => window.glassRadio.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.querySelector('glass-radio') as HTMLElement).matches(':state(more-contrast)'));
  const after = await shadow();
  expect(after).not.toBe(before);
  expect(after).toContain('inset');
  expect(after).toMatch(/\b2px\b/);
});

test('forced colours: off and on look different (the Highlight fill and the dot show only when on)', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-radio motion="none">A</glass-radio><glass-radio motion="none" checked>B</glass-radio>');
  const look = await page.evaluate(() =>
    [...document.querySelectorAll('glass-radio')].map((el) => {
      const box = el.shadowRoot!.querySelector('.box')!;
      return { fill: getComputedStyle(box, '::before').opacity, dot: getComputedStyle(box.querySelector('.dot')!).opacity };
    }),
  );
  expect(look[0]!.fill).toBe('0');
  expect(look[1]!.fill).toBe('1');
  expect(look[0]!.dot).not.toBe(look[1]!.dot);
});

test('forced colours: the on fill is Highlight and the dot HighlightText', async () => {
  await mount('<glass-radio checked></glass-radio>');
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const probe = (color: string) => {
      const element = document.createElement('div');
      element.style.backgroundColor = color;
      document.body.append(element);
      return getComputedStyle(element).backgroundColor;
    };
    const box = document.querySelector('glass-radio')!.shadowRoot!.querySelector('.box')!;
    return {
      highlight: probe('Highlight'),
      highlightText: probe('HighlightText'),
      fill: getComputedStyle(box, '::before').backgroundColor,
      dot: getComputedStyle(box.querySelector('.dot')!).backgroundColor,
    };
  });
  expect(result.fill).toBe(result.highlight);
  expect(result.dot).toBe(result.highlightText);
});

test('motion: the fill follows checked, at once with motion="none", as a fade with Reduce Motion', async () => {
  await mount('<glass-radio id="n" motion="none"></glass-radio><glass-radio id="r" motion="reduced"></glass-radio>');
  const fill = (id: string) =>
    page.evaluate((i) => parseFloat((document.getElementById(i)!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-radio-fill')), id);
  expect(await fill('n')).toBe(0);
  await page.evaluate(() => ((document.getElementById('n') as Radio).checked = true));
  expect(await fill('n')).toBe(1);
  await page.evaluate(() => ((document.getElementById('r') as Radio).checked = true));
  await page.waitForFunction(
    () => parseFloat((document.getElementById('r')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-radio-fill')) === 1,
  );
});

test('axe finds nothing on labelled radios', async () => {
  await mount('<main><h1>Settings</h1><glass-radio name="g">One</glass-radio><glass-radio name="g" checked>Two</glass-radio></main>');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'radio test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
