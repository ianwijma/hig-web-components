// GlassButton in a form, through the Vue wrapper (G26 B9): listeners fall through to the element, and the wrapper
// does not stop or re-dispatch `click`.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('B9: @submit.prevent on the form gets one submit with the button name and value', async () => {
  await h.mount('ButtonForms', {}, true);
  await h.page.locator('#b-plain').click();
  await h.settle();
  expect((await h.state()).submits).toEqual(['plain:q=a&action=save']);
  expect(h.messages).toEqual([]);
});

test('B9: @click.prevent on an ancestor stops the submit', async () => {
  await h.mount('ButtonForms', {}, true);
  await h.page.locator('#b-ancestor').click();
  await h.settle();
  const state = await h.state();
  expect(state.clicks).toEqual(['ancestor']);
  expect(state.submits).toEqual([]);
});

test('B9: @click.prevent on the wrapper stops the submit', async () => {
  await h.mount('ButtonForms', {}, true);
  await h.page.locator('#b-wrapper').click();
  await h.settle();
  const state = await h.state();
  expect(state.clicks).toEqual(['wrapper']);
  expect(state.submits).toEqual([]);
});
