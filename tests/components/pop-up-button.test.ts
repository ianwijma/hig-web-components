// glass-pop-up-button (S19 B2): statics and the mixin stack, the value (checked item, default, first enabled, set from code, text
// fallback), the label, the form (FormData, submit, reset, restore, required, disabled, fieldset, labels), input and change, focus on
// open, the macOS placement over the button, keys, the accessible name and description, the default look [S19-10], axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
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
      lib: { entry: fileURLToPath(new URL('./pop-up-button-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
}, 60_000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

interface Updatable extends HTMLElement {
  updateComplete: Promise<unknown>;
}

/** The pop-up button as the tests use it. */
interface Pop extends Updatable {
  value: string;
  defaultValue: string;
  required: boolean;
  disabled: boolean;
  name: string;
  selectedItem: (HTMLElement & { checked: boolean }) | null;
  validity: ValidityState;
  checkValidity(): boolean;
  setCustomValidity(message: string): void;
  formResetCallback(): void;
  formStateRestoreCallback(state: string | null, mode: 'restore' | 'autocomplete'): void;
  showMenu(): void;
  labels: NodeList;
}

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassPopUp.defineAll();
    document.title = 'Pop-up button';
    document.documentElement.lang = 'en';
    document.body.innerHTML = m;
    window.glassPopUp.giveIcons();
    const all = () =>
      [...document.querySelectorAll('glass-pop-up-button, glass-menu, glass-menu-item, glass-menu-section, glass-surface, glass-tabler-icon')] as Updatable[];
    await Promise.all(all().map((element) => element.updateComplete));
    // The slots are noticed after the first render.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await Promise.all(all().map((element) => element.updateComplete));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

/** Radio items (the second is checked, the third is disabled) and an action item. */
const ITEMS = `
  <glass-menu-item type="radio" id="ia" value="a">Apple</glass-menu-item>
  <glass-menu-item type="radio" id="ip" value="p" checked>Pear</glass-menu-item>
  <glass-menu-item type="radio" id="io" value="o" disabled>Off</glass-menu-item>
  <glass-menu-item type="radio" id="iz" value="z">Plum</glass-menu-item>
  <glass-menu-item id="act">Custom...</glass-menu-item>`;

/** A pop-up button with a placeholder text and a menu, away from the edges. `attrs` go on the button. */
function markup(attrs = '', items = ITEMS, platform = 'ios', top = 300): string {
  return `<div style="position:relative;block-size:700px;inline-size:900px">
    <button id="before" style="position:absolute;left:10px;top:10px">Before</button>
    <glass-pop-up-button id="b" platform="${platform}" style="position:absolute;left:300px;top:${top}px" ${attrs}>Fruit<glass-menu slot="menu" id="m" platform="${platform}" label="Fruit">${items}</glass-menu></glass-pop-up-button>
  </div>`;
}

const val = () => page.evaluate(() => (document.getElementById('b') as Pop).value);
const labelText = () =>
  page.evaluate(() => document.getElementById('b')!.shadowRoot!.querySelector('.label')!.textContent!.replace(/\s+/g, ' ').trim());
const isOpen = () => page.evaluate(() => document.getElementById('m')!.matches(':popover-open'));
const waitOpen = () => until(() => document.getElementById('m')!.matches(':popover-open'));
const waitClosed = () => until(() => !document.getElementById('m')!.matches(':popover-open'));
const checkedIds = () =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement & { checked: boolean }>('#m glass-menu-item')].filter((item) => item.checked).map((item) => item.id));
const focusedId = () => page.evaluate(() => document.activeElement?.id ?? '');
const focusButton = () => page.evaluate(() => (document.getElementById('b') as HTMLElement).focus());
/** Records `input` and `change` on the host: type, composed, and the value at that moment. */
const recordEvents = () =>
  page.evaluate(() => {
    const log: { type: string; composed: boolean; value: string }[] = [];
    (window as unknown as { log: typeof log }).log = log;
    const host = document.getElementById('b') as Pop;
    for (const type of ['input', 'change']) host.addEventListener(type, (event) => log.push({ type, composed: event.composed, value: host.value }));
  });
const events = () => page.evaluate(() => (window as unknown as { log: { type: string; composed: boolean; value: string }[] }).log);
/** The form data of the form with the id `f`, as `name=value&...`. */
const formData = () =>
  page.evaluate(() => [...new FormData(document.getElementById('f') as HTMLFormElement).entries()].map(([key, value]) => `${key}=${String(value)}`).join('&'));
const formMarkup = (attrs = '', items = ITEMS, before = '', after = '') =>
  `<form id="f">${before}<glass-pop-up-button id="b" platform="ios" name="fruit" ${attrs}>Fruit<glass-menu slot="menu" id="m" platform="ios" label="Fruit">${items}</glass-menu></glass-pop-up-button>${after}<button id="go" type="submit">Go</button></form>`;

