// glass-picker (S27): choices, value and form. The wheel itself is tested in tests/bases/wheel-base.test.ts.
import { expect, test } from 'bun:test';
import { wheelHarness, type Picker } from '../bases/wheel-harness';

const h = wheelHarness();

const SIZES = '<option value="s">Small</option><option value="m">Medium</option><option value="l" label="Large size">L</option>';
const GROUPS = '<optgroup label="Size"><option value="s">Small</option><option value="m">Medium</option></optgroup><optgroup label="Colour"><option>Red</option><option>Blue</option></optgroup>';

test('the choices come from option children: label or text, value or text', async () => {
  await h.mount(`<glass-picker id="p" aria-label="Size">${SIZES}<option>  Extra
    large </option></glass-picker>`);
  expect(await h.page.locator('#p .row').allInnerTexts()).toEqual(['Small', 'Medium', 'Large size', 'Extra large']);
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('End');
  expect(await h.value()).toBe('Extra large');
});

test('without a value, or with an unknown one, the first choice that can be chosen is the value, like a select', async () => {
  await h.mount(
    `<glass-picker id="p" aria-label="Size">${SIZES}</glass-picker><glass-picker id="q" aria-label="Size" value="xl">${SIZES}</glass-picker><glass-picker id="r" aria-label="Size">${SIZES.replace('value="s"', 'value="s" disabled')}</glass-picker>`,
  );
  expect([await h.value('#p'), await h.value('#q'), await h.value('#r')]).toEqual(['s', 's', 'm']);
});

test('a value set before its choice exists is taken when the choice arrives', async () => {
  await h.mount('<form><glass-picker id="p" name="size" aria-label="Size" value="m"></glass-picker></form>');
  expect(await h.formData()).toEqual([]);
  await h.page.evaluate(async (options) => {
    const host = document.querySelector('#p') as Picker;
    host.innerHTML = options;
    await new Promise((resolve) => setTimeout(resolve));
    await host.updateComplete;
  }, SIZES);
  expect(await h.formData()).toEqual([['size', 'm']]);
  await h.settle();
  expect(await h.centred()).toEqual(['Medium']);
});

test('changed, added and removed choices redraw the wheel', async () => {
  await h.mount(`<glass-picker id="p" aria-label="Size" value="m">${SIZES}</glass-picker>`);
  await h.page.evaluate(async () => {
    const host = document.querySelector('#p') as Picker;
    host.querySelector('option')!.remove();
    host.querySelector('option')!.textContent = 'Middle';
    await new Promise((resolve) => setTimeout(resolve));
    await host.updateComplete;
  });
  await h.settle();
  expect(await h.centred()).toEqual(['Middle']);
  expect(await h.value()).toBe('m');
});

test('each optgroup is a wheel, named by its label, in a group named by the host', async () => {
  await h.mount(`<glass-picker id="p" aria-label="Shirt" value="m,Blue">${GROUPS}</glass-picker>`);
  expect(await h.page.getByRole('group', { name: 'Shirt' }).count()).toBe(1);
  expect(await h.page.getByRole('listbox', { name: 'Size' }).count()).toBe(1);
  expect(await h.page.getByRole('listbox', { name: 'Colour' }).count()).toBe(1);
  expect(await h.centred()).toEqual(['Medium', 'Blue']);
  expect(await h.page.evaluate(() => (document.querySelector('#p') as Picker).values)).toEqual(['m', 'Blue']);
});

test('several wheels: one form entry per wheel, and a change of one keeps the others', async () => {
  await h.mount(`<form><glass-picker id="p" name="shirt" aria-label="Shirt" value="m,Blue">${GROUPS}</glass-picker></form>`);
  await h.record();
  await h.page.locator('#p .wheel').first().focus();
  await h.page.keyboard.press('ArrowUp');
  expect(await h.formData()).toEqual([['shirt', 's'], ['shirt', 'Blue']]);
  expect(await h.log()).toEqual(['input:s,Blue', 'change:s,Blue']);
  await h.page.evaluate(() => ((document.querySelector('#p') as Picker).values = ['m', 'Red']));
  expect(await h.value()).toBe('m,Red');
});

test('values set before the element is registered are kept', async () => {
  const values = await h.page.evaluate(async (groups) => {
    const host = document.createElement('glass-picker') as Picker;
    host.innerHTML = groups;
    host.values = ['m', 'Blue'];
    document.body.append(host);
    window.glassWheels.defineAll();
    await host.updateComplete;
    return [host.values, host.value];
  }, GROUPS);
  expect(values).toEqual([['m', 'Blue'], 'm,Blue']);
});

test('submit, reset and restore', async () => {
  await h.mount(`<form><glass-picker id="p" name="size" aria-label="Size" value="m">${SIZES}</glass-picker></form>`);
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('ArrowDown');
  expect(await h.formData()).toEqual([['size', 'l']]);
  await h.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await h.formData()).toEqual([['size', 'm']]);
  await h.settle();
  expect(await h.centred()).toEqual(['Medium']);
  await h.page.evaluate(() => (document.querySelector('#p') as Picker).formStateRestoreCallback('s', 'restore'));
  expect(await h.formData()).toEqual([['size', 's']]);
});

test('a custom error makes the form invalid, and clearing it valid again', async () => {
  await h.mount(`<form><glass-picker id="p" name="size" aria-label="Size">${SIZES}</glass-picker></form>`);
  const valid = await h.page.evaluate(() => {
    const host = document.querySelector('#p') as Picker;
    const form = document.querySelector('form')!;
    const before = form.checkValidity();
    host.setCustomValidity('Sold out');
    const during = form.checkValidity();
    host.setCustomValidity('');
    return [before, during, form.checkValidity()];
  });
  expect(valid).toEqual([true, false, true]);
});

test('without choices there is nothing to submit and the keys do nothing', async () => {
  await h.mount('<form><glass-picker id="p" name="size" aria-label="Size"></glass-picker></form>');
  await h.page.locator('#p .wheel').focus();
  for (const key of ['ArrowDown', 'End', 'a']) await h.page.keyboard.press(key);
  expect(await h.formData()).toEqual([]);
});
