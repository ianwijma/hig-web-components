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

test('a glass control: the inner input is reported invalid (host aria-invalid is forwarded), and valid again', async () => {
  await mount(IN_LIST('<glass-form-row invalid><label slot="label">Nick</label><glass-text-field></glass-text-field></glass-form-row>'));
  const inner = () => page.evaluate(() => document.querySelector('glass-text-field')!.shadowRoot!.querySelector('input')!.getAttribute('aria-invalid'));
  expect(await attr('glass-text-field', 'aria-invalid')).toBe('true');
  expect(await inner()).toBe('true');
  if (engineName === 'chromium') {
    const session = await context.newCDPSession(page);
    const { result } = await session.send('Runtime.evaluate', { expression: "document.querySelector('glass-text-field').shadowRoot.querySelector('input')" });
    const { nodes } = await session.send('Accessibility.getPartialAXTree', { objectId: result.objectId!, fetchRelatives: false });
    expect(nodes[0]!.properties?.find((property) => property.name === 'invalid')?.value.value).toBe('true');
  }
  await page.evaluate(() => document.querySelector('glass-form-row')!.removeAttribute('invalid'));
  await settled();
  await page.waitForTimeout(50);
  expect(await inner()).toBeNull();
});

/** The `aria-invalid` of the inner input of a glass control. */
const innerInvalid = (tag: string) => page.evaluate((t) => document.querySelector(t)!.shadowRoot!.querySelector('input')!.getAttribute('aria-invalid'), tag);

/** Focuses the inner input and leaves it again: the control syncs its own validity on blur. */
async function focusAndBlur(tag: string) {
  await page.evaluate((t) => {
    const input = document.querySelector(t)!.shadowRoot!.querySelector('input')!;
    input.focus();
    input.blur();
  }, tag);
  await settled();
}

for (const tag of ['glass-text-field', 'glass-token-field']) {
  test(`an invalid row keeps the inner input of a valid ${tag} invalid after focus and blur`, async () => {
    await mount(IN_LIST(`<glass-form-row invalid><label slot="label">Nick</label><${tag}></${tag}></glass-form-row>`));
    expect(await innerInvalid(tag)).toBe('true');
    await focusAndBlur(tag);
    expect(await innerInvalid(tag)).toBe('true');
  });

  test(`without a form row ${tag} sets and clears aria-invalid from its own validity`, async () => {
    await mount(`<${tag} aria-label="Nick" required></${tag}>`);
    expect(await innerInvalid(tag)).toBeNull();
    await focusAndBlur(tag);
    expect(await innerInvalid(tag)).toBe('true');
    await page.evaluate((t) => (document.querySelector(t) as HTMLElement & { required: boolean }).required = false, tag);
    await settled();
    expect(await innerInvalid(tag)).toBeNull();
  });

  test(`removing the row's invalid keeps the inner input of ${tag} invalid while its own validity says so`, async () => {
    await mount(IN_LIST(`<glass-form-row><label slot="label">Nick</label><${tag}></${tag}></glass-form-row>`));
    // Touched while valid, then required: the control is invalid by itself and the row (no event) is not.
    await focusAndBlur(tag);
    await page.evaluate((t) => (document.querySelector(t) as HTMLElement & { required: boolean }).required = true, tag);
    await settled();
    expect(await attr(tag, 'aria-invalid')).toBeNull();
    expect(await innerInvalid(tag)).toBe('true');
    await page.evaluate(() => document.querySelector('glass-form-row')!.setAttribute('invalid', ''));
    await settled();
    expect(await attr(tag, 'aria-invalid')).toBe('true');
    await page.evaluate(() => document.querySelector('glass-form-row')!.removeAttribute('invalid'));
    await settled();
    // The row holds nothing any more: what stays comes from the control's own validity.
    expect(await attr(tag, 'aria-invalid')).toBeNull();
    expect(await innerInvalid(tag)).toBe('true');
    await page.evaluate((t) => (document.querySelector(t) as HTMLElement & { required: boolean }).required = false, tag);
    await settled();
    expect(await innerInvalid(tag)).toBeNull();
  });
}

