// glass-checkbox (S07 C1-07): model, mixed, own label, form, events, look, motion.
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
      lib: { entry: fileURLToPath(new URL('./checkbox-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Cb = HTMLElement & {
  checked: boolean;
  indeterminate: boolean;
  value: string;
  required: boolean;
  updateComplete: Promise<unknown>;
  checkValidity(): boolean;
  validity: ValidityState;
};

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassCheckbox.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-checkbox')].map((e) => (e as Cb).updateComplete));
  }, markup);
}

const formData = (selector = 'form') =>
  page.evaluate((s) => [...new FormData(document.querySelector(s) as HTMLFormElement).entries()], selector);

const checked = (index = 0) => page.evaluate((i) => (document.querySelectorAll('glass-checkbox')[i] as Cb).checked, index);

/** The first checkbox's computed style of a part, as a plain object of the named properties. */
function style(selector: string, properties: string[], pseudo?: string) {
  return page.evaluate(
    ([sel, props, ps]) => {
      const element = document.querySelector('glass-checkbox')!.shadowRoot!.querySelector(sel as string)!;
      const computed = getComputedStyle(element, (ps as string | undefined) ?? null);
      return Object.fromEntries((props as string[]).map((p) => [p, computed.getPropertyValue(p)]));
    },
    [selector, properties, pseudo] as const,
  );
}

test('the wrapped input is a native checkbox named by its own label and by an outer label', async () => {
  await mount('<label for="c">Outer</label><glass-checkbox id="c">Inner</glass-checkbox>');
  const result = await page.evaluate(() => {
    const control = document.querySelector('glass-checkbox')!.shadowRoot!.querySelector('input')!;
    return { type: control.type, role: control.getAttribute('role'), labelled: control.ariaLabelledByElements?.length ?? 0 };
  });
  expect(result).toEqual({ type: 'checkbox', role: null, labelled: 2 });
  // The accessible name is both texts.
  expect(await page.getByRole('checkbox', { name: /Outer/ }).count()).toBe(1);
  expect(await page.getByRole('checkbox', { name: /Inner/ }).count()).toBe(1);
});

test('a wrapping label and aria-label on the host name the input', async () => {
  await mount('<label>Wrapping <glass-checkbox id="a"></glass-checkbox></label><glass-checkbox id="b" aria-label="Own name"></glass-checkbox>');
  const result = await page.evaluate(() => {
    const inner = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('input')!;
    return {
      wrapping: (inner('a').ariaLabelledByElements ?? []).map((label) => label.textContent!.trim()),
      own: inner('b').ariaLabel,
    };
  });
  expect(result).toEqual({ wrapping: ['Wrapping'], own: 'Own name' });
});

test('the checked attribute is the default, the property is the current state', async () => {
  await mount('<form><glass-checkbox id="a" checked></glass-checkbox><glass-checkbox id="b"></glass-checkbox></form>');
  const result = await page.evaluate(async () => {
    const a = document.getElementById('a') as Cb;
    const b = document.getElementById('b') as Cb;
    const start = [a.checked, b.checked];
    a.checked = false;
    b.checked = true;
    await Promise.all([a.updateComplete, b.updateComplete]);
    return {
      start,
      after: [a.checked, b.checked],
      attrs: [a.hasAttribute('checked'), b.hasAttribute('checked')],
      states: [a.matches(':state(checked)'), b.matches(':state(checked)')],
      inner: [a.shadowRoot!.querySelector('input')!.checked, b.shadowRoot!.querySelector('input')!.checked],
    };
  });
  expect(result).toEqual({ start: [true, false], after: [false, true], attrs: [true, false], states: [false, true], inner: [false, true] });
});