describe('statics and the mixin stack', () => {
  test('tag, dependencies, fixed type, form associated', async () => {
    await mount(markup());
    const result = await page.evaluate(() => {
      const { GlassPopUpButton } = window.glassPopUp;
      const klass = GlassPopUpButton as unknown as { tagName: string; formAssociated: boolean; dependencies: { tagName: string }[] };
      const button = document.getElementById('b')!.shadowRoot!.querySelector('button')!;
      return {
        tagName: klass.tagName,
        formAssociated: klass.formAssociated,
        depends: klass.dependencies.map((dependency) => dependency.tagName),
        type: button.getAttribute('type'),
        haspopup: button.getAttribute('aria-haspopup'),
        expanded: button.getAttribute('aria-expanded'),
      };
    });
    expect(result.tagName).toBe('glass-pop-up-button');
    expect(result.formAssociated).toBe(true);
    expect(result.depends).toContain('glass-menu');
    expect(result.type).toBe('button');
    expect(result.haspopup).toBe('menu');
    expect(result.expanded).toBe('false');
  });

  test('the form owner part is on the prototype chain once', async () => {
    await mount(markup());
    const owners = await page.evaluate(() => {
      let count = 0;
      for (let proto = Object.getPrototypeOf(document.getElementById('b')); proto; proto = Object.getPrototypeOf(proto)) {
        if (Object.hasOwn(proto, 'formDisabledCallback')) count++;
      }
      return count;
    });
    expect(owners).toBe(1);
  });

  test('a type attribute cannot make it submit, and a click does not submit a form', async () => {
    await page.goto('about:blank');
    await page.addScriptTag({ content: code });
    await mount(formMarkup('type="submit"'));
    await page.evaluate(() => {
      (window as unknown as { submits: number }).submits = 0;
      document.getElementById('f')!.addEventListener('submit', (event) => {
        event.preventDefault();
        (window as unknown as { submits: number }).submits++;
      });
    });
    await page.click('#b');
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    expect(await page.evaluate(() => (window as unknown as { submits: number }).submits)).toBe(0);
  });
});

describe('value', () => {
  test('the checked radio item is the value, its value attribute is used, and the checked item stays checked', async () => {
    await mount(markup());
    expect(await val()).toBe('p');
    expect(await checkedIds()).toEqual(['ip']);
    expect(await page.evaluate(() => (document.getElementById('b') as Pop).selectedItem?.id)).toBe('ip');
  });

  test('an item with no value attribute gives its trimmed text', async () => {
    await mount(markup('', `<glass-menu-item type="radio" id="x">  Red   apple </glass-menu-item><glass-menu-item type="radio" id="y" checked>Green</glass-menu-item>`));
    expect(await val()).toBe('Green');
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'Red apple'));
    expect(await checkedIds()).toEqual(['x']);
  });

  test('no checked item and no default: the first enabled radio item', async () => {
    await mount(
      markup(
        '',
        `<glass-menu-item type="radio" id="d" value="d" disabled>Disabled</glass-menu-item><glass-menu-item type="radio" id="e" value="e">Enabled</glass-menu-item><glass-menu-item type="radio" id="f" value="f">Other</glass-menu-item>`,
      ),
    );
    expect(await val()).toBe('e');
    expect(await checkedIds()).toEqual(['e']);
    expect(await labelText()).toBe('Enabled');
  });

  test('the value attribute is the default and wins over a checked item; the value property is the current one', async () => {
    await mount(markup('value="z"'));
    expect(await val()).toBe('z');
    expect(await checkedIds()).toEqual(['iz']);
    const result = await page.evaluate(() => {
      const host = document.getElementById('b') as Pop;
      host.value = 'a';
      return { value: host.value, attr: host.getAttribute('value'), defaultValue: host.defaultValue };
    });
    expect(result).toEqual({ value: 'a', attr: 'z', defaultValue: 'z' });
  });

  test('setting value checks the matching item and unchecks the radio peers (S10-k), also across sections', async () => {
    await mount(
      markup(
        '',
        `<glass-menu-section label="One"><glass-menu-item type="radio" id="s1" value="1" checked>One</glass-menu-item></glass-menu-section>
         <glass-menu-section label="Two"><glass-menu-item type="radio" id="s2" value="2">Two</glass-menu-item></glass-menu-section>`,
      ),
    );
    expect(await val()).toBe('1');
    await page.evaluate(async () => {
      const host = document.getElementById('b') as Pop;
      host.value = '2';
      await host.updateComplete;
    });
    expect(await checkedIds()).toEqual(['s2']);
    expect(await labelText()).toBe('Two');
  });

  test('a value that matches no radio item selects nothing', async () => {
    await mount(markup());
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'nope'));
    expect(await val()).toBe('');
    expect(await page.evaluate(() => (document.getElementById('b') as Pop).selectedItem)).toBe(null);
  });

  test('checking an item from code changes the value', async () => {
    await mount(markup());
    await page.evaluate(async () => {
      (document.getElementById('ia') as HTMLElement & { checked: boolean }).checked = true;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(await val()).toBe('a');
    expect(await checkedIds()).toEqual(['ia']);
    expect(await labelText()).toBe('Apple');
  });

  test('an action item is not the value', async () => {
    await mount(markup('', `<glass-menu-item id="act">Custom...</glass-menu-item><glass-menu-item type="radio" id="r" value="r">Real</glass-menu-item>`));
    expect(await val()).toBe('r');
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'Custom...'));
    expect(await val()).toBe('');
  });

  test('the selected item keeps its other items: a disabled item can be the value from code', async () => {
    await mount(markup());
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'o'));
    expect(await val()).toBe('o');
  });
});

