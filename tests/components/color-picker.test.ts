// glass-color-picker (S30): value model, form, grid, spectrum, sliders, hex, keys, events, motion, accessibility.
import { expect, test } from 'bun:test';
import { colorImageHarness, type Control } from './color-image-harness';

const t = colorImageHarness();
const PICKER = 'glass-color-picker';

/** The centre of the first match inside the picker. */
async function centre(selector: string): Promise<{ x: number; y: number }> {
  const box = (await t.page.locator(`${PICKER} ${selector}`).first().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The part of the picker that has the focus, as `class` and `aria-label`. */
const focused = () =>
  t.page.evaluate(() => {
    const el = document.querySelector('glass-color-picker')!.shadowRoot!.activeElement;
    return el ? `${el.className.split(' ').at(-1)}|${el.getAttribute('aria-label')}` : null;
  });

test('the value is lower case hex, black when it cannot be read, and keeps the opacity only with alpha', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" value="#08F"></${PICKER}>`);
  const values = await t.page.evaluate(async () => {
    const el = document.querySelector('glass-color-picker') as Control;
    const out = [el.value];
    for (const raw of ['#ABCDEF', 'red', '', '#11223344']) {
      el.value = raw;
      out.push(el.value);
    }
    el.setAttribute('alpha', '');
    out.push(el.value);
    el.value = '#fff';
    out.push(el.value);
    return out;
  });
  expect(values).toEqual(['#0088ff', '#abcdef', '#000000', '#000000', '#112233', '#11223344', '#ffffffff']);
});

test('works in a form: submit, reset, restore, disabled fieldset', async () => {
  await t.mount(`<form><fieldset><${PICKER} name="tint" value="#112233" aria-label="Tint"></${PICKER}></fieldset></form>`);
  expect(await t.formData()).toEqual([['tint', '#112233']]);
  await t.page.evaluate(() => ((document.querySelector('glass-color-picker') as Control).value = '#abcdef'));
  expect(await t.formData()).toEqual([['tint', '#abcdef']]);
  await t.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await t.formData()).toEqual([['tint', '#112233']]);
  await t.page.evaluate(() => (document.querySelector('glass-color-picker') as Control).formStateRestoreCallback('#00ff00', 'restore'));
  expect(await t.formData()).toEqual([['tint', '#00ff00']]);
  await t.page.evaluate(() => (document.querySelector('fieldset')!.disabled = true));
  expect(await t.formData()).toEqual([]);
  await t.record(PICKER);
  await t.page.locator(`${PICKER} .cell`).nth(30).click({ force: true });
  expect(await t.log()).toEqual([]);
});

test('setCustomValidity makes the form invalid', async () => {
  await t.mount(`<form><${PICKER} name="tint" aria-label="Tint"></${PICKER}></form>`);
  const result = await t.page.evaluate(() => {
    const el = document.querySelector('glass-color-picker') as Control;
    const before = document.querySelector('form')!.checkValidity();
    el.setCustomValidity('No');
    return [before, document.querySelector('form')!.checkValidity(), el.validity.customError];
  });
  expect(result).toEqual([true, false, true]);
});

test('grid: a click picks the colour under it, with one input and one change', async () => {
  await t.mount(`<${PICKER} aria-label="Tint"></${PICKER}>`);
  await t.record(PICKER);
  const cell = t.page.locator(`${PICKER} .cell`).nth(40);
  const color = (await cell.getAttribute('data-color'))!;
  await cell.click();
  expect(await t.value(PICKER)).toBe(color);
  expect(await t.log()).toEqual([`input:${color}`, `change:${color}`]);
  expect(await cell.getAttribute('aria-selected')).toBe('true');
  expect(await t.page.locator(`${PICKER} [aria-selected="true"]`).count()).toBe(1);
  // The same one again is no change.
  await cell.click();
  expect((await t.log()).length).toBe(2);
});

