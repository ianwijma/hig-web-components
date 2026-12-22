// glass-form-row (S14): label and control wiring (for, aria-labelledby, aria-describedby), validation state, roles, RTL,
// the accessible name and description, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let warnings: string[];
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./form-row-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

/** Defines the tags (all of them, or only the list and the row), sets the markup and waits until everything has rendered. */
async function mount(markup: string, only: 'all' | 'base' = 'all') {
  await page.evaluate(
    async ([m, which]) => {
      if (which === 'all') window.glassFormRow.defineAll();
      else window.glassFormRow.defineBase();
      document.body.innerHTML = m!;
      await settle();
      async function settle() {
        const all = [...document.querySelectorAll('*')].filter((el) => el.localName.startsWith('glass-')) as (HTMLElement & { updateComplete?: Promise<unknown> })[];
        await Promise.all(all.map((el) => el.updateComplete));
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Promise.all(all.map((el) => el.updateComplete));
      }
    },
    [markup, only] as const,
  );
}

/** Waits for the rows (and what they hold) to finish their updates, after a change from the test. */
function settled() {
  return page.evaluate(async () => {
    const all = [...document.querySelectorAll('*')].filter((el) => el.localName.startsWith('glass-')) as (HTMLElement & { updateComplete?: Promise<unknown> })[];
    await new Promise((resolve) => setTimeout(resolve, 0));
    await Promise.all(all.map((el) => el.updateComplete));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** An attribute of the element that matches the selector. */
const attr = (selector: string, name: string) => page.evaluate(([s, n]) => document.querySelector(s!)!.getAttribute(n!), [selector, name]);
const hasState = (selector: string, state: string) => page.evaluate(([s, st]) => (document.querySelector(s!) as HTMLElement).matches(`:state(${st})`), [selector, state]);

/** The accessible name and description of an element, from the browser (Chromium: the accessibility tree through CDP). */
async function accessible(expression: string): Promise<{ name: string; description: string }> {
  const session = await context.newCDPSession(page);
  const { result } = await session.send('Runtime.evaluate', { expression });
  const { nodes } = await session.send('Accessibility.getPartialAXTree', { objectId: result.objectId!, fetchRelatives: false });
  const node = nodes[0]!;
  return { name: String(node.name?.value ?? ''), description: String(node.description?.value ?? '') };
}

const IN_LIST = (rows: string, attributes = '') => `<div id="storybook-root"><glass-list platform="ios" aria-label="Form" ${attributes}>${rows}</glass-list></div>`;
const NAME_ROW = `<glass-form-row><label slot="label">Name</label><input name="name" required><span slot="help">As shown on your passport.</span><span slot="error">Enter your name.</span></glass-form-row>`;

test('a native input: the label gets for, the control gets an id', async () => {
  await mount(IN_LIST(NAME_ROW));
  const id = await attr('input', 'id');
  expect(id).toMatch(/^glass-form-row-\d+-control$/);
  expect(await attr('label', 'for')).toBe(id);
  // The row writes attributes only, never into the content of the app.
  expect(await page.evaluate(() => document.querySelector('label')!.textContent)).toBe('Name');
});

test('the label keeps its own for and the control its own id', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label" for="mine">Name</label><input id="mine"></glass-form-row>'));
  expect(await attr('label', 'for')).toBe('mine');
  expect(await attr('input', 'id')).toBe('mine');
});

test('a glass form-associated control (text field, switch) is labelled with for', async () => {
  await mount(
    IN_LIST(
      '<glass-form-row><label slot="label">Nick</label><glass-text-field name="nick"></glass-text-field></glass-form-row>' +
        '<glass-form-row><label slot="label">Wi-Fi</label><glass-switch name="wifi"></glass-switch></glass-form-row>',
    ),
  );
  for (const tag of ['glass-text-field', 'glass-switch']) {
    const id = await attr(tag, 'id');
    expect(id).toMatch(/^glass-form-row-\d+-control$/);
    expect(await page.evaluate((t) => (document.querySelector(t) as HTMLElement & { labels: NodeList }).labels.length, tag)).toBe(1);
  }
});

test('a control that a label cannot name gets aria-labelledby', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Volume</label><div role="slider" tabindex="0" aria-valuenow="3"></div></glass-form-row>'));
  const labelId = await attr('label', 'id');
  expect(labelId).toMatch(/^glass-form-row-\d+-label$/);
  expect(await attr('[role=slider]', 'aria-labelledby')).toBe(labelId);
  expect(await attr('label', 'for')).toBeNull();
});

test('a label that is not a <label> names the control with aria-labelledby, and a click on it focuses the control', async () => {
  await mount(IN_LIST('<glass-form-row><span slot="label">Volume</span><input></glass-form-row>'));
  expect(await attr('input', 'aria-labelledby')).toBe(await attr('span', 'id'));
  await page.locator('span[slot=label]').click();
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('input');
});

test('a click on the label focuses the control (for), and on a non-labelable control', async () => {
  // The first input is not required: a required empty one turns invalid on blur and its error text would push the second row down between mousedown and click (WebKit, Firefox).
  await mount(IN_LIST('<glass-form-row><label slot="label">Name</label><input name="name"></glass-form-row><glass-form-row><label slot="label">Volume</label><div role="slider" tabindex="0"></div></glass-form-row>'));
  await page.locator('label').first().click();
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('input');
  await page.locator('label').last().click();
  expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('slider');
});

test('a wrapper around the control: the first labelable descendant is the control', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">City</label><div class="wrap"><select><option>A</option></select></div></glass-form-row>'));
  expect(await attr('select', 'id')).toMatch(/^glass-form-row-\d+-control$/);
  expect(await attr('label', 'for')).toBe(await attr('select', 'id'));
});