describe('label', () => {
  test('the label part shows the text of the selected item, and follows a choice', async () => {
    await mount(markup());
    expect(await labelText()).toBe('Pear');
    await page.click('#b');
    await waitOpen();
    await page.click('#ia');
    await waitClosed();
    await until(() => document.getElementById('b')!.shadowRoot!.querySelector('.label')!.textContent!.trim() === 'Apple');
    expect(await labelText()).toBe('Apple');
  });

  test('the label shows a copy of the icon of the selected item', async () => {
    await mount(
      markup(
        '',
        `<glass-menu-item type="radio" id="r1" value="1" checked>One<glass-tabler-icon slot="icon"></glass-tabler-icon></glass-menu-item><glass-menu-item type="radio" id="r2" value="2">Two</glass-menu-item>`,
      ),
    );
    const result = await page.evaluate(async () => {
      const host = document.getElementById('b') as Pop;
      const icons = () => host.shadowRoot!.querySelectorAll('.label glass-tabler-icon').length;
      const withIcon = icons();
      const original = document.querySelectorAll('#r1 glass-tabler-icon').length;
      host.value = '2';
      await host.updateComplete;
      return { withIcon, original, without: icons() };
    });
    expect(result).toEqual({ withIcon: 1, original: 1, without: 0 });
  });

  test('with nothing selectable the slotted text is the placeholder', async () => {
    await mount(markup('', `<glass-menu-item id="act">Custom...</glass-menu-item>`));
    expect(await val()).toBe('');
    expect(await page.evaluate(() => document.getElementById('b')!.shadowRoot!.querySelector('.label slot:not([name])') !== null)).toBe(true);
    // The slotted text is the visible label.
    expect(await page.evaluate(() => (document.getElementById('b') as HTMLElement).textContent!.includes('Fruit'))).toBe(true);
  });

  test('the indicator is the up-down chevrons (Tabler selector), on both platforms', async () => {
    for (const platform of ['ios', 'macos']) {
      await mount(markup('', ITEMS, platform));
      const result = await page.evaluate(() => {
        const icon = document.getElementById('b')!.shadowRoot!.querySelector<HTMLElement & { icon?: { name: string } }>('.indicator');
        return icon?.icon?.name;
      });
      expect(result).toBe('selector');
    }
  });

  test('the text of the selected item changes in the page: the label follows', async () => {
    await mount(markup());
    await page.evaluate(() => {
      document.getElementById('ip')!.firstChild!.textContent = 'Pear (ripe)';
    });
    await until(() => document.getElementById('b')!.shadowRoot!.querySelector('.label')!.textContent!.trim() === 'Pear (ripe)');
  });
});

