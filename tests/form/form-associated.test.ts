// Runs FormAssociatedMixin in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, beforeAll, beforeEach, afterEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type TestField = InstanceType<typeof window.GlassTestField> & { required: boolean };

declare global {
  interface Window {
    __defineCalls: number;
  }
}

let browser: Browser;
let page: Page;
let code: string;

beforeAll(async () => {
  // The fixture is bundled with Vite, the same tool as the package build.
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

beforeEach(async () => {
  page = await browser.newPage();
  // Count customElements.define calls from before the core module loads.
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    const original = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      original(...args);
    };
  });
  await page.goto('about:blank'); // init scripts run on navigation
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

/** Defines the field and puts the markup in the body. Returns after the field rendered. */
async function mount(markup: string) {
  await page.evaluate(async (html) => {
    window.defineTestField();
    document.body.innerHTML = html;
    await Promise.all([...document.querySelectorAll<TestField>('glass-test-field')].map((el) => el.updateComplete));
  }, markup);
}

test('importing registers nothing; define registers once', async () => {
  const result = await page.evaluate(() => {
    const afterImport = window.__defineCalls;
    window.defineTestField();
    window.defineTestField();
    return {
      afterImport,
      afterDefine: window.__defineCalls,
      registered: customElements.get('glass-test-field') === window.GlassTestField,
    };
  });
  expect(result).toEqual({ afterImport: 0, afterDefine: 1, registered: true });
});

test('submits inside a plain form: typed value, set value, and a real submit', async () => {
  await mount('<form><glass-test-field name="city"></glass-test-field></form>');
  const read = () =>
    page.evaluate(() => {
      const form = document.querySelector('form')!;
      return [...new FormData(form).entries()];
    });
  expect(await read()).toEqual([['city', '']]);

  await page.locator('glass-test-field input').fill('Oslo');
  expect(await read()).toEqual([['city', 'Oslo']]);

  const afterSet = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    el.value = 'Bergen';
    await el.updateComplete;
    return {
      entries: [...new FormData(document.querySelector('form')!).entries()],
      inner: el.shadowRoot!.querySelector('input')!.value,
      form: el.form === document.querySelector('form'),
    };
  });
  expect(afterSet).toEqual({ entries: [['city', 'Bergen']], inner: 'Bergen', form: true });

  const submitted = await page.evaluate(() => {
    const form = document.querySelector('form')!;
    const entries: [string, FormDataEntryValue][] = [];
    let count = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      count++;
      entries.push(...new FormData(form, event.submitter).entries());
    });
    form.requestSubmit();
    return { count, entries };
  });
  expect(submitted).toEqual({ count: 1, entries: [['city', 'Bergen']] });
});

test('a disabled control is left out of the form data and its inner input is disabled', async () => {
  await mount(`
    <form>
      <glass-test-field name="own" value="a" disabled></glass-test-field>
      <fieldset disabled><glass-test-field name="fieldset" value="b"></glass-test-field></fieldset>
      <glass-test-field name="free" value="c"></glass-test-field>
    </form>`);
  const result = await page.evaluate(async () => {
    const fields = [...document.querySelectorAll<TestField>('glass-test-field')];
    await Promise.all(fields.map((el) => el.updateComplete));
    return {
      entries: [...new FormData(document.querySelector('form')!).entries()],
      innerDisabled: fields.map((el) => el.shadowRoot!.querySelector('input')!.disabled),
      states: fields.map((el) => el.matches(':state(disabled)')),
    };
  });
  expect(result).toEqual({
    entries: [['free', 'c']],
    innerDisabled: [true, true, false],
    states: [true, true, false],
  });
});

test('the value attribute is the default; reset brings it back', async () => {
  await mount('<form><glass-test-field name="n" value="start"></glass-test-field></form>');
  await page.locator('glass-test-field input').fill('typed');
  const typed = await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    return { value: el.value, defaultValue: el.defaultValue, attr: el.getAttribute('value') };
  });
  expect(typed).toEqual({ value: 'typed', defaultValue: 'start', attr: 'start' });

  const reset = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    form.reset();
    await el.updateComplete;
    return {
      value: el.value,
      inner: el.shadowRoot!.querySelector('input')!.value,
      entries: [...new FormData(form).entries()],
    };
  });
  expect(reset).toEqual({ value: 'start', inner: 'start', entries: [['n', 'start']] });
});