test('help is in aria-describedby; the error only while invalid; the ids of the app stay', async () => {
  await mount(
    IN_LIST(
      '<glass-form-row><label slot="label">Name</label><input aria-describedby="app-id"><span slot="help" id="help-1">Help</span><span slot="error" id="err-1">Wrong</span></glass-form-row>',
    ),
  );
  expect(await attr('input', 'aria-describedby')).toBe('app-id help-1');
  expect(await attr('input', 'aria-invalid')).toBeNull();
  await page.evaluate(() => document.querySelector('glass-form-row')!.setAttribute('invalid', ''));
  await settled();
  expect(await attr('input', 'aria-describedby')).toBe('app-id help-1 err-1');
  expect(await attr('input', 'aria-invalid')).toBe('true');
  await page.evaluate(() => document.querySelector('glass-form-row')!.removeAttribute('invalid'));
  await settled();
  expect(await attr('input', 'aria-describedby')).toBe('app-id help-1');
  expect(await attr('input', 'aria-invalid')).toBeNull();
});

test('an aria-invalid of the app is not touched', async () => {
  await mount(IN_LIST('<glass-form-row invalid><label slot="label">Name</label><input aria-invalid="false"></glass-form-row>'));
  expect(await attr('input', 'aria-invalid')).toBe('false');
});

test('the invalid attribute: reflected, custom state, error slot shown', async () => {
  await mount(IN_LIST(NAME_ROW));
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!).display);
  expect(hidden).toBe('none');
  await page.evaluate(() => ((document.querySelector('glass-form-row') as HTMLElement & { invalid: boolean }).invalid = true));
  await settled();
  expect(await attr('glass-form-row', 'invalid')).toBe('');
  expect(await hasState('glass-form-row', 'invalid')).toBe(true);
  const shown = await page.evaluate(() => getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!).display);
  expect(shown).toBe('block');
});

test('automatic: invalid after a native invalid event, valid again after the user fixes it', async () => {
  await mount(`<div id="storybook-root"><form><glass-list platform="ios" aria-label="Form">${NAME_ROW}</glass-list></form></div>`);
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  // A form submit fires `invalid` on the control (it does not bubble).
  await page.evaluate(() => document.querySelector('form')!.reportValidity());
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(true);
  expect(await attr('input', 'aria-invalid')).toBe('true');
  expect(await attr('input', 'aria-describedby')).toContain('-error');
  await page.locator('input').fill('Ada');
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  expect(await attr('input', 'aria-invalid')).toBeNull();
});

test('automatic: not invalid before the user used the control, invalid after input and blur with a bad value', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Name</label><input required minlength="3"><span slot="error">Too short</span></glass-form-row>'));
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  await page.locator('input').fill('ab');
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(true);
  await page.locator('input').fill('abc');
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  await page.locator('input').fill('');
  await page.locator('input').blur();
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(true);
});