test('grid: a drag picks every colour it passes and commits once, also in right-to-left text', async () => {
  for (const dir of ['ltr', 'rtl']) {
    await t.mount(`<div dir="${dir}"><${PICKER} aria-label="Tint"></${PICKER}></div>`);
    await t.record(PICKER);
    const cells = t.page.locator(`${PICKER} .cell`);
    const colors = await cells.evaluateAll((all) => all.map((cell) => (cell as HTMLElement).dataset.color!));
    const at = async (index: number) => {
      const box = (await cells.nth(index).boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    await t.page.mouse.move(...(await at(24)));
    await t.page.mouse.down();
    await t.page.mouse.move(...(await at(25)));
    await t.page.mouse.move(...(await at(37)));
    await t.page.mouse.up();
    expect(await t.log()).toEqual([`input:${colors[24]}`, `input:${colors[25]}`, `input:${colors[37]}`, `change:${colors[37]}`]);
    expect(await focused()).toBe(`cell|${colors[37]}`);
  }
});

test('grid: arrows move the focus, Enter and Space pick; one Tab stop', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" value="#ffffff"></${PICKER}>`);
  await t.record(PICKER);
  expect(await t.page.locator(`${PICKER} .cell[tabindex="0"]`).count()).toBe(1);
  const colors = await t.page.locator(`${PICKER} .cell`).evaluateAll((all) => all.map((cell) => (cell as HTMLElement).dataset.color!));
  await t.page.locator(`${PICKER} .cell[tabindex="0"]`).focus();
  await t.page.keyboard.press('ArrowDown');
  await t.page.keyboard.press('ArrowRight');
  expect(await focused()).toBe(`cell|${colors[13]}`);
  expect(await t.log()).toEqual([]);
  await t.page.keyboard.press('Enter');
  expect(await t.value(PICKER)).toBe(colors[13]!);
  await t.page.keyboard.press('ArrowDown');
  await t.page.keyboard.press(' ');
  expect(await t.log()).toEqual([13, 13, 25, 25].map((index, i) => `${i % 2 ? 'change' : 'input'}:${colors[index]}`));
});

test('the view control switches the view and fires nothing on the picker', async () => {
  await t.mount(`<${PICKER} aria-label="Tint"></${PICKER}>`);
  await t.record(PICKER);
  await t.page.getByRole('radio', { name: 'Spectrum' }).focus();
  await t.page.getByRole('radio', { name: 'Grid' }).focus();
  await t.page.keyboard.press('ArrowRight');
  await t.page.locator(`${PICKER} .spectrum`).waitFor();
  await t.page.keyboard.press('ArrowRight');
  await t.page.locator(`${PICKER} .sliders`).waitFor();
  expect(await t.page.evaluate(() => (document.querySelector('glass-color-picker') as Control).view)).toBe('sliders');
  expect(await t.log()).toEqual([]);
});

test('spectrum: a press and a drag set hue and lightness, and one change ends it', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum"></${PICKER}>`);
  await t.record(PICKER);
  const box = (await t.page.locator(`${PICKER} .spectrum`).boundingBox())!;
  await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await t.page.mouse.down();
  expect(await t.value(PICKER)).toMatch(/^#0[0-4]f[c-f]f[c-f]$/); // the middle is cyan
  // Past the corner: clamped to white, and the drag goes on outside.
  await t.page.mouse.move(box.x + box.width + 50, box.y - 50);
  // Firefox delivers a move with the next frame.
  await t.page.waitForFunction(() => (document.querySelector('glass-color-picker') as Control).value === '#ffffff');
  await t.page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
  await t.page.mouse.up();
  const end = await t.value(PICKER);
  expect(end).toMatch(/^#0[0-4]f[c-f]0[0-4]$/); // a third is green
  const log = await t.log();
  expect(log.filter((entry) => entry.startsWith('change'))).toEqual([`change:${end}`]);
  expect(log.at(-1)).toBe(`change:${end}`);
  // The thumb sits where the pointer let go.
  const thumb = await centre('.thumb');
  expect(Math.abs(thumb.x - (box.x + box.width / 3))).toBeLessThan(2);
  expect(Math.abs(thumb.y - (box.y + box.height / 2))).toBeLessThan(2);
});

test('spectrum keys: Left and Right are the hue, Up and Down the lightness, the focus follows the axis', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum" value="#ff0000"></${PICKER}>`);
  await t.record(PICKER);
  await t.page.getByRole('slider', { name: 'Hue' }).focus();
  await t.page.keyboard.press('Shift+ArrowRight');
  expect(await t.value(PICKER)).toBe('#ff2b00');
  for (let i = 0; i < 5; i++) await t.page.keyboard.press('ArrowRight');
  expect(await t.value(PICKER)).toBe('#ff4000');
  await t.page.keyboard.press('PageDown');
  expect(await focused()).toBe('lightness|Lightness');
  expect(await t.value(PICKER)).toBe('#cc3300');
  await t.page.keyboard.press('ArrowLeft');
  expect(await focused()).toBe('hue|Hue');
  // One Tab stop, on the axis that was used last.
  expect(await t.page.locator(`${PICKER} .axis[tabindex="0"]`).count()).toBe(1);
  expect((await t.log()).filter((entry) => entry.startsWith('change')).length).toBe(8);
});

test('spectrum: black and white keep the hue', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum" value="#0000ff"></${PICKER}>`);
  await t.page.getByRole('slider', { name: 'Hue' }).focus();
  for (let i = 0; i < 5; i++) await t.page.keyboard.press('PageDown');
  expect(await t.value(PICKER)).toBe('#000000');
  for (let i = 0; i < 5; i++) await t.page.keyboard.press('PageUp');
  expect(await t.value(PICKER)).toBe('#0000ff');
});