test('restores the value on history navigation, and labels returns the label', async () => {
  // A real http origin, so the browser keeps form state across navigations. no-store keeps bfcache out of it.
  await page.route('http://form.test/**', (route) => {
    const url = new URL(route.request().url());
    const body =
      url.pathname === '/one'
        ? `<!doctype html><body><script>${code}</script><script>window.defineTestField()</script>
           <form><label for="f">Label</label><glass-test-field id="f" name="n"></glass-test-field></form>`
        : '<!doctype html><body>page two';
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      headers: { 'Cache-Control': 'no-store' },
      body,
    });
  });
  await page.goto('http://form.test/one');
  await page.locator('glass-test-field input').fill('kept');
  const labels = await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    return [...el.labels].map((label) => (label as HTMLLabelElement).tagName);
  });
  expect(labels).toEqual(['LABEL']);

  await page.goto('http://form.test/two');
  await page.goBack();
  await page.waitForSelector('glass-test-field');
  const restored = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    await el.updateComplete;
    return {
      value: el.value,
      inner: el.shadowRoot!.querySelector('input')!.value,
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(restored).toEqual({ value: 'kept', inner: 'kept', entries: [['n', 'kept']] });
});

test('formStateRestoreCallback sets the value from a string state', async () => {
  await mount('<form><glass-test-field name="n"></glass-test-field></form>');
  const result = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    el.formStateRestoreCallback('x', 'restore');
    el.formStateRestoreCallback(null, 'restore'); // not a string: ignored
    await el.updateComplete;
    return [el.value, new FormData(document.querySelector('form')!).get('n')];
  });
  expect(result).toEqual(['x', 'x']);
});

test('validates, reports invalid once on the host, and blocks a submit', async () => {
  await mount('<form><glass-test-field name="n" required></glass-test-field></form>');
  const result = await page.evaluate(() => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    let invalid = 0;
    let submits = 0;
    el.addEventListener('invalid', () => invalid++);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submits++;
    });
    const check = el.checkValidity();
    const afterCheck = invalid;
    const missing = el.validity.valueMissing;
    form.requestSubmit();
    return { check, afterCheck, missing, afterSubmit: invalid, submits, willValidate: el.willValidate };
  });
  expect(result).toEqual({
    check: false,
    afterCheck: 1,
    missing: true,
    afterSubmit: 2,
    submits: 0,
    willValidate: true,
  });

  await page.locator('glass-test-field input').fill('ok');
  const after = await page.evaluate(() => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    let submits = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submits++;
    });
    form.requestSubmit();
    return { valid: el.checkValidity(), submits };
  });
  expect(after).toEqual({ valid: true, submits: 1 });
});

test('setCustomValidity makes it invalid, and an empty string clears it', async () => {
  await mount('<form><glass-test-field name="n"></glass-test-field></form>');
  const result = await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    el.setCustomValidity('x');
    const bad = { valid: el.checkValidity(), custom: el.validity.customError, message: el.validationMessage };
    el.setCustomValidity('');
    const good = { valid: el.checkValidity(), custom: el.validity.customError, message: el.validationMessage };
    return { bad, good };
  });
  expect(result).toEqual({
    bad: { valid: false, custom: true, message: 'x' },
    good: { valid: true, custom: false, message: '' },
  });
});

test('a custom message set before the first render stays after it', async () => {
  await mount('<form></form>');
  const result = await page.evaluate(async () => {
    const el = document.createElement('glass-test-field') as TestField;
    el.setCustomValidity('early');
    document.querySelector('form')!.append(el);
    await el.updateComplete;
    return { valid: el.checkValidity(), custom: el.validity.customError, message: el.validationMessage };
  });
  expect(result).toEqual({ valid: false, custom: true, message: 'early' });
});

test('fires only native events: one input and one change per edit, no custom events', async () => {
  await mount('<form><glass-test-field name="n"></glass-test-field></form>');
  await page.evaluate(() => {
    type Seen = { type: string; ctor: string; bubbles: boolean; trusted: boolean; where: string };
    const dispatched: { type: string; ctor: string }[] = [];
    const seen: Seen[] = [];
    const original = EventTarget.prototype.dispatchEvent;
    EventTarget.prototype.dispatchEvent = function (this: EventTarget, event: Event) {
      if (this === el) dispatched.push({ type: event.type, ctor: event.constructor.name });
      return original.call(this, event);
    };
    const el = document.querySelector<TestField>('glass-test-field')!;
    for (const type of ['input', 'change', 'invalid']) {
      el.addEventListener(type, (event) => {
        seen.push({
          type,
          ctor: event.constructor.name,
          bubbles: event.bubbles,
          trusted: event.isTrusted,
          where: 'host',
        });
      });
      document.addEventListener(
        type,
        (event) => {
          seen.push({
            type,
            ctor: event.constructor.name,
            bubbles: event.bubbles,
            trusted: event.isTrusted,
            where: 'document',
          });
        },
        true,
      );
    }
    Object.assign(window, { __dispatched: dispatched, __seen: seen });
  });
  await page.locator('glass-test-field input').pressSequentially('a');
  await page.locator('glass-test-field input').blur();

  const { dispatched, seen } = await page.evaluate(() => {
    const w = window as unknown as { __dispatched: unknown[]; __seen: unknown[] };
    return { dispatched: w.__dispatched, seen: w.__seen };
  });
  // Only one script-made event, the `change`, and it is a plain Event.
  expect(dispatched).toEqual([{ type: 'change', ctor: 'Event' }]);
  const host = (seen as { type: string; ctor: string; bubbles: boolean; trusted: boolean; where: string }[]).filter(
    (entry) => entry.where === 'host',
  );
  expect(host).toEqual([
    { type: 'input', ctor: 'InputEvent', bubbles: true, trusted: true, where: 'host' },
    { type: 'change', ctor: 'Event', bubbles: true, trusted: false, where: 'host' },
  ]);
  const types = (seen as { type: string }[]).map((entry) => entry.type);
  expect(types.filter((type) => type === 'input')).toHaveLength(2); // document (capture) + host
  expect(types.filter((type) => type === 'invalid')).toHaveLength(0);
});