test('a wrapper around a glass control that is defined late: the row links again once the field is defined', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Nick</label><div><glass-text-field></glass-text-field></div><span slot="help">Help</span></glass-form-row>'), 'base');
  // Not defined yet: the row wired the div, which a label cannot name.
  expect(await attr('label', 'for')).toBeNull();
  await page.evaluate(() => window.glassFormRow.defineTextField());
  await settled();
  await page.waitForTimeout(50);
  expect(await attr('glass-text-field', 'id')).toMatch(/^glass-form-row-\d+-control$/);
  expect(await attr('label', 'for')).toBe(await attr('glass-text-field', 'id'));
  expect(await attr('glass-text-field', 'aria-describedby')).toBe(await attr('span', 'id'));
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
  const rowBackground = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.row')!).backgroundColor);
  const before = await rowBackground();
  const box = await page.locator('glass-form-row').boundingBox();
  await page.mouse.move(box!.x + 4, box!.y + 4);
  await page.mouse.down();
  await settled();
  expect(await hasState('glass-form-row', 'pressed')).toBe(false);
  expect(await rowBackground()).toBe(before);
  await page.mouse.up();
  expect(await page.evaluate(() => document.querySelector('glass-form-row')!.hasAttribute('tabindex'))).toBe(false);
  // The first Tab stop is the control, not the row.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('input');
});

test('a form reset clears the automatic invalid state, and keeps the invalid attribute of the app', async () => {
  await mount(
    `<div id="storybook-root"><form><glass-list platform="ios" aria-label="Form">${NAME_ROW}` +
      `<glass-form-row id="server" invalid><label slot="label">Email</label><input id="email" name="email"><span slot="error" id="email-error">Taken.</span></glass-form-row>` +
      `</glass-list></form></div>`,
  );
  await page.evaluate(() => document.querySelector('form')!.reportValidity());
  await settled();
  const name = 'glass-form-row:first-of-type';
  expect(await hasState(name, 'invalid')).toBe(true);
  expect(await attr('input[name=name]', 'aria-invalid')).toBe('true');
  await page.evaluate(() => document.querySelector<HTMLFormElement>('form')!.reset());
  await settled();
  expect(await hasState(name, 'invalid')).toBe(false);
  expect(await attr('input[name=name]', 'aria-invalid')).toBeNull();
  expect(await attr('input[name=name]', 'aria-describedby')).not.toContain('-error');
  // The error is no longer drawn (after its fade out).
  await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!).display === 'none');
  // The app said `invalid`: a reset does not take that back.
  expect(await hasState('#server', 'invalid')).toBe(true);
  expect(await attr('#email', 'aria-invalid')).toBe('true');
  // After the reset the row works again: bad input is invalid again.
  await page.evaluate(() => document.querySelector('form')!.reportValidity());
  await settled();
  expect(await hasState(name, 'invalid')).toBe(true);
});