test('a click, Space, a click on the own label text, a label for and a wrapping label toggle exactly once each', async () => {
  await mount(
    '<label for="s">Label for</label><glass-checkbox id="s">Own text</glass-checkbox><label id="wrap">Wrapping <glass-checkbox id="w"></glass-checkbox></label>',
  );
  await page.evaluate(() => {
    for (const id of ['s', 'w']) {
      const el = document.getElementById(id) as Cb;
      const log: string[] = [];
      (window as unknown as Record<string, string[]>)[`log_${id}`] = log;
      // `checked` of the host changes with the `input` event, so the click is logged without it.
      for (const type of ['click', 'input', 'change']) el.addEventListener(type, () => log.push(type === 'click' ? 'click' : `${type}:${el.checked}`));
    }
  });
  const logOf = (id: string) => page.evaluate((i) => (window as unknown as Record<string, string[]>)[`log_${i}`]!, id);

  // The box.
  await page.locator('#s').click({ position: { x: 4, y: 4 } });
  expect(await logOf('s')).toEqual(['click', 'input:true', 'change:true']);
  // Space.
  await page.evaluate(() => (document.getElementById('s') as HTMLElement).focus());
  await page.keyboard.press('Space');
  expect((await logOf('s')).slice(3)).toEqual(['click', 'input:false', 'change:false']);
  // The own label text (S07-g).
  await page.getByText('Own text').click();
  // A label click is a click on the label and then the click on the input (native), so only input and change are counted: once each.
  const toggles = async (id: string) => (await logOf(id)).filter((entry) => entry !== 'click');
  expect((await toggles('s')).slice(4)).toEqual(['input:true', 'change:true']);
  // A label for the host.
  await page.getByText('Label for').click();
  expect((await toggles('s')).slice(6)).toEqual(['input:false', 'change:false']);
  // A wrapping label, clicked on its text.
  await page.locator('#wrap').click({ position: { x: 4, y: 4 } });
  expect(await toggles('w')).toEqual(['input:true', 'change:true']);
});

test('input then change fire on the host, native only, with checked already updated', async () => {
  await mount('<glass-checkbox></glass-checkbox>');
  const seen = await page.evaluate(() => {
    const el = document.querySelector('glass-checkbox') as Cb;
    const seen: { type: string; checked: boolean; composed: boolean; target: boolean; native: boolean }[] = [];
    const types: string[] = [];
    for (const type of ['input', 'change']) {
      el.addEventListener(type, (event) => {
        seen.push({ type, checked: el.checked, composed: event.composed, target: event.target === el, native: !('detail' in event) });
      });
    }
    // Every event that reaches the host: none is a glass-* custom event.
    el.addEventListener('glass-change', () => types.push('glass-change'));
    el.shadowRoot!.querySelector('input')!.click();
    (window as unknown as { extra: string[] }).extra = types;
    return seen;
  });
  expect(seen).toEqual([
    { type: 'input', checked: true, composed: true, target: true, native: true },
    { type: 'change', checked: true, composed: false, target: true, native: true },
  ]);
  expect(await page.evaluate(() => (window as unknown as { extra: string[] }).extra)).toEqual([]);
});

test('preventDefault in a host click listener cancels the toggle, like a native checkbox', async () => {
  await mount('<glass-checkbox>Text</glass-checkbox>');
  await page.evaluate(() => document.querySelector('glass-checkbox')!.addEventListener('click', (event) => event.preventDefault()));
  await page.locator('glass-checkbox').click({ position: { x: 4, y: 4 } });
  expect(await checked()).toBe(false);
});