test('host.value is already updated when an outside input listener runs', async () => {
  await mount('<glass-test-field name="n"></glass-test-field>');
  await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    const values: string[] = [];
    el.addEventListener('input', () => values.push(el.value));
    document.addEventListener('input', () => values.push(`doc:${el.value}`));
    Object.assign(window, { __values: values });
  });
  await page.locator('glass-test-field input').pressSequentially('ab');
  const values = await page.evaluate(() => (window as unknown as { __values: string[] }).__values);
  expect(values).toEqual(['a', 'doc:a', 'ab', 'doc:ab']);
});

test('setCustomValidity on a disabled control (own or fieldset) does not throw', async () => {
  await mount(`
    <form>
      <glass-test-field name="own" disabled required></glass-test-field>
      <fieldset disabled><glass-test-field name="fs" required></glass-test-field></fieldset>
    </form>`);
  const result = await page.evaluate(async () => {
    const fields = [...document.querySelectorAll<TestField>('glass-test-field')];
    const errors: string[] = [];
    for (const el of fields) {
      try {
        el.setCustomValidity('x');
        el.requestUpdate();
        await el.updateComplete;
      } catch (error) {
        errors.push(String(error));
      }
    }
    return { errors, willValidate: fields.map((el) => el.willValidate), valid: fields.map((el) => el.checkValidity()) };
  });
  expect(result).toEqual({ errors: [], willValidate: [false, false], valid: [true, true] });
});

test('toggling a fieldset disabled at runtime updates form data, inner input and state', async () => {
  await mount('<form><fieldset><glass-test-field name="n" value="v"></glass-test-field></fieldset></form>');
  const result = await page.evaluate(async () => {
    const form = document.querySelector('form')!;
    const fieldset = document.querySelector('fieldset')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    const snap = async () => {
      await el.updateComplete;
      return {
        entries: [...new FormData(form).entries()],
        inner: el.shadowRoot!.querySelector('input')!.disabled,
        state: el.matches(':state(disabled)'),
      };
    };
    const before = await snap();
    fieldset.disabled = true;
    const off = await snap();
    fieldset.disabled = false;
    const on = await snap();
    return { before, off, on };
  });
  const enabled: typeof result.before = { entries: [['n', 'v']], inner: false, state: false };
  expect(result.before).toEqual(enabled);
  expect(result.off).toEqual({ entries: [], inner: true, state: true });
  expect(result.on).toEqual(enabled);
});

test('reportValidity returns false and fires one invalid on the host', async () => {
  await mount('<form><glass-test-field name="n" required></glass-test-field></form>');
  const result = await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    let invalid = 0;
    el.addEventListener('invalid', () => invalid++);
    const empty = el.reportValidity();
    const afterEmpty = invalid;
    el.value = 'x';
    return { empty, afterEmpty };
  });
  expect(result).toEqual({ empty: false, afterEmpty: 1 });
  const filled = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    await el.updateComplete;
    return el.reportValidity();
  });
  expect(filled).toBe(true);
});

test('a value set before define() is used after the upgrade', async () => {
  const result = await page.evaluate(async () => {
    document.body.innerHTML = '<form><glass-test-field name="n"></glass-test-field></form>';
    const el = document.querySelector('glass-test-field') as unknown as { value: string };
    el.value = 'early';
    window.defineTestField();
    const field = document.querySelector<TestField>('glass-test-field')!;
    await field.updateComplete;
    return {
      own: Object.hasOwn(field, 'value'),
      value: field.value,
      inner: field.shadowRoot!.querySelector('input')!.value,
      entries: [...new FormData(document.querySelector('form')!).entries()],
    };
  });
  expect(result).toEqual({ own: false, value: 'early', inner: 'early', entries: [['n', 'early']] });
});

