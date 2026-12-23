// Registration by the wrappers (G26 D: G26-a): importing registers nothing, the first mount registers the element
// before it is created, and an app that registered it already is fine.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('importing the wrapper bundle registers no element', async () => {
  // The bundle is loaded in beforeEach and nothing is mounted yet.
  const registered = await h.page.evaluate(() =>
    ['glass-switch', 'glass-button', 'glass-tabler-icon', 'glass-surface', 'glass-spinner', 'glass-sheet', 'glass-page-sheet', 'glass-form-sheet', 'glass-alert', 'glass-full-screen-cover'].map((tag) => window.vueFixture.registered(tag)),
  );
  expect(registered).toEqual([false, false, false, false, false, false, false, false, false, false]);
});

test('the first mount registers the element, and only the ones that are used', async () => {
  await h.mount('Events');
  const result = await h.page.evaluate(() => ({
    switchRegistered: window.vueFixture.registered('glass-switch'),
    buttonRegistered: window.vueFixture.registered('glass-button'),
    iconRegistered: window.vueFixture.registered('glass-tabler-icon'),
  }));
  expect(result).toEqual({ switchRegistered: true, buttonRegistered: false, iconRegistered: false });
});

test('G26-e: a switch and a button work with no define() anywhere: their parts are registered too', async () => {
  await h.mount('Props', { loading: true });
  const result = await h.page.evaluate(() => {
    const button = document.querySelector('#btn')!;
    const spinner = button.shadowRoot?.querySelector('glass-spinner');
    return {
      surface: window.vueFixture.registered('glass-surface'),
      spinner: window.vueFixture.registered('glass-spinner'),
      spinnerUpgraded: spinner?.matches(':defined'),
    };
  });
  expect(result).toEqual({ surface: true, spinner: true, spinnerUpgraded: true });
  expect(h.messages).toEqual([]);
});

test('the element is upgraded the moment it is created, not later', async () => {
  // Right after the synchronous mount, before any await: the element must already be a GlassSwitch.
  const result = await h.page.evaluate(() => {
    window.vueFixture.mount('Events');
    const sw = document.querySelector('glass-switch') as HTMLElement & { updateComplete?: Promise<unknown> };
    return { instance: sw instanceof window.vueFixture.GlassSwitch, hasUpdate: sw.updateComplete !== undefined, defined: sw.matches(':defined') };
  });
  expect(result).toEqual({ instance: true, hasUpdate: true, defined: true });
});

test('an app that called define() first still works, with no error', async () => {
  await h.mount('Model', {}, true);
  await h.page.locator('#sw').click();
  await h.settle();
  expect((await h.state()).on).toBe(true);
  expect(h.messages).toEqual([]);
});
