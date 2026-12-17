// Events through the Vue wrapper (G26 B10): listeners are real DOM listeners on the element.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('B10: @click gets a MouseEvent', async () => {
  await h.mount('Events', {}, true);
  await h.page.locator('#sw').click();
  await h.settle();
  expect((await h.state()).events).toEqual(['click:MouseEvent']);
});

test('B10: @glass-test gets the dispatched CustomEvent', async () => {
  await h.mount('Events', {}, true);
  await h.page.evaluate(() =>
    document.querySelector('#sw')!.dispatchEvent(new CustomEvent('glass-test', { detail: { n: 7 }, bubbles: true, composed: true })),
  );
  expect((await h.state()).events).toEqual(['glass-test:CustomEvent:{"n":7}']);
});

test('B10: a custom event also reaches the handler before define()', async () => {
  await h.mount('Events');
  await h.page.evaluate(() => document.querySelector('#sw')!.dispatchEvent(new CustomEvent('glass-test', { detail: 1 })));
  expect((await h.state()).events).toEqual(['glass-test:CustomEvent:1']);
});
