// GlassButton in a form, through the Vue wrapper (G26 B9): listeners fall through to the element, and the wrapper
// does not stop or re-dispatch `click`.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('S12 B1: a `value` prop on the buttons of an alert (a property) is what the alert closes with', async () => {
  await h.mount('AlertValue');
  const result = await h.page.evaluate(async () => {
    const alert = document.getElementById('alert') as HTMLElement & { show(): Promise<boolean>; returnValue: string; open: boolean };
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    await alert.show();
    for (let i = 0; i < 10; i++) await frame();
    const closed = new Promise((resolve) => alert.addEventListener('close', resolve, { once: true }));
    document.getElementById('delete')!.click();
    await closed;
    const clicked = alert.returnValue;
    await alert.show();
    for (let i = 0; i < 10; i++) await frame();
    return { clicked };
  });
  expect(result).toEqual({ clicked: 'delete' });
  await h.page.keyboard.press('Escape');
  await h.page.waitForFunction(() => !(document.getElementById('alert') as HTMLElement & { open: boolean }).open);
  expect(await h.page.evaluate(() => (document.getElementById('alert') as HTMLElement & { returnValue: string }).returnValue)).toBe('keep');
});

test('S21: the action sheet and the activity view work through the wrappers: value, `files` as a property, @close', async () => {
  await h.mount('Dialogs');
  const result = await h.page.evaluate(async () => {
    type Dialog = HTMLElement & { show(): Promise<boolean>; close(value: string): Promise<boolean>; returnValue: string };
    const sheet = document.getElementById('sheet') as Dialog;
    await sheet.show();
    const closed = new Promise((resolve) => sheet.addEventListener('close', resolve, { once: true }));
    document.getElementById('save')!.click();
    await closed;
    const view = document.getElementById('view') as Dialog;
    await view.show();
    const activities = [...view.shadowRoot!.querySelectorAll('glass-collection-item')].map((item) => item.textContent!.trim());
    await view.close('x');
    return { value: sheet.returnValue, activities };
  });
  expect(result).toEqual({ value: 'save', activities: ['Save'] });
  await h.page.waitForFunction(() => document.getElementById('closes')!.textContent === '2');
});

test('S31: the command palette through the wrappers: the app filters on @input, a row gets one @click, @close has the value', async () => {
  await h.mount('Palette');
  const rows = () => h.page.evaluate(() => [...document.querySelectorAll('glass-list-row')].map((row) => [row.getAttribute('value'), row.getAttribute('keywords')]));
  expect(await rows()).toHaveLength(3);
  await h.page.evaluate(() => (document.getElementById('palette') as HTMLElement & { show(): Promise<boolean> }).show());
  await h.page.keyboard.type('zo');
  await h.page.waitForFunction(() => document.querySelectorAll('glass-list-row').length === 1);
  await h.settle();
  expect(await rows()).toEqual([['zoom', 'k-zoom']]);
  await h.page.keyboard.press('Enter');
  await h.page.waitForFunction(() => window.vueFixture.state.events.length > 0);
  const { clicks, events } = await h.state();
  expect([clicks, events]).toEqual([['zoom'], ['close:zoom']]);
  // `loading` is a property that follows the state: no "Nothing" while the app fetches.
  await h.page.evaluate(() => void (window.vueFixture.state.loading = true));
  await h.settle();
  expect(await h.page.evaluate(() => (document.getElementById('palette') as HTMLElement & { loading: boolean }).loading)).toBe(true);
  expect(h.messages).toEqual([]);
});

test('S22: a panel works through the wrapper: place, size, labels, @close', async () => {
  await h.mount('Dialogs');
  const result = await h.page.evaluate(async () => {
    const panel = document.getElementById('panel') as HTMLElement & { show(): Promise<boolean>; close(): Promise<boolean> };
    await panel.show();
    const dialog = panel.shadowRoot!.querySelector('dialog')!;
    const buttons = [...panel.shadowRoot!.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'));
    const box = [dialog.style.getPropertyValue('--_x'), dialog.offsetWidth];
    await panel.close();
    return { buttons, box };
  });
  expect(result).toEqual({ buttons: ['Verplaats', 'Close'], box: ['40', 300] });
  await h.page.waitForFunction(() => document.getElementById('closes')!.textContent === '1');
});

test('B9: @submit.prevent on the form gets one submit with the button name and value', async () => {
  await h.mount('ButtonForms');
  await h.page.locator('#b-plain').click();
  await h.settle();
  expect((await h.state()).submits).toEqual(['plain:q=a&action=save']);
  expect(h.messages).toEqual([]);
});

test('B9: @click.prevent on an ancestor stops the submit', async () => {
  await h.mount('ButtonForms');
  await h.page.locator('#b-ancestor').click();
  await h.settle();
  const state = await h.state();
  expect(state.clicks).toEqual(['ancestor']);
  expect(state.submits).toEqual([]);
});

test('B9: @click.prevent on the wrapper stops the submit', async () => {
  await h.mount('ButtonForms');
  await h.page.locator('#b-wrapper').click();
  await h.settle();
  const state = await h.state();
  expect(state.clicks).toEqual(['wrapper']);
  expect(state.submits).toEqual([]);
});