test('the error fades in and out (a transition on opacity), also with Reduce Motion', async () => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    await mount(IN_LIST(NAME_ROW));
    const error = () => page.evaluate(() => {
      const element = document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!;
      const style = getComputedStyle(element);
      return {
        display: style.display,
        opacity: Number(style.opacity),
        fading: element.getAnimations().some((animation) => (animation as CSSTransition).transitionProperty === 'opacity'),
        duration: style.transitionDuration,
      };
    });
    expect(await error()).toMatchObject({ display: 'none', opacity: 0 });
    // In: the box is there at once and the opacity runs from 0 to 1.
    await page.evaluate(() => document.querySelector('glass-form-row')!.setAttribute('invalid', ''));
    await page.evaluate(() => (document.querySelector('glass-form-row') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
    const entering = await error();
    expect(entering.display).toBe('block');
    expect(entering.fading).toBe(true);
    expect(entering.duration).not.toMatch(/^0s/);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!).opacity) === 1);
    // Out: the box stays (display block) while the opacity falls, then it is gone.
    await page.evaluate(() => document.querySelector('glass-form-row')!.removeAttribute('invalid'));
    await page.evaluate(() => (document.querySelector('glass-form-row') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
    const leaving = await error();
    // Firefox has no transitions of `display` yet (`allow-discrete`): there the error is gone at once, without the fade out.
    if (engineName !== 'firefox') {
      expect(leaving.display).toBe('block');
      expect(leaving.fading).toBe(true);
    }
    await page.waitForFunction(() => getComputedStyle(document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.error')!).display === 'none');
    expect(await error()).toMatchObject({ display: 'none', opacity: 0 });
  }
});

test('the control fills the control area: glass text field and native inputs, on both platforms; a switch keeps its size', async () => {
  for (const platform of ['ios', 'macos'] as const) {
    await mount(
      `<div id="storybook-root"><glass-list platform="${platform}" aria-label="Form" style="inline-size: 400px">` +
        '<glass-form-row><label slot="label">Nick</label><glass-text-field name="nick"></glass-text-field></glass-form-row>' +
        '<glass-form-row><label slot="label">Name</label><input name="name"></glass-form-row>' +
        '<glass-form-row><label slot="label">City</label><select><option>A</option></select></glass-form-row>' +
        '<glass-form-row><label slot="label">Wi-Fi</label><glass-switch></glass-switch></glass-form-row>' +
        '</glass-list></div>',
    );
    const sizes = await page.evaluate(() =>
      [...document.querySelectorAll('glass-form-row')].map((row) => {
        const control = row.shadowRoot!.querySelector('.control')!.getBoundingClientRect();
        const element = row.querySelector(':scope > :not([slot])')!.getBoundingClientRect();
        return { area: control.width, width: element.width, height: element.height, end: control.right - element.right };
      }),
    );
    const [field, input, select, toggle] = sizes as [(typeof sizes)[number], (typeof sizes)[number], (typeof sizes)[number], (typeof sizes)[number]];
    // The area is about half the row: the label keeps the rest.
    for (const entry of [field, input, select]) {
      expect(entry.area).toBeGreaterThan(120);
      expect(entry.width).toBeGreaterThanOrEqual(entry.area - 1);
      expect(Math.abs(entry.end)).toBeLessThanOrEqual(1);
    }
    // A glass text field is not a sliver: it has the height of its own platform too.
    expect(field.height).toBeGreaterThan(20);
    expect(toggle.width).toBeLessThan(toggle.area / 2);
    expect(Math.abs(toggle.end)).toBeLessThanOrEqual(1);
  }
});

test('a number input has no spin buttons that push the value off the inline end', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Age</label><input type="number" value="36" style="border: 0; padding: 0"></glass-form-row>'));
  const { appearance, gap } = await page.evaluate(() => {
    const input = document.querySelector('input')!;
    const control = document.querySelector('glass-form-row')!.shadowRoot!.querySelector('.control')!.getBoundingClientRect();
    return { appearance: getComputedStyle(input).appearance, gap: control.right - input.getBoundingClientRect().right };
  });
  expect(appearance).toBe('textfield');
  expect(Math.abs(gap)).toBeLessThanOrEqual(1);
});

test('right-to-left: an invalid row has the red line, like left-to-right', async () => {
  // `dir` on the list (as the stories do) and on a parent; the invalid row is not the last one, so its line is drawn.
  const line = async (where: 'ltr' | 'parent' | 'list') => {
    const parent = where === 'parent' ? ' dir="rtl"' : '';
    const own = where === 'list' ? ' dir="rtl"' : '';
    await mount(
      `<div id="storybook-root"${parent}><glass-list platform="ios" aria-label="Form"${own}>` +
        `<glass-form-row invalid><label slot="label">Name</label><input></glass-form-row>` +
        `<glass-form-row><label slot="label">City</label><input></glass-form-row></glass-list></div>`,
    );
    await settled();
    return page.evaluate(() => {
      const rows = [...document.querySelectorAll('glass-form-row')];
      const main = (row: Element) => getComputedStyle(row.shadowRoot!.querySelector('.main')!);
      return {
        invalid: main(rows[0]!).borderBlockEndColor,
        valid: main(rows[1]!).borderBlockEndColor,
        width: main(rows[0]!).borderBlockEndWidth,
        dir: getComputedStyle(rows[0]!).direction,
      };
    });
  };
  const ltr = await line('ltr');
  expect(ltr.width).not.toBe('0px');
  expect(ltr.invalid).not.toBe(ltr.valid);
  for (const where of ['parent', 'list'] as const) {
    const rtl = await line(where);
    expect(rtl.dir).toBe('rtl');
    expect({ ...rtl, dir: '' }).toEqual({ ...ltr, dir: '' });
  }
});