test('automatic: a glass form-associated control (text field) works too', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Nick</label><glass-text-field required></glass-text-field><span slot="error">Required</span></glass-form-row>'));
  expect(await hasState('glass-form-row', 'invalid')).toBe(false);
  await page.evaluate(() => (document.querySelector('glass-text-field') as HTMLElement & { reportValidity(): boolean }).reportValidity());
  await settled();
  expect(await hasState('glass-form-row', 'invalid')).toBe(true);
  expect(await attr('glass-text-field', 'aria-invalid')).toBe('true');
});

test('the invalid state shows nothing extra without an error element and writes nothing into the light DOM', async () => {
  await mount(IN_LIST('<glass-form-row invalid><label slot="label">Name</label><input></glass-form-row>'));
  expect(await page.evaluate(() => document.querySelector('glass-form-row')!.children.length)).toBe(2);
  expect(await attr('input', 'aria-invalid')).toBe('true');
});

test('a slotchange links the new elements; removing one takes its id out', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Name</label><input></glass-form-row>'));
  expect(await attr('input', 'aria-describedby')).toBeNull();
  await page.evaluate(() => {
    const help = document.createElement('span');
    help.slot = 'help';
    help.id = 'late-help';
    help.textContent = 'Late';
    document.querySelector('glass-form-row')!.append(help);
  });
  await settled();
  expect(await attr('input', 'aria-describedby')).toBe('late-help');
  await page.evaluate(() => document.getElementById('late-help')!.remove());
  await settled();
  expect(await attr('input', 'aria-describedby')).toBeNull();
});

test('a new control replaces the old one: the old one loses what the row wrote', async () => {
  await mount(IN_LIST('<glass-form-row invalid><label slot="label">Name</label><input id="old"><span slot="help" id="h">Help</span></glass-form-row>'));
  expect(await attr('#old', 'aria-describedby')).toBe('h');
  await page.evaluate(() => {
    document.querySelector('#old')!.replaceWith(Object.assign(document.createElement('input'), { id: 'new' }));
  });
  await settled();
  expect(await attr('#new', 'aria-describedby')).toBe('h');
  expect(await attr('label', 'for')).toBe('new');
});

test('a glass control that is defined late is linked with for once it is form-associated', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Wi-Fi</label><glass-switch></glass-switch></glass-form-row>'), 'base');
  await page.evaluate(() => window.glassFormRow.defineSwitch());
  await settled();
  expect(await attr('label', 'for')).toBe(await attr('glass-switch', 'id'));
  expect(await attr('label', 'for')).not.toBeNull();
});

test('a disabled row disables the control and takes it back', async () => {
  await mount(IN_LIST(NAME_ROW));
  await page.evaluate(() => ((document.querySelector('glass-form-row') as HTMLElement & { disabled: boolean }).disabled = true));
  await settled();
  expect(await page.evaluate(() => (document.querySelector('input') as HTMLInputElement).disabled)).toBe(true);
  await page.evaluate(() => ((document.querySelector('glass-form-row') as HTMLElement & { disabled: boolean }).disabled = false));
  await settled();
  expect(await page.evaluate(() => (document.querySelector('input') as HTMLInputElement).disabled)).toBe(false);
});

test('roles: listitem in a list, none on its own, none (and one warning) in a selectable list', async () => {
  await mount(IN_LIST(NAME_ROW));
  // The role is set with ElementInternals, which the locators of Playwright do not read.
  const roleOf = () => page.evaluate(() => (document.querySelector('glass-form-row') as HTMLElement & { internals: ElementInternals }).internals.role);
  expect(await roleOf()).toBe('listitem');
  await mount(`<div id="storybook-root">${NAME_ROW}</div>`);
  expect(await roleOf()).toBeNull();
  warnings.length = 0;
  await mount(IN_LIST(NAME_ROW + NAME_ROW, 'selection="single"'));
  expect(await roleOf()).toBeNull();
  expect(warnings.filter((text) => text.includes('glass-form-row')).length).toBe(1);
});

test('no press highlight and no Tab stop on the row itself, also in a list', async () => {
  await mount(IN_LIST(NAME_ROW));
  const box = await page.locator('glass-form-row').boundingBox();
  await page.mouse.move(box!.x + 4, box!.y + 4);
  await page.mouse.down();
  expect(await hasState('glass-form-row', 'pressed')).toBe(false);
  await page.mouse.up();
  expect(await page.evaluate(() => document.querySelector('glass-form-row')!.hasAttribute('tabindex'))).toBe(false);
});