test('spectrum keys keep the saturation; from a grey, a hue step gives a full colour and a lightness step a grey', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum" value="#995c5c"></${PICKER}>`);
  const set = (value: string) =>
    t.page.evaluate(async (v) => {
      const el = document.querySelector('glass-color-picker') as Control;
      el.value = v;
      await el.updateComplete;
    }, value);
  await t.page.getByRole('slider', { name: 'Hue' }).focus();
  await t.page.keyboard.press('ArrowRight');
  // hsl(1 25% 48%): one degree further, as muted as before.
  expect(await t.value(PICKER)).toBe('#995d5c');
  await set('#808080');
  await t.page.keyboard.press('ArrowUp');
  expect(await t.value(PICKER)).toBe('#828282');
  await t.page.keyboard.press('ArrowRight');
  expect(await t.value(PICKER)).toMatch(/^#ff0[0-9a-f]{3}$/);
});

test('sliders: each one sets its channel by key and by number', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="sliders" value="#102030"></${PICKER}>`);
  await t.record(PICKER);
  await t.page.getByRole('slider', { name: 'Red' }).focus();
  await t.page.keyboard.press('End');
  expect(await t.value(PICKER)).toBe('#ff2030');
  const green = t.page.getByRole('spinbutton', { name: 'Green' });
  await green.fill('128');
  expect(await t.value(PICKER)).toBe('#ff8030');
  await green.press('Tab');
  expect(await t.log()).toEqual(['input:#ff2030', 'change:#ff2030', 'input:#ff8030', 'change:#ff8030']);
  // Out of range is clamped when it is committed; an empty field goes back to the value.
  await green.fill('999');
  await green.press('Tab');
  expect(await t.value(PICKER)).toBe('#ffff30');
  expect(await green.inputValue()).toBe('255');
  await green.fill('');
  await green.press('Tab');
  expect(await t.value(PICKER)).toBe('#ffff30');
  expect(await green.inputValue()).toBe('255');
});

test('sliders: a pointer drag moves the colour', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="sliders" value="#000000"></${PICKER}>`);
  await t.record(PICKER);
  const box = (await t.page.locator(`${PICKER} [data-channel="b"] glass-slider`).boundingBox())!;
  await t.page.mouse.move(box.x + 20, box.y + box.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(box.x + box.width + 40, box.y + box.height / 2, { steps: 4 });
  await t.page.mouse.up();
  expect(await t.value(PICKER)).toBe('#0000ff');
  expect((await t.log()).filter((entry) => entry.startsWith('change'))).toEqual(['change:#0000ff']);
});

test('alpha adds an opacity slider, and the other ways to pick keep the opacity', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" alpha value="#ff0000"></${PICKER}>`);
  await t.page.getByRole('spinbutton', { name: 'Opacity' }).fill('50');
  expect(await t.value(PICKER)).toBe('#ff000080');
  await t.page.locator(`${PICKER} .cell`).first().click();
  expect(await t.value(PICKER)).toBe('#ffffff80');
  const hex = t.page.getByRole('textbox', { name: 'Hex color' });
  await hex.fill('#00ff00');
  await hex.press('Enter');
  expect(await t.value(PICKER)).toBe('#00ff0080');
  // Three digits hold no opacity, with or without the #; four do.
  for (const [text, value] of [['#abc', '#aabbcc80'], ['def', '#ddeeff80'], ['#abc4', '#aabbcc44'], ['abc8', '#aabbcc88']] as const) {
    await hex.fill(text);
    await hex.press('Enter');
    expect(await t.value(PICKER)).toBe(value);
  }
  await hex.fill('#00ff00ff');
  await hex.press('Enter');
  expect(await t.value(PICKER)).toBe('#00ff00ff');
});

test('hex: a valid text is taken on Enter, a bad one goes back', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" value="#123456"></${PICKER}>`);
  await t.record(PICKER);
  const hex = t.page.getByRole('textbox', { name: 'Hex color' });
  await hex.fill('F80');
  expect(await t.log()).toEqual([]);
  await hex.press('Enter');
  expect(await t.log()).toEqual(['input:#ff8800', 'change:#ff8800']);
  expect(await hex.inputValue()).toBe('#ff8800');
  await hex.fill('nonsense');
  await hex.press('Enter');
  expect(await t.value(PICKER)).toBe('#ff8800');
  expect(await hex.inputValue()).toBe('#ff8800');
  expect((await t.log()).length).toBe(2);
});

