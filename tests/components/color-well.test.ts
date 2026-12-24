// glass-color-well (S30): value model, form, opening and closing by pointer and keys, focus, events, sheet, settings, accessibility.
import { expect, test } from 'bun:test';
import { colorImageHarness, type Control } from './color-image-harness';

const t = colorImageHarness();
const WELL = 'glass-color-well';

const open = () => t.page.evaluate(() => document.querySelector('glass-color-well')!.shadowRoot!.querySelector('.popover')!.matches(':popover-open'));
const waitOpen = (state: boolean) =>
  t.page.waitForFunction((s) => document.querySelector('glass-color-well')!.shadowRoot!.querySelector('.popover')!.matches(':popover-open') === s, state);
/** Waits for the open animation, so a click hits what it aims at. */
const settled = () =>
  t.page.waitForFunction(() => document.querySelector('glass-color-well')!.shadowRoot!.getAnimations().every((animation) => animation.playState !== 'running'));
const focusIn = () => t.page.evaluate(() => document.querySelector('glass-color-well')!.shadowRoot!.activeElement?.localName ?? null);

test('a native button, named by its label and its colour, that says it opens a dialog', async () => {
  await t.mount(`<label for="c">Tint</label><${WELL} id="c" value="#0088FF"></${WELL}><${WELL} aria-label="Edge"></${WELL}>`);
  const button = await t.page.evaluate(() => {
    const el = document.querySelector('glass-color-well')!.shadowRoot!.querySelector('button')!;
    return [el.type, el.getAttribute('aria-haspopup'), el.getAttribute('aria-expanded'), el.ariaLabelledByElements?.map((label) => label.textContent)];
  });
  expect(button).toEqual(['button', 'dialog', 'false', ['Tint', '#0088ff']]);
  // A name that is only text gets the colour too.
  expect(await t.page.getByRole('button', { name: 'Edge #000000' }).count()).toBe(1);
});

test('works in a form: submit, reset, restore, disabled', async () => {
  await t.mount(`<form><${WELL} name="tint" value="#112233" aria-label="Tint"></${WELL}></form>`);
  expect(await t.formData()).toEqual([['tint', '#112233']]);
  await t.page.evaluate(() => ((document.querySelector('glass-color-well') as Control).value = '#ABCDEF'));
  expect(await t.formData()).toEqual([['tint', '#abcdef']]);
  await t.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await t.formData()).toEqual([['tint', '#112233']]);
  await t.page.evaluate(() => (document.querySelector('glass-color-well') as Control).formStateRestoreCallback('#00ff00', 'restore'));
  expect(await t.formData()).toEqual([['tint', '#00ff00']]);
  await t.page.evaluate(() => document.querySelector('glass-color-well')!.setAttribute('disabled', ''));
  expect(await t.formData()).toEqual([]);
});

test('an empty well is black, like the native input', async () => {
  await t.mount(`<form><${WELL} name="tint" aria-label="Tint"></${WELL}></form>`);
  expect(await t.formData()).toEqual([['tint', '#000000']]);
});

test('a click opens the picker and moves the focus into it; a second click closes it', async () => {
  await t.mount(`<div style="padding:40px 300px"><${WELL} aria-label="Tint"></${WELL}></div>`);
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await t.page.waitForFunction(() => document.querySelector('glass-color-well')!.shadowRoot!.activeElement?.localName === 'glass-color-picker');
  expect(await t.page.locator(WELL).evaluate((el) => el.matches(':state(open)'))).toBe(true);
  await settled();
  await t.page.locator(WELL).click();
  await waitOpen(false);
  await t.page.waitForTimeout(100);
  expect(await open()).toBe(false);
});

test('a click on its label and click() open it, and listeners see one click', async () => {
  await t.mount(`<div style="padding:40px 300px"><label for="c">Tint</label><${WELL} id="c"></${WELL}></div>`);
  await t.page.evaluate(() => {
    const seen = ((window as unknown as { clicks: number[] }).clicks = [] as number[]);
    document.querySelector('glass-color-well')!.addEventListener('click', () => seen.push(1));
  });
  const clicks = () => t.page.evaluate(() => (window as unknown as { clicks: number[] }).clicks.length);
  await t.page.locator('label[for="c"]').click();
  await waitOpen(true);
  expect(await clicks()).toBe(1);
  await t.page.keyboard.press('Escape');
  await waitOpen(false);
  await t.page.evaluate(() => (document.querySelector('glass-color-well') as HTMLElement).click());
  await waitOpen(true);
  expect(await clicks()).toBe(2);
});

test('colorName names the colour of the well, from the opaque hex', async () => {
  await t.mount(`<${WELL} alpha value="#ff000080" aria-label="Tint"></${WELL}>`);
  await t.page.evaluate(async () => {
    const el = document.querySelector('glass-color-well') as Control;
    el.strings = { colorName: (hex: string) => `<${hex}>` };
    await el.updateComplete;
  });
  expect(await t.page.getByRole('button', { name: 'Tint <#ff0000>' }).count()).toBe(1);
});

test('Tab reaches the well, and it is one Tab stop', async () => {
  await t.mount(`<input id="before"><${WELL} aria-label="Tint"></${WELL}><input id="after">`);
  const active = () => t.page.evaluate(() => document.activeElement?.id || document.activeElement?.localName);
  await t.page.locator('#before').focus();
  await t.page.keyboard.press('Tab');
  expect(await active()).toBe('glass-color-well');
  await t.page.keyboard.press('Tab');
  expect(await active()).toBe('after');
});