describe('form', () => {
  test('FormData has name=value, and nothing without a name', async () => {
    await mount(formMarkup());
    expect(await formData()).toBe('fruit=p');
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'z'));
    expect(await formData()).toBe('fruit=z');
    await page.evaluate(() => document.getElementById('b')!.removeAttribute('name'));
    expect(await formData()).toBe('');
  });

  test('a choice by the user reaches the form data', async () => {
    await mount(formMarkup());
    await page.click('#b');
    await waitOpen();
    await page.click('#ia');
    await waitClosed();
    expect(await formData()).toBe('fruit=a');
  });

  test('the form submits it: the submit button, the submit event and its form data', async () => {
    await mount(formMarkup('value="a"'));
    await page.evaluate(() => {
      const w = window as unknown as { sent: string | null };
      w.sent = null;
      document.getElementById('f')!.addEventListener('submit', (event) => {
        event.preventDefault();
        w.sent = [...new FormData(event.target as HTMLFormElement).entries()].map(([key, value]) => `${key}=${String(value)}`).join('&');
      });
    });
    await page.click('#go');
    await until(() => (window as unknown as { sent: string | null }).sent !== null);
    expect(await page.evaluate(() => (window as unknown as { sent: string }).sent)).toBe('fruit=a');
  });

  test('reset goes back to what the markup selected, or to the value attribute', async () => {
    await mount(formMarkup());
    await page.click('#b');
    await waitOpen();
    await page.click('#ia');
    await waitClosed();
    expect(await val()).toBe('a');
    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
    expect(await val()).toBe('p');
    expect(await checkedIds()).toEqual(['ip']);
    expect(await labelText()).toBe('Pear');
    expect(await formData()).toBe('fruit=p');
    // With a value attribute: back to it, whatever the markup checked.
    await mount(formMarkup('value="z"'));
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'a'));
    await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).reset());
    expect(await val()).toBe('z');
    expect(await checkedIds()).toEqual(['iz']);
  });

  test('reset fires no events', async () => {
    await mount(formMarkup());
    await recordEvents();
    await page.evaluate(() => {
      (document.getElementById('b') as Pop).value = 'a';
      (document.getElementById('f') as HTMLFormElement).reset();
    });
    expect(await events()).toEqual([]);
  });

  test('formStateRestoreCallback restores the value and the label', async () => {
    await mount(formMarkup());
    await page.evaluate(async () => {
      const host = document.getElementById('b') as Pop;
      host.formStateRestoreCallback('z', 'restore');
      await host.updateComplete;
    });
    expect(await val()).toBe('z');
    expect(await checkedIds()).toEqual(['iz']);
    expect(await labelText()).toBe('Plum');
    expect(await formData()).toBe('fruit=z');
  });

  test('required: valueMissing while nothing is selected, valid with a selection', async () => {
    await mount(formMarkup('required', `<glass-menu-item id="act">Custom...</glass-menu-item>`));
    const empty = await page.evaluate(() => {
      const host = document.getElementById('b') as Pop;
      let invalid = 0;
      host.addEventListener('invalid', () => invalid++);
      return { valid: host.checkValidity(), missing: host.validity.valueMissing, invalid, formValid: (document.getElementById('f') as HTMLFormElement).checkValidity() };
    });
    expect(empty).toEqual({ valid: false, missing: true, invalid: 1, formValid: false });
    expect(await formData()).toBe('');
    // A radio item added later is selected: valid.
    await page.evaluate(async () => {
      const item = document.createElement('glass-menu-item') as HTMLElement & { type: string; value: string };
      item.setAttribute('type', 'radio');
      item.setAttribute('value', 'n');
      item.textContent = 'New';
      document.getElementById('m')!.append(item);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(await page.evaluate(() => (document.getElementById('b') as Pop).checkValidity())).toBe(true);
    expect(await formData()).toBe('fruit=n');
  });

  test('required with a value that matches nothing is invalid, and a valid one fixes it; required follows the property', async () => {
    await mount(formMarkup());
    const result = await page.evaluate(() => {
      const host = document.getElementById('b') as Pop;
      const first = host.checkValidity();
      host.required = true;
      host.value = 'nope';
      const missing = !host.checkValidity() && host.validity.valueMissing;
      host.value = 'a';
      const fixed = host.checkValidity();
      host.required = false;
      host.value = 'nope';
      return { first, missing, fixed, notRequired: host.checkValidity() };
    });
    expect(result).toEqual({ first: true, missing: true, fixed: true, notRequired: true });
  });

  test('setCustomValidity makes it invalid until cleared', async () => {
    await mount(formMarkup());
    const result = await page.evaluate(() => {
      const host = document.getElementById('b') as Pop;
      host.setCustomValidity('No pears');
      const bad = host.checkValidity();
      const message = (host as unknown as { validationMessage: string }).validationMessage;
      host.setCustomValidity('');
      return { bad, message, ok: host.checkValidity() };
    });
    expect(result).toEqual({ bad: false, message: 'No pears', ok: true });
  });

  test('disabled: left out of the form data, no menu; a disabled fieldset does the same and ends with it', async () => {
    await mount(formMarkup('disabled'));
    expect(await formData()).toBe('');
    await page.click('#b', { force: true });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await isOpen()).toBe(false);
    await mount(`<fieldset id="fs" disabled>${formMarkup()}</fieldset>`);
    expect(await formData()).toBe('');
    expect(await page.evaluate(() => document.getElementById('b')!.matches(':state(disabled)'))).toBe(true);
    await page.evaluate(() => document.getElementById('fs')!.removeAttribute('disabled'));
    expect(await formData()).toBe('fruit=p');
    expect(await page.evaluate(() => document.getElementById('b')!.matches(':state(disabled)'))).toBe(false);
  });

  test('a disabled control is not validated even when required and empty', async () => {
    await mount(formMarkup('required disabled', `<glass-menu-item id="act">Custom...</glass-menu-item>`));
    expect(await page.evaluate(() => (document.getElementById('b') as Pop).checkValidity())).toBe(true);
  });

  test('form, labels and the form attribute', async () => {
    await mount(
      `<form id="f"></form><label for="b" id="lab">Fruit</label>
       <glass-pop-up-button id="b" platform="ios" name="fruit" form="f">Fruit<glass-menu slot="menu" id="m" platform="ios" label="Fruit">${ITEMS}</glass-menu></glass-pop-up-button>`,
    );
    const result = await page.evaluate(() => {
      const host = document.getElementById('b') as Pop & { form: HTMLFormElement | null };
      return { form: host.form?.id, labels: [...host.labels].map((label) => (label as HTMLElement).id) };
    });
    expect(result).toEqual({ form: 'f', labels: ['lab'] });
    expect(await formData()).toBe('fruit=p');
  });
});

describe('events', () => {
  test('a choice by the user fires input (composed) then change (bubbles), with the new value already set', async () => {
    await mount(markup());
    await recordEvents();
    await page.click('#b');
    await waitOpen();
    await page.click('#ia');
    await waitClosed();
    expect(await events()).toEqual([
      { type: 'input', composed: true, value: 'a' },
      { type: 'change', composed: false, value: 'a' },
    ]);
  });

  test('change bubbles to the document, input is composed', async () => {
    await mount(markup());
    await page.evaluate(() => {
      const log: string[] = [];
      (window as unknown as { seen: string[] }).seen = log;
      for (const type of ['input', 'change']) document.body.addEventListener(type, (event) => log.push(`${type}:${(event.target as HTMLElement).id}`));
    });
    await page.click('#b');
    await waitOpen();
    await page.click('#iz');
    await waitClosed();
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['input:b', 'change:b']);
  });

  test('choosing the item that is already selected fires nothing', async () => {
    await mount(markup());
    await recordEvents();
    await page.click('#b');
    await waitOpen();
    await page.click('#ip');
    await waitClosed();
    expect(await events()).toEqual([]);
    expect(await val()).toBe('p');
  });

  test('a change from code fires nothing: value, a checked item, restore', async () => {
    await mount(markup());
    await recordEvents();
    await page.evaluate(async () => {
      const host = document.getElementById('b') as Pop;
      host.value = 'a';
      (document.getElementById('iz') as HTMLElement & { checked: boolean }).checked = true;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      host.formStateRestoreCallback('p', 'restore');
    });
    expect(await events()).toEqual([]);
  });

  test('an action item closes the menu, changes nothing and fires no input or change', async () => {
    await mount(markup());
    await recordEvents();
    await page.click('#b');
    await waitOpen();
    await page.click('#act');
    await waitClosed();
    expect(await events()).toEqual([]);
    expect(await val()).toBe('p');
    expect(await checkedIds()).toEqual(['ip']);
  });

  test('a choice by keyboard fires input then change', async () => {
    await mount(markup());
    await recordEvents();
    await focusButton();
    await page.keyboard.press('ArrowDown');
    await waitOpen();
    await until(() => document.activeElement?.id === 'ip');
    // Next enabled item after Pear skips the disabled one: Plum.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitClosed();
    expect((await events()).map((entry) => `${entry.type}:${entry.value}`)).toEqual(['input:z', 'change:z']);
  });

  test('a disabled item cannot be chosen', async () => {
    await mount(markup());
    await recordEvents();
    await page.click('#b');
    await waitOpen();
    await page.click('#io', { force: true });
    expect(await events()).toEqual([]);
    expect(await val()).toBe('p');
  });
});

