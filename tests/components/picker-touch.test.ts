// A real touch on a wheel picker (S27), sent through the DevTools protocol, so the browser's own scrolling takes part. Chromium only.
import { expect, test } from 'bun:test';
import { engineName, wheelHarness } from '../bases/wheel-harness';

const h = wheelHarness({ hasTouch: true, isMobile: engineName === 'chromium' ? true : undefined, viewport: { width: 390, height: 700 } });
const only = engineName === 'chromium' ? test : test.skip;

const OPTIONS = Array.from({ length: 40 }, (_, index) => `<option>Item ${index}</option>`).join('');
const PAGE = `<meta name="viewport" content="width=device-width"><div style="height:200px"></div><glass-picker id="p" aria-label="Item" value="Item 20">${OPTIONS}</glass-picker><div style="height:3000px"></div>`;

async function swipe(from: { x: number; y: number }, dx: number, dy: number, hold = 0): Promise<void> {
  const client = await h.page.context().newCDPSession(h.page);
  const at = (step: number) => [{ x: from.x + (dx * step) / 10, y: from.y + (dy * step) / 10 }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let step = 1; step <= 10; step++) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step) });
  if (hold) await h.page.waitForTimeout(hold);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await client.detach();
}

only('a finger turns the wheel and the page stays where it is', async () => {
  await h.mount(PAGE);
  await swipe(await h.middle(), 0, -96, 150);
  await h.settle();
  expect(await h.value()).toBe('Item 23');
  expect(await h.centred()).toEqual(['Item 23']);
  expect(await h.page.evaluate(() => window.scrollY)).toBe(0);
});

only('a quick swipe turns on after the finger is gone', async () => {
  await h.mount(PAGE);
  await swipe(await h.middle(), 0, -96);
  await h.settle();
  expect(Number((await h.value()).slice(5))).toBeGreaterThan(24);
});

only('a tap on a row turns to it, and a touch device gets the iOS look', async () => {
  await h.mount(PAGE);
  expect(await h.page.locator('#p').evaluate((host) => host.matches(':state(platform-ios)'))).toBe(true);
  const { x, y } = await h.middle();
  await h.page.touchscreen.tap(x, y + 32);
  await h.settle();
  expect(await h.value()).toBe('Item 21');
});