test('the platform of the list reaches the form row: the row height of each platform', async () => {
  const heights = async (platform: 'ios' | 'macos') => {
    await mount(
      `<div id="storybook-root"><glass-list platform="${platform}" variant="plain" aria-label="Form">` +
        '<glass-list-row>Plain row</glass-list-row>' +
        '<glass-form-row><label slot="label">Name</label><input></glass-form-row>' +
        '<glass-form-row><label slot="label">Nick</label><glass-text-field></glass-text-field></glass-form-row>' +
        '</glass-list></div>',
    );
    await page.waitForTimeout(50);
    return page.evaluate(() => {
      const rows = [...document.querySelectorAll('glass-list-row, glass-form-row')] as HTMLElement[];
      return {
        heights: rows.map((row) => Math.round(row.getBoundingClientRect().height)),
        states: rows.map((row) => (row.matches(':state(platform-macos)') ? 'macos' : row.matches(':state(platform-ios)') ? 'ios' : 'none')),
        control: Math.round(rows[2]!.querySelector('glass-text-field')!.getBoundingClientRect().height),
      };
    });
  };
  const ios = await heights('ios');
  const macos = await heights('macos');
  expect(ios.states).toEqual(['ios', 'ios', 'ios']);
  expect(macos.states).toEqual(['macos', 'macos', 'macos']);
  // A form row is as high as a list row of its platform, when the control fits in it.
  expect(ios.heights[1]).toBe(ios.heights[0]!);
  expect(macos.heights[1]).toBe(macos.heights[0]!);
  expect(macos.heights[0]!).toBeLessThan(ios.heights[0]!);
  expect(macos.heights[2]!).toBeLessThan(ios.heights[2]!);
});

test('a platform on the row itself wins over the list', async () => {
  await mount(`<div id="storybook-root"><glass-list platform="ios" aria-label="Form"><glass-form-row platform="macos"><label slot="label">Name</label><input></glass-form-row></glass-list></div>`);
  expect(await hasState('glass-form-row', 'platform-macos')).toBe(true);
  expect(await page.evaluate(() => Math.round(document.querySelector('glass-form-row')!.getBoundingClientRect().height))).toBeLessThan(40);
});

test('in an inset grouped list a form row is a tile like a list row: rounded box, inset, no line under the last row', async () => {
  const probe = (rowTag: string) =>
    `<div id="storybook-root"><glass-list platform="ios" variant="inset-grouped" aria-label="Form"><glass-list-section>` +
    (rowTag === 'form'
      ? '<glass-form-row><label slot="label">A</label><input></glass-form-row><glass-form-row><label slot="label">B</label><input></glass-form-row>'
      : '<glass-list-row>A</glass-list-row><glass-list-row>B</glass-list-row>') +
    '</glass-list-section></glass-list></div>';
  const read = async (kind: string) => {
    await mount(probe(kind));
    await page.waitForTimeout(50);
    return page.evaluate(() => {
      const rows = [...document.querySelectorAll('glass-list-row, glass-form-row')] as HTMLElement[];
      const section = document.querySelector('glass-list-section')!;
      const box = section.shadowRoot!.querySelector('.rows')!;
      const line = (row: HTMLElement) => getComputedStyle(row.shadowRoot!.querySelector('.main')!).borderBlockEndWidth;
      return {
        radius: getComputedStyle(box).borderTopLeftRadius,
        inset: getComputedStyle(section).paddingInlineStart,
        last: rows.map((row) => row.matches(':state(last-visible)')),
        lines: rows.map(line),
        tile: Math.round(rows[0]!.getBoundingClientRect().left - document.querySelector('glass-list')!.getBoundingClientRect().left),
      };
    });
  };
  const list = await read('list');
  const form = await read('form');
  expect(form.radius).not.toBe('0px');
  expect(form.last).toEqual([false, true]);
  expect(form.lines[0]).not.toBe('0px');
  expect(form.lines[1]).toBe('0px');
  expect(form).toEqual(list);
});