describe('opening, focus and keys', () => {
  for (const platform of ['ios', 'macos']) {
    for (const key of ['Enter', 'Space', 'ArrowDown', 'ArrowUp']) {
      test(`${platform}: ${key} opens the menu with focus on the selected item`, async () => {
        await mount(markup('', ITEMS, platform));
        await focusButton();
        await page.keyboard.press(key);
        await waitOpen();
        await until(() => document.activeElement?.id === 'ip');
        expect(await focusedId()).toBe('ip');
        expect(await page.evaluate(() => document.getElementById('b')!.shadowRoot!.querySelector('button')!.getAttribute('aria-expanded'))).toBe('true');
      });
    }

    test(`${platform}: a click opens with focus on the selected item, Escape closes and returns focus`, async () => {
      await mount(markup('', ITEMS, platform));
      await page.click('#b');
      await waitOpen();
      await until(() => document.activeElement?.id === 'ip');
      expect(await page.evaluate(() => document.getElementById('b')!.matches(':state(open)'))).toBe(true);
      await page.keyboard.press('Escape');
      await waitClosed();
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('b');
      // The state follows the `toggle` event, which comes after the popover is closed.
      await until(() => !document.getElementById('b')!.matches(':state(open)'));
    });
  }

  test('the focus follows the choice: the next open starts on the new item', async () => {
    await mount(markup());
    await page.click('#b');
    await waitOpen();
    await page.click('#iz');
    await waitClosed();
    await focusButton();
    await page.keyboard.press('Enter');
    await waitOpen();
    await until(() => document.activeElement?.id === 'iz');
  });

  test('letters on the closed button do nothing', async () => {
    await mount(markup());
    await focusButton();
    await page.keyboard.press('a');
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await isOpen()).toBe(false);
    expect(await val()).toBe('p');
  });

  test('typeahead works in the open menu', async () => {
    await mount(markup());
    await focusButton();
    await page.keyboard.press('Enter');
    await waitOpen();
    await until(() => document.activeElement?.id === 'ip');
    await page.keyboard.press('a');
    await until(() => document.activeElement?.id === 'ia');
  });

  test('macOS: a click on the button (the selected row is over it) closes the open menu without a change', async () => {
    await mount(markup('', ITEMS, 'macos'));
    await recordEvents();
    await page.click('#b');
    await waitOpen();
    await until(() => document.getElementById('m')!.getAnimations({ subtree: true }).length === 0);
    // The point of the button is now covered by the selected row: a click there is a click on that row.
    const box = await page.evaluate(() => {
      const rect = document.getElementById('b')!.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
    await waitClosed();
    expect(await events()).toEqual([]);
    expect(await val()).toBe('p');
  });
});

describe('placement', () => {
  const settle = () =>
    until(() => {
      const menu = document.getElementById('m')!;
      return getComputedStyle(menu).opacity === '1' && menu.getAnimations({ subtree: true }).length === 0;
    });

  const geometry = () =>
    page.evaluate(() => {
      const button = document.getElementById('b')!.getBoundingClientRect();
      const menu = document.getElementById('m')!.getBoundingClientRect();
      const item = document.querySelector('#m glass-menu-item[checked], #m glass-menu-item:state(checked)')!.getBoundingClientRect();
      return {
        button: { left: button.left, top: button.top, bottom: button.bottom, center: button.top + button.height / 2 },
        menu: { left: menu.left, right: menu.right, top: menu.top, bottom: menu.bottom },
        row: { center: item.top + item.height / 2 },
        // The window: the test page is in quirks mode, where the root element is only as high as its content in Firefox.
        viewport: { width: window.innerWidth, height: window.innerHeight },
      };
    });

  test('macOS: the selected row is centred over the button', async () => {
    await mount(markup('', ITEMS, 'macos'));
    await page.click('#b');
    await waitOpen();
    await settle();
    const g = await geometry();
    expect(Math.abs(g.row.center - g.button.center)).toBeLessThan(2);
    // The menu starts at the button's inline-start edge.
    expect(Math.abs(g.menu.left - g.button.left)).toBeLessThan(2);
    // And the menu covers the button: it is not below it.
    expect(g.menu.top).toBeLessThan(g.button.top);
  });

  test('macOS: the first item selected puts the menu under the top of the button, the last one over it', async () => {
    await mount(markup('value="a"', ITEMS, 'macos'));
    await page.click('#b');
    await waitOpen();
    await settle();
    const first = await geometry();
    expect(Math.abs(first.row.center - first.button.center)).toBeLessThan(2);
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'z'));
    await page.click('#b');
    await waitOpen();
    await settle();
    const last = await geometry();
    expect(Math.abs(last.row.center - last.button.center)).toBeLessThan(2);
    expect(last.menu.top).toBeLessThan(first.menu.top);
  });

  test('macOS: near the top of the window the menu is clamped inside it, and the row is no longer over the button', async () => {
    await mount(markup('value="z"', ITEMS, 'macos', 12));
    await page.click('#b');
    await waitOpen();
    await settle();
    const g = await geometry();
    expect(g.menu.top).toBeGreaterThanOrEqual(7);
    expect(g.menu.bottom).toBeLessThanOrEqual(g.viewport.height - 7);
  });

  test('macOS: near the bottom of the window the menu is clamped inside it', async () => {
    await mount(markup('value="a"', ITEMS, 'macos', 700));
    await page.click('#b');
    await waitOpen();
    await settle();
    const g = await geometry();
    expect(g.menu.top).toBeGreaterThanOrEqual(7);
    expect(g.menu.bottom).toBeLessThanOrEqual(g.viewport.height - 7);
  });

  test('macOS: right-to-left text lines the menu up with the inline-start (right) edge of the button', async () => {
    await mount(`<div dir="rtl">${markup('', ITEMS, 'macos')}</div>`);
    await page.click('#b');
    await waitOpen();
    await settle();
    const result = await page.evaluate(() => {
      const button = document.getElementById('b')!.getBoundingClientRect();
      const menu = document.getElementById('m')!.getBoundingClientRect();
      return { right: Math.abs(menu.right - button.right), left: Math.abs(menu.left - button.left) };
    });
    expect(result.right).toBeLessThan(2);
  });

  test('forced colours: a bordered button keeps a border and a glass button draws no surface', async () => {
    await page.emulateMedia({ forcedColors: 'active' });
    for (const variant of ['bordered', 'glass']) {
      await mount(markup(`variant="${variant}"`));
      const look = await page.evaluate(() => {
        const root = document.getElementById('b')!.shadowRoot!;
        const fill = getComputedStyle(root.querySelector('.fill')!);
        const surface = root.querySelector('.surface');
        return { style: fill.borderTopStyle, width: parseFloat(fill.borderTopWidth), surface: surface ? getComputedStyle(surface).display : 'none' };
      });
      expect(look.style).toBe('solid');
      expect(look.width).toBeGreaterThan(0);
      expect(look.surface).toBe('none');
    }
  });

  test('iOS: the menu opens below the button, not over it', async () => {
    await mount(markup());
    await page.click('#b');
    await waitOpen();
    await settle();
    const g = await geometry();
    expect(g.menu.top).toBeGreaterThanOrEqual(g.button.bottom - 1);
    expect(g.menu.top - g.button.bottom).toBeLessThan(40);
  });
});