test('Enter and Space open it, Escape closes it and gives the focus back', async () => {
  await t.mount(`<div style="padding:40px 300px"><${WELL} aria-label="Tint"></${WELL}></div>`);
  for (const key of ['Enter', ' ']) {
    await t.page.evaluate(() => (document.querySelector('glass-color-well') as HTMLElement).focus());
    expect(await focusIn()).toBe('button');
    await t.page.keyboard.press(key);
    await waitOpen(true);
    await t.page.waitForFunction(() => document.querySelector('glass-color-well')!.shadowRoot!.activeElement?.localName === 'glass-color-picker');
    await t.page.keyboard.press('Escape');
    await waitOpen(false);
    expect(await focusIn()).toBe('button');
  }
});

test('picking changes the well live: input with the new value, then one change', async () => {
  await t.mount(`<form style="padding:40px 300px"><${WELL} name="tint" aria-label="Tint"></${WELL}></form>`);
  await t.record(WELL);
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await settled();
  const cell = t.page.locator(`${WELL} .cell`).nth(50);
  const color = (await cell.getAttribute('data-color'))!;
  await cell.click();
  expect(await t.log()).toEqual([`input:${color}`, `change:${color}`]);
  expect(await t.formData()).toEqual([['tint', color]]);
  expect(await t.page.getByRole('button', { name: `Tint ${color}`, expanded: true }).count()).toBe(1);
  // Switching the view inside is not an event of the well.
  await t.page.getByRole('radio', { name: 'Sliders' }).check({ force: true });
  expect((await t.log()).length).toBe(2);
  expect(await open()).toBe(true);
});

test('alpha reaches the picker and the form', async () => {
  await t.mount(`<form style="padding:40px 300px"><${WELL} name="tint" alpha value="#ff000080" aria-label="Tint"></${WELL}></form>`);
  expect(await t.formData()).toEqual([['tint', '#ff000080']]);
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await t.page.getByRole('spinbutton', { name: 'Opacity' }).fill('100');
  expect(await t.formData()).toEqual([['tint', '#ff0000ff']]);
});

test('a disabled well does not open, and disabling closes it', async () => {
  await t.mount(`<fieldset style="padding:40px 300px" disabled><${WELL} aria-label="Tint"></${WELL}></fieldset>`);
  await t.page.locator(WELL).click({ force: true });
  expect(await open()).toBe(false);
  await t.page.evaluate(() => (document.querySelector('fieldset')!.disabled = false));
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await t.page.evaluate(() => (document.querySelector('fieldset')!.disabled = true));
  await waitOpen(false);
});

test('in a narrow window the picker is a sheet as wide as the window', async () => {
  await t.page.setViewportSize({ width: 400, height: 800 });
  await t.mount(`<${WELL} aria-label="Tint" platform="ios"></${WELL}>`);
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await settled();
  expect(await t.page.locator(`${WELL} .popover`).getAttribute('data-glass-presentation')).toBe('sheet');
  expect((await t.page.locator(`${WELL} .picker`).boundingBox())!.width).toBeGreaterThan(340);
});

test('in a low window (a phone on its side, a low sheet) every view stays inside the window, keeps its size and scrolls', async () => {
  await t.touch();
  for (const [width, height] of [[844, 390], [844, 320], [600, 390]] as const) {
    await t.page.setViewportSize({ width, height });
    for (const view of ['grid', 'spectrum', 'sliders']) {
      await t.mount(`<div style="text-align:center"><${WELL} aria-label="Tint" platform="ios" motion="none"></${WELL}></div>`);
      await t.page.evaluate((v) => ((document.querySelector('glass-color-well')!.shadowRoot!.querySelector('glass-color-picker') as Control).view = v), view);
      await t.page.locator(WELL).click();
      await waitOpen(true);
      await settled();
      const box = (await t.page.locator(`${WELL} .picker`).boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // A usable part shows, and the whole picker can be reached.
      expect(box.height).toBeGreaterThan(180);
      const scrolled = await t.page.locator(`${WELL} .picker`).evaluate((el) => {
        const sideways = el.scrollWidth - el.clientWidth;
        el.scrollTop = el.scrollHeight;
        const hex = el.shadowRoot!.querySelector('.hex')!.getBoundingClientRect();
        return { sideways, hexInside: hex.bottom <= el.getBoundingClientRect().bottom };
      });
      expect(scrolled).toEqual({ sideways: 0, hexInside: true });
      // The colours are still touch targets (28 on a coarse pointer).
      if (view === 'grid') expect(await t.page.locator(`${WELL} .cell`).first().evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(28);
    }
  }
});

test('settings: size and platform from the component, an area and configure()', async () => {
  await t.page.evaluate(() => window.glassColorImage.configure({ platform: 'macos', controlSize: 'large' }));
  await t.mount(
    `<${WELL} aria-label="a"></${WELL}><glass-config control-size="small"><${WELL} aria-label="b"></${WELL}><${WELL} aria-label="c" platform="ios" control-size="medium"></${WELL}></glass-config>`,
  );
  const sizes = await t.page.locator(WELL).evaluateAll((all) => all.map((el) => `${(el as HTMLElement).offsetWidth}x${(el as HTMLElement).offsetHeight}`));
  expect(sizes).toEqual(['56x32', '38x20', '28x28']);
});

test('axe finds nothing, closed and open', async () => {
  await t.mount(`<div style="padding:40px 300px"><${WELL} aria-label="Tint"></${WELL}></div>`);
  expect(await t.axe()).toEqual([]);
  await t.page.locator(WELL).click();
  await waitOpen(true);
  await settled();
  expect(await t.axe()).toEqual([]);
  expect(await t.page.getByRole('dialog', { name: 'Colors' }).count()).toBe(1);
});
