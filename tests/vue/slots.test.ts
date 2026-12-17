// Slots through the Vue wrapper (G26 B11): default slot text, a named slot element, text in a named slot.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('B11: default slot text is the label, and a named slot element is assigned to its slot', async () => {
  await h.mount('Slots', {}, true);
  const result = await h.page.evaluate(() => {
    const button = document.querySelector('#element-icon')!;
    const icon = button.querySelector('#ic')!;
    return {
      label: button.textContent!.trim(),
      slotAttribute: icon.getAttribute('slot'),
      assigned: (icon.assignedSlot as HTMLSlotElement | null)?.name,
    };
  });
  expect(result).toEqual({ label: 'Label', slotAttribute: 'icon', assigned: 'icon' });
});

test('B11: text in a named slot is wrapped in a span that is assigned to the slot', async () => {
  await h.mount('Slots', {}, true);
  const result = await h.page.evaluate(() => {
    const button = document.querySelector('#text-icon')!;
    const wrapper = button.querySelector('span[slot="icon"]') as HTMLElement;
    return {
      text: wrapper.textContent,
      display: wrapper.style.display,
      assigned: (wrapper.assignedSlot as HTMLSlotElement | null)?.name,
      // The label stays a plain text node of the default slot.
      children: [...button.childNodes].map((n) => n.textContent!.trim()).filter(Boolean),
    };
  });
  expect(result).toEqual({ text: 'star', display: 'contents', assigned: 'icon', children: ['Label', 'star'] });
});

test('B11: slots render the same before define()', async () => {
  await h.mount('Slots');
  expect(await h.page.evaluate(() => document.querySelector('#ic')!.getAttribute('slot'))).toBe('icon');
  await h.define();
  expect(await h.page.evaluate(() => (document.querySelector('#ic')!.assignedSlot as HTMLSlotElement | null)?.name)).toBe('icon');
});