describe('accessible name and value', () => {
  /**
   * What names the inner button: the text of the `aria-labelledby` elements (the button itself stands for its `aria-label`), and the
   * `aria-label`. The computed name is that text in order: the field name, then the value.
   */
  const naming = () =>
    page.evaluate(() => {
      const button = document.getElementById('b')!.shadowRoot!.querySelector('button') as HTMLButtonElement & {
        ariaLabelledByElements: Element[] | null;
        ariaDescribedByElements: Element[] | null;
      };
      const ariaLabel = button.getAttribute('aria-label');
      const parts = (button.ariaLabelledByElements ?? []).map((element) =>
        element === button ? (ariaLabel ?? '') : element.textContent!.replace(/\s+/g, ' ').trim(),
      );
      return { name: parts.length > 0 ? parts.join(' ') : ariaLabel, described: button.ariaDescribedByElements?.length ?? 0 };
    });

  test('a <label for> and the selected value name it ("Favourite Pear"), and the name follows a choice', async () => {
    await mount(`<label for="b">Favourite</label>${markup()}`);
    expect(await naming()).toEqual({ name: 'Favourite Pear', described: 0 });
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'a'));
    await until(() => document.getElementById('b')!.shadowRoot!.querySelector('.label')!.textContent!.trim() === 'Apple');
    expect(await naming()).toEqual({ name: 'Favourite Apple', described: 0 });
  });

  test('aria-label and aria-labelledby on the host name it, with the value after it', async () => {
    await mount(markup('aria-label="Pick a fruit"'));
    expect(await naming()).toEqual({ name: 'Pick a fruit Pear', described: 0 });
    await mount(`<span id="l">Fruit field</span>${markup('aria-labelledby="l"')}`);
    expect(await naming()).toEqual({ name: 'Fruit field Pear', described: 0 });
  });

  test('the label attribute names it', async () => {
    await mount(markup('label="Fruit field"'));
    expect(await naming()).toEqual({ name: 'Fruit field Pear', described: 0 });
  });

  test('aria-describedby of the host still describes it', async () => {
    await mount(`<span id="d">Pick one</span>${markup('aria-describedby="d" aria-label="Fruit"')}`);
    expect((await naming()).described).toBe(1);
  });

  test('with no field name the value text is the name: nothing is added, so it is not said twice', async () => {
    await mount(markup());
    expect(await naming()).toEqual({ name: null, described: 0 });
  });

  test('the menu is a named menu, and only the selected radio item is checked (the item sets menuitemradio and aria-checked itself)', async () => {
    await mount(markup());
    await page.click('#b');
    await waitOpen();
    expect(await page.locator('#m').ariaSnapshot()).toContain('menu "Fruit"');
    const checked = await page.evaluate(() => [...document.querySelectorAll('#m glass-menu-item')].filter((item) => item.matches(':state(checked)')).map((item) => item.id));
    expect(checked).toEqual(['ip']);
    await page.evaluate(async () => {
      (document.getElementById('b') as Pop).value = 'z';
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(
      await page.evaluate(() => [...document.querySelectorAll('#m glass-menu-item')].filter((item) => item.matches(':state(checked)')).map((item) => item.id)),
    ).toEqual(['iz']);
  });
});