test('the form data has name=value only while on, default value "on"', async () => {
  await mount('<form><glass-checkbox name="a"></glass-checkbox><glass-checkbox name="b" value="yes" checked></glass-checkbox></form>');
  expect(await formData()).toEqual([['b', 'yes']]);
  await page.locator('glass-checkbox[name=a]').click({ position: { x: 4, y: 4 } });
  expect(await formData()).toEqual([
    ['a', 'on'],
    ['b', 'yes'],
  ]);
  await page.locator('glass-checkbox[name=b]').click({ position: { x: 4, y: 4 } });
  expect(await formData()).toEqual([['a', 'on']]);
  // The property takes effect at once, before the next render.
  const direct = await page.evaluate(() => {
    (document.querySelector('glass-checkbox[name=a]') as Cb).checked = false;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(direct).toEqual([]);
});

test('form submit sends the checked boxes in a plain form', async () => {
  await mount('<form action="http://form.test/submit" method="get"><glass-checkbox name="a" checked></glass-checkbox><glass-checkbox name="b"></glass-checkbox></form>');
  await page.route('http://form.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));
  await Promise.all([
    page.waitForURL('http://form.test/submit?a=on'),
    page.evaluate(() => (document.querySelector('form') as HTMLFormElement).requestSubmit()),
  ]);
});

test('form reset goes back to the checked attribute', async () => {
  await mount('<form><glass-checkbox name="a" checked></glass-checkbox><glass-checkbox name="b"></glass-checkbox></form>');
  await page.locator('glass-checkbox[name=a]').click({ position: { x: 4, y: 4 } });
  await page.locator('glass-checkbox[name=b]').click({ position: { x: 4, y: 4 } });
  expect(await formData()).toEqual([['b', 'on']]);
  const after = await page.evaluate(async () => {
    (document.querySelector('form') as HTMLFormElement).reset();
    const boxes = [...document.querySelectorAll('glass-checkbox')] as Cb[];
    await Promise.all(boxes.map((s) => s.updateComplete));
    return {
      checked: boxes.map((s) => s.checked),
      inner: boxes.map((s) => s.shadowRoot!.querySelector('input')!.checked),
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(after).toEqual({ checked: [true, false], inner: [true, false], entries: [['a', 'on']] });
});

test('the state is restored on history navigation', async () => {
  // A real http origin, so the browser keeps form state across navigations. no-store keeps bfcache out of it.
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.glassCheckbox.defineAll()</script>
           <form><glass-checkbox name="a"></glass-checkbox><glass-checkbox name="b" checked></glass-checkbox></form>`
        : '<!doctype html><body>page two';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'Cache-Control': 'no-store' }, body });
  });
  await page.goto('http://form.test/one');
  await page.locator('glass-checkbox[name=a]').click({ position: { x: 4, y: 4 } });
  await page.locator('glass-checkbox[name=b]').click({ position: { x: 4, y: 4 } });
  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-checkbox');
  const restored = await page.evaluate(async () => {
    const boxes = [...document.querySelectorAll('glass-checkbox')] as Cb[];
    await Promise.all(boxes.map((s) => s.updateComplete));
    return {
      checked: boxes.map((s) => s.checked),
      values: boxes.map((s) => s.value),
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(restored).toEqual({ checked: [true, false], values: ['on', 'on'], entries: [['a', 'on']] });
});

test('required: invalid while off (valueMissing, invalid event on the host), valid while on', async () => {
  await mount('<form><glass-checkbox name="a" required></glass-checkbox></form>');
  const result = await page.evaluate(async () => {
    const el = document.querySelector('glass-checkbox') as Cb;
    let invalid = 0;
    el.addEventListener('invalid', () => invalid++);
    const off = { valid: el.checkValidity(), valueMissing: el.validity.valueMissing, invalid };
    el.shadowRoot!.querySelector('input')!.click();
    await el.updateComplete;
    return { off, on: el.checkValidity(), invalid };
  });
  expect(result).toEqual({ off: { valid: false, valueMissing: true, invalid: 1 }, on: true, invalid: 1 });
});

test('mixed: indeterminate is a property and an attribute, shows on the native input and as a state', async () => {
  await mount('<form><glass-checkbox id="a" name="a" indeterminate></glass-checkbox><glass-checkbox id="b" name="b" checked></glass-checkbox></form>');
  const start = await page.evaluate(async () => {
    const a = document.getElementById('a') as Cb;
    const b = document.getElementById('b') as Cb;
    const input = a.shadowRoot!.querySelector('input')!;
    const early = { prop: a.indeterminate, native: input.indeterminate, state: a.matches(':state(indeterminate)') };
    b.indeterminate = true;
    await b.updateComplete;
    return {
      early,
      byProperty: {
        attr: b.hasAttribute('indeterminate'),
        native: b.shadowRoot!.querySelector('input')!.indeterminate,
        state: b.matches(':state(indeterminate)'),
      },
    };
  });
  expect(start.early).toEqual({ prop: true, native: true, state: true });
  expect(start.byProperty).toEqual({ attr: true, native: true, state: true });
  // The form value follows `checked`, not the mixed state (native).
  expect(await formData()).toEqual([['b', 'on']]);
});

test('mixed: a user toggle clears it, the form value follows checked, a form reset leaves it alone', async () => {
  await mount('<form><glass-checkbox name="a" indeterminate></glass-checkbox></form>');
  const log = await page.evaluate(async () => {
    const el = document.querySelector('glass-checkbox') as Cb;
    const seen: string[] = [];
    // `indeterminate` is already clear in the input listener (native).
    el.addEventListener('input', () => seen.push(`input:${el.checked}:${el.indeterminate}`));
    el.addEventListener('change', () => seen.push(`change:${el.checked}:${el.indeterminate}`));
    el.shadowRoot!.querySelector('input')!.click();
    await el.updateComplete;
    return {
      seen,
      attr: el.hasAttribute('indeterminate'),
      state: el.matches(':state(indeterminate)'),
      native: el.shadowRoot!.querySelector('input')!.indeterminate,
    };
  });
  expect(log).toEqual({ seen: ['input:true:false', 'change:true:false'], attr: false, state: false, native: false });
  expect(await formData()).toEqual([['a', 'on']]);
  // A reset does not set or clear the mixed state.
  const afterReset = await page.evaluate(async () => {
    const el = document.querySelector('glass-checkbox') as Cb;
    el.indeterminate = true;
    await el.updateComplete;
    (document.querySelector('form') as HTMLFormElement).reset();
    await el.updateComplete;
    return { checked: el.checked, indeterminate: el.indeterminate };
  });
  expect(afterReset).toEqual({ checked: false, indeterminate: true });
});

test('mixed: the accessibility tree reads a mixed checkbox', async () => {
  await mount('<glass-checkbox indeterminate>Some</glass-checkbox>');
  const snapshot = await page.locator('glass-checkbox').ariaSnapshot();
  expect(snapshot).toContain('checkbox "Some"');
  expect(snapshot).toContain('[checked=mixed]');
});

test('a disabled fieldset disables it: no toggle, nothing in the form data', async () => {
  await mount('<form><fieldset id="f" disabled><glass-checkbox name="a" checked></glass-checkbox></fieldset></form>');
  expect(await page.evaluate(() => (document.querySelector('glass-checkbox') as Cb).matches(':state(disabled)'))).toBe(true);
  expect(await formData()).toEqual([]);
  await page.locator('glass-checkbox').click({ force: true });
  expect(await checked()).toBe(true);
  await page.evaluate(() => ((document.getElementById('f') as HTMLFieldSetElement).disabled = false));
  expect(await formData()).toEqual([['a', 'on']]);
  await page.locator('glass-checkbox').click({ position: { x: 4, y: 4 } });
  expect(await checked()).toBe(false);
});

test('disabled and on or mixed dims less than disabled and off, so the mark stays visible on a dark page', async () => {
  await mount('<glass-checkbox disabled></glass-checkbox><glass-checkbox disabled checked></glass-checkbox><glass-checkbox disabled indeterminate></glass-checkbox>');
  const opacity = await page.evaluate(() => [...document.querySelectorAll('glass-checkbox')].map((el) => Number(getComputedStyle(el).opacity)));
  expect(opacity).toEqual([0.5, 0.75, 0.75]);
});

test('disabled uses the disabled opacity token, and a disabled checkbox ignores a click', async () => {
  await mount('<glass-checkbox disabled>Text</glass-checkbox>');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-checkbox')!).opacity)).toBe('0.5');
  await page.locator('glass-checkbox').click({ force: true });
  expect(await checked()).toBe(false);
});

test('platform sizes: 16 on macOS, 22 on iOS, the same macOS look', async () => {
  await mount('<glass-checkbox platform="macos"></glass-checkbox><glass-checkbox platform="ios"></glass-checkbox>');
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('glass-checkbox')].map((el) => {
      const box = el.shadowRoot!.querySelector('.box')!.getBoundingClientRect();
      return [box.width, box.height, getComputedStyle(el.shadowRoot!.querySelector('.box')!).borderRadius];
    }),
  );
  expect(sizes[0]![0]).toBe(16);
  expect(sizes[0]![1]).toBe(16);
  expect(sizes[1]![0]).toBe(22);
  expect(sizes[1]![1]).toBe(22);
  // A rounded square on both, not a circle.
  expect(parseFloat(sizes[1]![2] as string)).toBeLessThan(11);
});

test('the label takes no room until the default slot holds something', async () => {
  await mount('<glass-checkbox id="a"></glass-checkbox><glass-checkbox id="b">Text</glass-checkbox>');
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

test('light and dark: the off box and the on fill follow the colour scheme', async () => {
  await mount('<div style="color-scheme: light dark"><glass-checkbox></glass-checkbox><glass-checkbox checked></glass-checkbox></div>');
  const read = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-checkbox')].map((el) => {
        const box = el.shadowRoot!.querySelector('.box')!;
        return [getComputedStyle(box).backgroundColor, getComputedStyle(box, '::before').backgroundColor];
      }),
    );
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await read();
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await read();
  // The off box is white in light and a faint tint in dark; the accent fill exists in both.
  expect(light[0]![0]).toBe('rgb(255, 255, 255)');
  expect(dark[0]![0]).not.toBe(light[0]![0]);
  expect(light[1]![1]).not.toBe('rgba(0, 0, 0, 0)');
  expect(dark[1]![1]).not.toBe('rgba(0, 0, 0, 0)');
});

test('Increase Contrast: a strong edge in the label colour', async () => {
  await mount('<glass-checkbox></glass-checkbox>');
  const before = await style('.box', ['box-shadow']);
  await page.evaluate(() => window.glassCheckbox.configure({ contrast: 'more' }));
  await page.waitForFunction(() => (document.querySelector('glass-checkbox') as HTMLElement).matches(':state(more-contrast)'));
  const after = await style('.box', ['box-shadow']);
  expect(after['box-shadow']).not.toBe(before['box-shadow']);
  // Four hairlines of inset edge (the hairline is 0.5px).
  expect(after['box-shadow']).toContain('inset');
  expect(after['box-shadow']).toMatch(/\b2px\b/);
});

test('forced colours: the on fill is Highlight and the mark HighlightText', async () => {
  await mount('<glass-checkbox checked></glass-checkbox>');
  await page.emulateMedia({ forcedColors: 'active' });
  const result = await page.evaluate(() => {
    const probe = (color: string, property: 'backgroundColor' | 'color') => {
      const element = document.createElement('div');
      element.style[property] = color;
      document.body.append(element);
      return getComputedStyle(element)[property];
    };
    const box = document.querySelector('glass-checkbox')!.shadowRoot!.querySelector('.box')!;
    return {
      highlight: probe('Highlight', 'backgroundColor'),
      highlightText: probe('HighlightText', 'color'),
      fill: getComputedStyle(box, '::before').backgroundColor,
      mark: getComputedStyle(box.querySelector('.mark-check')!).stroke,
    };
  });
  expect(result.fill).toBe(result.highlight);
  expect(result.mark).toBe(result.highlightText);
});

test('forced colours: off, on and mixed look different (the Highlight fill and the mark show only when on or mixed)', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-checkbox motion="none"></glass-checkbox><glass-checkbox motion="none" checked></glass-checkbox><glass-checkbox motion="none" indeterminate></glass-checkbox>');
  const look = await page.evaluate(() =>
    [...document.querySelectorAll('glass-checkbox')].map((el) => {
      const box = el.shadowRoot!.querySelector('.box')!;
      const mark = box.querySelector(el.matches(':state(indeterminate)') ? '.mark-dash' : '.mark-check')!;
      return { fill: getComputedStyle(box, '::before').opacity, mark: getComputedStyle(mark).opacity };
    }),
  );
  expect(look[0]).toEqual({ fill: '0', mark: '0' });
  expect(look[1]).toEqual({ fill: '1', mark: '1' });
  expect(look[2]).toEqual({ fill: '1', mark: '1' });
});

test('on touch the input grows to the hit target and the box keeps its size', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-checkbox platform="macos"></glass-checkbox>');
  const sizes = await page.evaluate(() => {
    const el = document.querySelector('glass-checkbox')!;
    return {
      box: el.shadowRoot!.querySelector('.box')!.getBoundingClientRect().height,
      input: el.shadowRoot!.querySelector('input')!.getBoundingClientRect().height,
      coarse: matchMedia('(pointer: coarse)').matches,
    };
  });
  expect(sizes.box).toBe(16);
  if (sizes.coarse) expect(sizes.input).toBeGreaterThanOrEqual(44);
  else expect(sizes.input).toBe(16);
});

test('on touch the grown input is centred on the box, in both axes', async () => {
  await context.close();
  context = await browser.newContext({ hasTouch: true, isMobile: engineName !== 'firefox' });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount('<glass-checkbox platform="macos"></glass-checkbox>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-checkbox')!.shadowRoot!;
    const box = root.querySelector('.box')!.getBoundingClientRect();
    const input = root.querySelector('input')!.getBoundingClientRect();
    return {
      coarse: matchMedia('(pointer: coarse)').matches,
      dx: input.left + input.width / 2 - (box.left + box.width / 2),
      dy: input.top + input.height / 2 - (box.top + box.height / 2),
    };
  });
  if (!result.coarse) return;
  expect(Math.abs(result.dx)).toBeLessThan(0.5);
  expect(Math.abs(result.dy)).toBeLessThan(0.5);
});

test('motion: the fill follows checked, at once with motion="none", as a fade with Reduce Motion', async () => {
  await mount('<glass-checkbox id="n" motion="none"></glass-checkbox><glass-checkbox id="r" motion="reduced"></glass-checkbox>');
  const fill = (id: string) =>
    page.evaluate(
      (i) => parseFloat((document.getElementById(i)!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-checkbox-fill')),
      id,
    );
  expect(await fill('n')).toBe(0);
  await page.evaluate(() => ((document.getElementById('n') as Cb).checked = true));
  expect(await fill('n')).toBe(1);
  await page.evaluate(() => ((document.getElementById('r') as Cb).checked = true));
  // A fade, not a jump: it ends at 1 after a few frames.
  await page.waitForFunction(
    () =>
      parseFloat((document.getElementById('r')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-checkbox-fill')) === 1,
  );
  // The mixed state fills too.
  await page.evaluate(() => ((document.getElementById('n') as Cb).checked = false));
  await page.evaluate(() => ((document.getElementById('n') as Cb).indeterminate = true));
  await page.waitForFunction(
    () =>
      parseFloat((document.getElementById('n')!.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-checkbox-fill')) === 1,
  );
});

test('the initial state needs no animation: a checked box is filled right after the first render', async () => {
  await mount('<glass-checkbox checked></glass-checkbox><glass-checkbox indeterminate></glass-checkbox>');
  const fills = await page.evaluate(() =>
    [...document.querySelectorAll('glass-checkbox')].map((el) =>
      parseFloat((el.shadowRoot!.querySelector('.base') as HTMLElement).style.getPropertyValue('--glass-checkbox-fill')),
    ),
  );
  expect(fills).toEqual([1, 1]);
});

test('axe finds nothing on labelled checkboxes: off, on, mixed', async () => {
  await mount(
    '<main><h1>Settings</h1><glass-checkbox>Off</glass-checkbox><glass-checkbox checked>On</glass-checkbox><glass-checkbox indeterminate>Mixed</glass-checkbox></main>',
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'checkbox test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('validity is current in the task: required then checkValidity', async () => {
  const result = await page.evaluate(async () => {
    window.glassCheckbox.defineAll();
    document.body.innerHTML = '<form><glass-checkbox id="a" required></glass-checkbox><glass-checkbox id="b"></glass-checkbox></form>';
    const form = document.querySelector('form')!;
    const a = document.getElementById('a') as Cb;
    const b = document.getElementById('b') as Cb;
    const before = form.checkValidity();
    a.checked = true;
    const afterOn = form.checkValidity();
    b.required = true;
    const sameTask = b.checkValidity();
    return { before, afterOn, sameTask };
  });
  expect(result).toEqual({ before: false, afterOn: true, sameTask: false });
});

test('removing the value attribute of a checked checkbox sends "on", as a native one does', async () => {
  await mount('<form><glass-checkbox name="a" value="x" checked></glass-checkbox></form>');
  expect(await formData()).toEqual([['a', 'x']]);
  const after = await page.evaluate(async () => {
    const el = document.querySelector('glass-checkbox') as Cb;
    el.removeAttribute('value');
    await el.updateComplete;
    return [...new FormData(document.querySelector('form')!).entries()];
  });
  expect(after).toEqual([['a', 'on']]);
});