test('a form row between list rows: only the last visible row of the section has no line; a hidden last row passes it on', async () => {
  await mount(
    `<div id="storybook-root"><glass-list platform="ios" variant="inset-grouped" aria-label="Form"><glass-list-section>` +
      '<glass-list-row>One</glass-list-row><glass-form-row id="a"><label slot="label">A</label><input></glass-form-row>' +
      '<glass-form-row id="b"><label slot="label">B</label><input></glass-form-row></glass-list-section></glass-list></div>',
  );
  await page.waitForTimeout(50);
  expect(await hasState('#b', 'last-visible')).toBe(true);
  expect(await hasState('#a', 'last-visible')).toBe(false);
  await page.evaluate(() => document.querySelector('#b')!.setAttribute('hidden', ''));
  await page.waitForTimeout(50);
  expect(await hasState('#a', 'last-visible')).toBe(true);
});

test('a form row is no option: it takes no part in the selection of a selectable list', async () => {
  await mount(
    `<div id="storybook-root"><glass-list platform="ios" selection="single" aria-label="Pick"><glass-list-row value="x">X</glass-list-row>` +
      `<glass-form-row id="f"><label slot="label">A</label><input></glass-form-row></glass-list></div>`,
  );
  await page.locator('#f input').click();
  await page.locator('glass-list-row').click();
  await settled();
  expect(await page.evaluate(() => (document.querySelector('#f') as HTMLElement & { selected: boolean }).selected)).toBe(false);
  expect(await page.evaluate(() => (document.querySelector('glass-list') as HTMLElement & { value: string }).value)).toBe('x');
});

test('the list finds a form row without importing it: laid out (last-visible), but not in rows; a row added later is found too', async () => {
  await mount(
    `<div id="storybook-root"><glass-list platform="ios" aria-label="Form"><glass-list-row id="a">A</glass-list-row><glass-form-row id="f"><label slot="label">F</label><input></glass-form-row></glass-list></div>`,
  );
  await page.waitForTimeout(50);
  const read = () =>
    page.evaluate(() => ({
      rows: (document.querySelector('glass-list') as HTMLElement & { rows: HTMLElement[] }).rows.map((row) => row.id),
      last: [...document.querySelectorAll('glass-list-row, glass-form-row')].map((row) => row.matches(':state(last-visible)')),
    }));
  expect(await read()).toEqual({ rows: ['a'], last: [false, true] });
  await page.evaluate(() => {
    const row = document.createElement('glass-form-row');
    row.id = 'g';
    row.innerHTML = '<label slot="label">G</label><input>';
    document.querySelector('glass-list')!.append(row);
  });
  await settled();
  await page.waitForTimeout(50);
  expect(await read()).toEqual({ rows: ['a'], last: [false, false, true] });
});