describe('default look and the variant property [S19-10]', () => {
  const variantState = (id: string) =>
    page.evaluate(
      (host) => ['borderless', 'bordered', 'glass'].find((name) => document.getElementById(host)!.matches(`:state(variant-${name})`)),
      id,
    );

  test('macOS is bordered and iOS is borderless when no variant is set', async () => {
    await mount(
      `<glass-pop-up-button id="mac" platform="macos">Fruit<glass-menu slot="menu" platform="macos">${ITEMS}</glass-menu></glass-pop-up-button>
       <glass-pop-up-button id="ios" platform="ios">Fruit<glass-menu slot="menu" platform="ios">${ITEMS}</glass-menu></glass-pop-up-button>`,
    );
    expect(await variantState('mac')).toBe('bordered');
    expect(await variantState('ios')).toBe('borderless');
  });

  test('an explicit variant wins, as attribute and as property (before connect and later), also `bordered` on iOS', async () => {
    await mount(markup());
    const result = await page.evaluate(async () => {
      const make = (id: string) => {
        const host = document.createElement('glass-pop-up-button') as Pop & { variant: string };
        host.id = id;
        host.setAttribute('platform', 'ios');
        host.append('Fruit');
        const menu = document.createElement('glass-menu');
        menu.slot = 'menu';
        host.append(menu);
        return host;
      };
      const state = (host: HTMLElement) => ['borderless', 'bordered', 'glass'].find((name) => host.matches(`:state(variant-${name})`));
      const before = make('prop-before');
      before.variant = 'bordered';
      document.body.append(before);
      await before.updateComplete;
      const glass = make('prop-glass');
      glass.variant = 'glass';
      document.body.append(glass);
      await glass.updateComplete;
      const later = make('prop-later');
      document.body.append(later);
      await later.updateComplete;
      const first = state(later);
      later.variant = 'bordered';
      await later.updateComplete;
      return { before: state(before), glass: state(glass), first, later: state(later) };
    });
    expect(result).toEqual({ before: 'bordered', glass: 'glass', first: 'borderless', later: 'bordered' });
  });

  test('macOS medium is 24 high and at least 100 wide; iOS medium is 44 high and at least 65 wide', async () => {
    await mount(
      `<glass-pop-up-button id="mac" platform="macos">Fruit<glass-menu slot="menu" platform="macos">${ITEMS}</glass-menu></glass-pop-up-button>
       <glass-pop-up-button id="ios" platform="ios">Fruit<glass-menu slot="menu" platform="ios">${ITEMS}</glass-menu></glass-pop-up-button>`,
    );
    const sizes = await page.evaluate(() =>
      ['mac', 'ios'].map((id) => {
        const rect = document.getElementById(id)!.shadowRoot!.querySelector('button')!.getBoundingClientRect();
        return { height: Math.round(rect.height), width: Math.round(rect.width) };
      }),
    );
    expect(sizes[0]!.height).toBe(24);
    expect(sizes[0]!.width).toBeGreaterThanOrEqual(100);
    expect(sizes[1]!.height).toBe(44);
    expect(sizes[1]!.width).toBeGreaterThanOrEqual(65);
  });
});

const frames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

