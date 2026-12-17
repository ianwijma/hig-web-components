// Events through the Vue wrapper (G26 B10): listeners are real DOM listeners on the element.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('B10: @click gets a MouseEvent', async () => {
  await h.mount('Events');
  await h.page.locator('#sw').click();
  await h.settle();
  expect((await h.state()).events).toEqual(['click:MouseEvent']);
});

test('S04 W-2: @scroll and @scrollend of a scroll view fire on a real scroll; the wrapper registered the elements', async () => {
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-scroll-view'))).toBe(false);
  await h.mount('Scroll');
  expect(await h.page.evaluate(() => ['glass-scroll-view', 'glass-separator'].map((tag) => window.vueFixture.registered(tag)))).toEqual([true, true]);
  await h.page.evaluate(() => {
    document.getElementById('sv')!.scrollTop = 80;
  });
  await h.page.waitForFunction(() => window.vueFixture.state.events.includes('scrollend'));
  const events = (await h.state()).events;
  expect(events).toContain('scroll');
  expect(events.filter((event) => event === 'scrollend').length).toBe(1);
  expect(await h.page.evaluate(() => document.getElementById('sv')!.getAttribute('edge-effect'))).toBe('hard');
  expect(h.messages).toEqual([]);
});

test('B10: @glass-test gets the dispatched CustomEvent', async () => {
  await h.mount('Events');
  await h.page.evaluate(() =>
    document.querySelector('#sw')!.dispatchEvent(new CustomEvent('glass-test', { detail: { n: 7 }, bubbles: true, composed: true })),
  );
  expect((await h.state()).events).toEqual(['glass-test:CustomEvent:{"n":7}']);
});