test('a glass-list with form rows inside a glass-sidebar: only the list owns and marks them, the sidebar leaves them alone', async () => {
  await page.evaluate(() => window.glassFormRow.defineSidebar());
  await mount(
    `<glass-sidebar platform="macos" aria-label="Side"><glass-list platform="macos" aria-label="Form"><glass-form-row id="a"><label slot="label">A</label><input></glass-form-row><glass-form-row id="b"><label slot="label">B</label><input></glass-form-row></glass-list></glass-sidebar>`,
  );
  await page.waitForTimeout(50);
  const calls = await page.evaluate(async () => {
    const counts: Record<string, number> = { a: 0, b: 0 };
    const proto = window.glassFormRow.GlassFormRow.prototype as unknown as { _setLastVisible(last: boolean): void };
    const original = proto._setLastVisible;
    proto._setLastVisible = function (this: HTMLElement, last: boolean) {
      counts[this.id] = (counts[this.id] ?? 0) + 1;
      return original.call(this, last);
    };
    // One change of the children: the owner of the rows marks them once, a second owner would mark them again.
    document.getElementById('b')!.toggleAttribute('hidden', true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    proto._setLastVisible = original;
    return { counts, last: ['a', 'b'].map((id) => document.getElementById(id)!.matches(':state(last-visible)')) };
  });
  expect(calls.counts.a).toBe(1);
  expect(calls.last).toEqual([true, false]);
});

test('it has no swipe-actions slot: a slotted element is not drawn and the row never has the swipe state', async () => {
  await mount(IN_LIST('<glass-form-row><label slot="label">Name</label><input><div slot="swipe-actions" id="swipe">Delete</div></glass-form-row>'));
  const shadow = await page.evaluate(() => ({
    slot: !!document.querySelector('glass-form-row')!.shadowRoot!.querySelector('slot[name="swipe-actions"]'),
    drawn: document.querySelector('#swipe')!.getClientRects().length,
  }));
  expect(shadow).toEqual({ slot: false, drawn: 0 });
  expect(await hasState('glass-form-row', 'swipe-actions')).toBe(false);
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

test('the error is red text, the help is quieter than the label, and an invalid row has a red line', async () => {
  await mount(IN_LIST(NAME_ROW + NAME_ROW.replace('<glass-form-row>', '<glass-form-row invalid>')));
  const colors = await page.evaluate(() => {
    const [plain, invalid] = [...document.querySelectorAll('glass-form-row')].map((row) => row.shadowRoot!);
    // Resolved through a probe element: the engines serialise a computed colour differently.
    const rgb = (color: string) => {
      const probe = document.createElement('canvas').getContext('2d')!;
      probe.fillStyle = '#000';
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 4);
    };
    const color = (root: ShadowRoot, selector: string) => getComputedStyle(root.querySelector(selector)!).color;
    return {
      error: rgb(color(invalid!, '.error')),
      help: color(plain!, '.help'),
      label: color(plain!, '.title, .label'),
      line: rgb(getComputedStyle(invalid!.querySelector('.main')!).borderBlockEndColor),
      plainLine: getComputedStyle(plain!.querySelector('.main')!).borderBlockEndColor,
      invalidLine: getComputedStyle(invalid!.querySelector('.main')!).borderBlockEndColor,
    };
  });
  const [r, g, b] = colors.error as [number, number, number];
  expect(r).toBeGreaterThan(g + 60);
  expect(r).toBeGreaterThan(b + 60);
  expect(colors.help).not.toBe(colors.label);
  expect(colors.invalidLine).not.toBe(colors.plainLine);
  expect(colors.line[0]!).toBeGreaterThan(colors.line[1]! + 60);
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
          '<glass-form-row><label slot="label">Wi-Fi</label><glass-switch></glass-switch></glass-form-row>' +
          '<glass-form-row><label slot="label">Country</label><select><option>Netherlands</option></select></glass-form-row>' +
          '<glass-form-row><label slot="label">Age</label><input type="number" value="36"></glass-form-row>' +
          '<glass-form-row><label slot="label">Nick</label><glass-text-field></glass-text-field><span slot="help">Optional.</span></glass-form-row>',
      ),
    );
    await page.evaluate(() => {
      document.documentElement.lang = 'en';
      document.title = 'Form row';
    });
    // The error fades in: axe must see it at full strength, not on the way there.
    await page.evaluate(() => Promise.all([...document.querySelectorAll('glass-form-row')].flatMap((row) => row.shadowRoot!.getAnimations()).map((animation) => animation.finished)));
    expect(await axeViolations(page)).toEqual([]);
  });
}