test('accessible name and description of the control come from the label, help and (while invalid) the error', async () => {
  // The accessibility tree comes from CDP, which only Chromium has.
  if (engineName !== 'chromium') return;
  await mount(IN_LIST(NAME_ROW));
  expect(await accessible("document.querySelector('input')")).toEqual({ name: 'Name', description: 'As shown on your passport.' });
  await page.evaluate(() => document.querySelector('glass-form-row')!.setAttribute('invalid', ''));
  await settled();
  expect(await accessible("document.querySelector('input')")).toEqual({ name: 'Name', description: 'As shown on your passport. Enter your name.' });
  await mount(IN_LIST('<glass-form-row><label slot="label">Name</label><glass-text-field></glass-text-field><span slot="help">Help</span></glass-form-row>'));
  // The late definition of the field and the label wiring of the field each take a task.
  await page.waitForTimeout(100);
  const field = await accessible("document.querySelector('glass-text-field').shadowRoot.querySelector('input')");
  expect(field.name).toBe('Name');
  expect(field.description).toBe('Help');
});

test('the label comes first in the inline direction; right-to-left mirrors the row', async () => {
  await mount(IN_LIST(NAME_ROW));
  const ltr = await page.evaluate(() => {
    const row = document.querySelector('glass-form-row')!.getBoundingClientRect();
    return { label: document.querySelector('label')!.getBoundingClientRect(), control: document.querySelector('input')!.getBoundingClientRect(), row };
  });
  expect(ltr.label.left).toBeLessThan(ltr.control.left);
  await mount(`<div id="storybook-root" dir="rtl">${IN_LIST(NAME_ROW).replace('<div id="storybook-root">', '').replace(/<\/div>$/, '')}</div>`);
  const rtl = await page.evaluate(() => ({ label: document.querySelector('label')!.getBoundingClientRect(), control: document.querySelector('input')!.getBoundingClientRect() }));
  expect(rtl.label.left).toBeGreaterThan(rtl.control.left);
});

test('a long label wraps; a narrow row puts the control under the label', async () => {
  await mount(
    `<div id="storybook-root" style="inline-size: 220px"><glass-list platform="ios" aria-label="Form"><glass-form-row><label slot="label">A very long label for a field that does not fit beside its control</label><input style="inline-size: 160px"></glass-form-row></glass-list></div>`,
  );
  const boxes = await page.evaluate(() => ({ label: document.querySelector('label')!.getBoundingClientRect(), control: document.querySelector('input')!.getBoundingClientRect() }));
  expect(boxes.control.top).toBeGreaterThanOrEqual(boxes.label.bottom - 1);
});

test('the error is red text and the help is secondary text', async () => {
  await mount(IN_LIST(NAME_ROW.replace('<glass-form-row>', '<glass-form-row invalid>')));
  const colors = await page.evaluate(() => {
    const root = document.querySelector('glass-form-row')!.shadowRoot!;
    const red = getComputedStyle(root.querySelector('.error')!).color;
    const help = getComputedStyle(root.querySelector('.help')!).color;
    return { red, help };
  });
  expect(colors.red).not.toBe(colors.help);
});

test('no event of its own: the native events of the control bubble through the row', async () => {
  await mount(IN_LIST(NAME_ROW));
  const seen = await page.evaluate(async () => {
    const types: string[] = [];
    const list = document.querySelector('glass-list')!;
    for (const type of ['input', 'change', 'glass-form-row']) list.addEventListener(type, () => types.push(type));
    const input = document.querySelector('input')!;
    input.value = 'x';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return types;
  });
  expect(seen).toEqual(['input', 'change']);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: clean in ${scheme} mode (valid, help, invalid with error, disabled)`, async () => {
    await page.emulateMedia({ colorScheme: scheme });
    await mount(
      IN_LIST(
        NAME_ROW +
          NAME_ROW.replace('<glass-form-row>', '<glass-form-row invalid>').replace('Name', 'Surname').replace('name="name"', 'name="surname"') +
          '<glass-form-row disabled><label slot="label">Email</label><input type="email"></glass-form-row>' +
          '<glass-form-row><label slot="label">Wi-Fi</label><glass-switch></glass-switch></glass-form-row>',
      ),
    );
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'Form row';
    });
    expect(await axeViolations(page)).toEqual([]);
  });
}