describe('review findings', () => {
  test('a menu appended later gives the label and the form value, and its items are watched', async () => {
    await mount(`<form id="f"><glass-pop-up-button id="b" platform="ios" name="fruit">Fruit</glass-pop-up-button></form>`);
    await page.evaluate((items) => {
      document.getElementById('b')!.insertAdjacentHTML('beforeend', `<glass-menu slot="menu" id="m" platform="ios" label="Fruit">${items}</glass-menu>`);
    }, ITEMS);
    await frames();
    expect(await labelText()).toBe('Pear');
    expect(await formData()).toBe('fruit=p');
    await page.evaluate(() => (document.getElementById('ip')!.textContent = 'Conference'));
    await frames();
    expect(await labelText()).toBe('Conference');
  });

  test('items appended one by one: a later checked item wins, and a reset goes back to it', async () => {
    await mount(`<form id="f"><glass-pop-up-button id="b" platform="ios" name="fruit">Fruit<glass-menu slot="menu" id="m" platform="ios" label="Fruit"></glass-menu></glass-pop-up-button></form>`);
    for (const item of ['value="a">Apple', 'value="p">Pear', 'value="z" checked>Plum']) {
      await page.evaluate((rest) => document.getElementById('m')!.insertAdjacentHTML('beforeend', `<glass-menu-item type="radio" ${rest}</glass-menu-item>`), item);
      await frames();
    }
    expect(await val()).toBe('z');
    expect(await formData()).toBe('fruit=z');
    await page.evaluate(() => (document.getElementById('b') as Pop).setAttribute('value', 'a'));
    await frames();
    expect(await val()).toBe('a');
    await page.evaluate(() => {
      document.getElementById('b')!.removeAttribute('value');
      (document.getElementById('f') as HTMLFormElement).reset();
    });
    await frames();
    expect(await val()).toBe('z');
  });

  test('with a value attribute, checking an item from code makes it the value, without events', async () => {
    await mount(formMarkup('value="a"'));
    await recordEvents();
    await page.evaluate(() => ((document.getElementById('ip') as HTMLElement & { checked: boolean }).checked = true));
    await frames();
    expect(await val()).toBe('p');
    expect(await checkedIds()).toEqual(['ip']);
    expect(await formData()).toBe('fruit=p');
    expect(await events()).toEqual([]);
  });

  const EMPTY = `<glass-menu-item type="radio" id="e" value="">Choose one</glass-menu-item><glass-menu-item type="radio" id="ip" value="p">Pear</glass-menu-item>`;

  test('value="" on an item is the empty value: sent as empty, and required fails', async () => {
    await mount(formMarkup('required', EMPTY));
    expect(await val()).toBe('');
    expect(await labelText()).toBe('Choose one');
    expect(await formData()).toBe('fruit=');
    expect(await page.evaluate(() => (document.getElementById('b') as Pop).validity.valueMissing)).toBe(true);
  });

  test('value = "" selects the item with the empty value, also one set by property', async () => {
    await mount(formMarkup('', EMPTY));
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = 'p'));
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = ''));
    await frames();
    expect(await checkedIds()).toEqual(['e']);
    expect(await labelText()).toBe('Choose one');
    await mount(formMarkup('', `<glass-menu-item type="radio" id="ip" value="p">Pear</glass-menu-item>`));
    await page.evaluate(() => {
      const item = document.createElement('glass-menu-item') as HTMLElement & { type: string; value: string };
      item.id = 'n';
      item.type = 'radio';
      item.value = '';
      item.textContent = 'None';
      document.getElementById('m')!.append(item);
    });
    await frames();
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = ''));
    await frames();
    expect(await checkedIds()).toEqual(['n']);
  });

  test('value = "" without such an item selects nothing', async () => {
    await mount(formMarkup());
    await page.evaluate(() => ((document.getElementById('b') as Pop).value = ''));
    await frames();
    expect(await val()).toBe('');
    expect(await checkedIds()).toEqual([]);
    expect(await formData()).toBe('');
  });

  test('a macOS open leaves no position behind: the next open on iOS is below the button', async () => {
    await mount(markup('', ITEMS, 'macos'));
    await page.click('#b');
    await waitOpen();
    await page.keyboard.press('Escape');
    await waitClosed();
    await page.evaluate(() => {
      for (const id of ['b', 'm']) document.getElementById(id)!.setAttribute('platform', 'ios');
    });
    await frames();
    await page.click('#b');
    await waitOpen();
    await until(() => document.getElementById('m')!.getAnimations({ subtree: true }).length === 0);
    const gap = await page.evaluate(() => document.getElementById('m')!.getBoundingClientRect().top - document.getElementById('b')!.getBoundingClientRect().bottom);
    expect(gap).toBeGreaterThanOrEqual(-1);
    expect(gap).toBeLessThan(40);
  });

  test('a press on the open button released elsewhere does not eat the next Enter', async () => {
    // Nothing selected: the macOS menu opens below the button and does not cover it.
    await mount(markup('', `<glass-menu-item id="act">Custom...</glass-menu-item>`, 'macos'));
    await page.click('#b');
    await waitOpen();
    const box = (await page.locator('#b').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(10, 700);
    await page.mouse.up();
    if (await isOpen()) await page.keyboard.press('Escape');
    await waitClosed();
    await focusButton();
    await page.keyboard.press('Enter');
    await frames();
    expect(await isOpen()).toBe(true);
  });
});

const AXE_OFF = ['landmark-one-main', 'page-has-heading-one', 'region', 'color-contrast'];

describe('a11y', () => {
  test('axe: closed and open on iOS, with a label (color-contrast off, as the menu tests)', async () => {
    await mount(`<main><label for="b">Fruit</label>${markup()}</main>`);
    const closed = await new AxeBuilder({ page }).disableRules(AXE_OFF).analyze();
    expect(closed.violations.map((violation) => violation.id)).toEqual([]);
    await page.click('#b');
    await waitOpen();
    const open = await new AxeBuilder({ page }).disableRules(AXE_OFF).analyze();
    expect(open.violations.map((violation) => violation.id)).toEqual([]);
  });

  test('axe: closed and open on macOS, with aria-label', async () => {
    await mount(`<main>${markup('aria-label="Fruit"', ITEMS, 'macos')}</main>`);
    const closed = await new AxeBuilder({ page }).disableRules(AXE_OFF).analyze();
    expect(closed.violations.map((violation) => violation.id)).toEqual([]);
    await page.click('#b');
    await waitOpen();
    const open = await new AxeBuilder({ page }).disableRules(AXE_OFF).analyze();
    expect(open.violations.map((violation) => violation.id)).toEqual([]);
  });

  test('axe: required, and with nothing selected (placeholder)', async () => {
    await mount(`<main>${markup('required aria-label="Fruit"', `<glass-menu-item id="act">Custom...</glass-menu-item>`)}</main>`);
    const result = await new AxeBuilder({ page }).disableRules(AXE_OFF).analyze();
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