test('the eyedropper button is there only with the API, picks a colour, and Escape picks none', async () => {
  await t.page.evaluate(() => {
    let calls = 0;
    (window as unknown as { EyeDropper: unknown }).EyeDropper = class {
      open() {
        return calls++ === 0 ? Promise.resolve({ sRGBHex: '#13579b' }) : Promise.reject(new DOMException('', 'AbortError'));
      }
    };
  });
  await t.mount(`<${PICKER} aria-label="Tint"></${PICKER}>`);
  await t.record(PICKER);
  const button = t.page.getByRole('button', { name: 'Pick a color from the screen' });
  await button.click();
  await t.page.waitForFunction(() => (window as unknown as { log: string[] }).log.length === 2);
  await button.click();
  await t.page.waitForTimeout(50);
  expect(await t.log()).toEqual(['input:#13579b', 'change:#13579b']);
  await t.page.evaluate(() => delete (window as unknown as { EyeDropper?: unknown }).EyeDropper);
  await t.mount(`<${PICKER} aria-label="Tint"></${PICKER}>`);
  expect(await t.page.locator(`${PICKER} glass-icon-button`).count()).toBe(0);
});

test('hex-field="sliders" shows the hex field with the sliders only', async () => {
  const counts: number[] = [];
  for (const view of ['grid', 'spectrum', 'sliders']) {
    await t.mount(`<${PICKER} aria-label="Tint" hex-field="sliders" view="${view}"></${PICKER}>`);
    counts.push(await t.page.getByRole('textbox', { name: 'Hex color' }).count());
  }
  expect(counts).toEqual([0, 0, 1]);
});

test('strings replace the texts, all or some', async () => {
  await t.mount(`<${PICKER} aria-label="Farbe"></${PICKER}>`);
  await t.page.evaluate(async () => {
    const el = document.querySelector('glass-color-picker') as Control;
    el.strings = { grid: 'Raster', colorName: (hex: string) => `Farbe ${hex}` };
    await el.updateComplete;
  });
  expect(await t.page.getByRole('grid', { name: 'Raster' }).count()).toBe(1);
  expect(await t.page.getByRole('gridcell', { name: 'Farbe #ffffff' }).count()).toBe(1);
  expect(await t.page.getByRole('radio', { name: 'Sliders' }).count()).toBe(1);
});

test('a disabled picker takes no pointer and no keys; disabling ends a drag', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum" value="#ff0000"></${PICKER}>`);
  await t.record(PICKER);
  const box = (await t.page.locator(`${PICKER} .spectrum`).boundingBox())!;
  await t.page.mouse.move(box.x + 30, box.y + 30);
  await t.page.mouse.down();
  const at = await t.value(PICKER);
  await t.page.evaluate(async () => {
    const el = document.querySelector('glass-color-picker') as Control & { disabled: boolean };
    el.disabled = true;
    await el.updateComplete;
  });
  expect(await t.page.locator(PICKER).evaluate((el) => el.matches(':state(dragging)'))).toBe(false);
  // Enabled again with the pointer still down: the old drag must not come back to life.
  await t.page.evaluate(() => ((document.querySelector('glass-color-picker') as Control & { disabled: boolean }).disabled = false));
  await t.page.mouse.move(box.x + 130, box.y + 130, { steps: 3 });
  await t.page.waitForTimeout(100);
  await t.page.mouse.up();
  expect(await t.value(PICKER)).toBe(at);
  await t.page.evaluate(async () => {
    const el = document.querySelector('glass-color-picker') as Control & { disabled: boolean };
    el.disabled = true;
    await el.updateComplete;
  });
  await t.page.mouse.click(box.x + 60, box.y + 60);
  expect(await t.value(PICKER)).toBe(at);
});

test('Reduce Motion: the thumb grows at once', async () => {
  await t.mount(`<${PICKER} aria-label="Tint" view="spectrum" motion="reduced"></${PICKER}>`);
  const box = (await t.page.locator(`${PICKER} .spectrum`).boundingBox())!;
  await t.page.mouse.move(box.x + 30, box.y + 30);
  await t.page.mouse.down();
  expect(await t.page.locator(`${PICKER} .spectrum .thumb`).evaluate((el) => getComputedStyle(el).getPropertyValue('--glass-motion-scale'))).toBe('1.2');
  await t.page.mouse.up();
});

test('axe finds nothing in the three views, in light and dark', async () => {
  for (const scheme of ['light', 'dark'])
    for (const view of ['grid', 'spectrum', 'sliders']) {
      await t.mount(`<div style="background:${scheme === 'dark' ? 'black' : 'white'}"><${PICKER} aria-label="Tint" alpha view="${view}" color-scheme="${scheme}"></${PICKER}></div>`);
      expect(await t.axe()).toEqual([]);
    }
});