test('typing renders again with value in the changed map', async () => {
  await mount('<glass-test-field></glass-test-field>');
  const before = await page.evaluate(() => document.querySelector<TestField>('glass-test-field')!.valueUpdates);
  await page.locator('glass-test-field input').fill('hi');
  const result = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    await el.updateComplete;
    return { echo: el.shadowRoot!.querySelector('#echo')!.textContent, updates: el.valueUpdates };
  });
  expect(result.echo).toBe('hi');
  expect(result.updates).toBeGreaterThan(before);
});

test('set, reset and restore update form data and validity synchronously', async () => {
  await mount('<form><glass-test-field name="n" value="start" required></glass-test-field></form>');
  const result = await page.evaluate(() => {
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    const entries = () => [...new FormData(form).entries()];
    const submitted: [string, FormDataEntryValue][][] = [];
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitted.push([...new FormData(form).entries()]);
    });

    el.value = 'Bergen';
    form.requestSubmit();
    const afterSet = entries();

    el.value = '';
    const emptyValid = el.checkValidity();
    el.value = 'x';
    const filledValid = el.checkValidity();

    form.reset();
    const afterReset = { entries: entries(), inner: el.shadowRoot!.querySelector('input')!.value };

    el.formStateRestoreCallback('restored', 'restore');
    const afterRestore = { entries: entries(), valid: el.checkValidity() };
    el.formStateRestoreCallback('', 'restore');
    const restoredEmptyValid = el.checkValidity();

    return { submitted, afterSet, emptyValid, filledValid, afterReset, afterRestore, restoredEmptyValid };
  });
  expect(result).toEqual({
    submitted: [[['n', 'Bergen']]],
    afterSet: [['n', 'Bergen']],
    emptyValid: false,
    filledValid: true,
    afterReset: { entries: [['n', 'start']], inner: 'start' },
    afterRestore: { entries: [['n', 'restored']], valid: true },
    restoredEmptyValid: false,
  });
});

test('a readonly attribute on the host bars it from validation', async () => {
  await mount('<form><glass-test-field name="n" required readonly></glass-test-field></form>');
  const result = await page.evaluate(() => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    return { willValidate: el.willValidate, valid: el.checkValidity() };
  });
  expect(result).toEqual({ willValidate: false, valid: true });
});

test('the form value is set on insertion, in the same task', async () => {
  const result = await page.evaluate(() => {
    window.defineTestField();
    document.body.innerHTML = '<form><glass-test-field name="n" value="v"></glass-test-field></form>';
    return { entries: [...new FormData(document.querySelector('form')!).entries()] };
  });
  expect(result).toEqual({ entries: [['n', 'v']] });
});

test('validity is right in the task that inserted the control, before the microtask render', async () => {
  const result = await page.evaluate(() => {
    window.defineTestField();
    document.body.innerHTML = '<form><glass-test-field name="n" required></glass-test-field></form>';
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    return { form: form.checkValidity(), valueMissing: el.validity.valueMissing };
  });
  expect(result).toEqual({ form: false, valueMissing: true });
});

test('required set in the same task as checkValidity is seen, before and after the first render', async () => {
  const result = await page.evaluate(async () => {
    window.defineTestField();
    document.body.innerHTML = '<form><glass-test-field name="n"></glass-test-field></form>';
    const form = document.querySelector('form')!;
    const el = document.querySelector<TestField>('glass-test-field')!;
    el.required = true;
    const beforeRender = el.checkValidity();
    await el.updateComplete;
    el.required = false;
    const cleared = el.checkValidity();
    el.required = true;
    const afterRender = el.checkValidity();
    const reported = el.reportValidity();
    // A control that is not in a form yet: set before it is connected.
    const loose = document.createElement('glass-test-field') as TestField;
    loose.required = true;
    document.body.append(loose);
    return { beforeRender, cleared, afterRender, reported, loose: loose.checkValidity(), form: form.checkValidity() };
  });
  expect(result).toEqual({ beforeRender: false, cleared: true, afterRender: false, reported: false, loose: false, form: false });
});

test('removing the value attribute makes the value the empty text, not null, and the form entry stays an empty string', async () => {
  await mount('<form><glass-test-field name="n" value="x"></glass-test-field></form>');
  const result = await page.evaluate(async () => {
    const el = document.querySelector<TestField>('glass-test-field')!;
    el.removeAttribute('value');
    await el.updateComplete;
    return { value: el.value, data: new FormData(el.closest('form')!).get('n') };
  });
  expect(result).toEqual({ value: '', data: '' });
});
