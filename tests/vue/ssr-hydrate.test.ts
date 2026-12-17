// A server-rendered page hydrated in the browser (G26 B13): no mismatch warning, and the client then applies the
// properties the server left out (model, icon).
import { beforeAll, expect, test } from 'bun:test';
import { serverBundle } from './bundle';
import { useFixture } from './harness';

const h = useFixture();
let html: string;

beforeAll(async () => {
  html = await ((await import(await serverBundle('./hydrate-ssr-entry.ts'))) as typeof import('./hydrate-ssr-entry')).html();
}, 120_000);

test('B13: the server markup has the attributes and no properties', () => {
  expect(html).toBe(
    '<form><glass-switch name="wifi" motion="none"></glass-switch><glass-tabler-icon></glass-tabler-icon><glass-button name="action" value="save">Save</glass-button></form>',
  );
});

async function applied() {
  return h.page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as HTMLInputElement;
    const icon = document.querySelector('glass-tabler-icon') as HTMLElement & { icon?: { name: string } };
    return {
      checked: sw.checked,
      motion: sw.getAttribute('motion'),
      icon: icon.icon?.name,
      label: document.querySelector('glass-button')!.textContent,
    };
  });
}

test('B13: the app defined the elements first: no mismatch warning, model and icon applied', async () => {
  await h.page.evaluate(() => {
    window.vueFixture.defineNested();
    window.vueFixture.defineApp();
  });
  await h.page.evaluate((markup) => window.vueFixture.hydrate(markup), html);
  await h.settle();
  expect(h.messages).toEqual([]);
  expect(await applied()).toEqual({ checked: true, motion: 'none', icon: 'shopping-cart', label: 'Save' });
});

test('B13: the wrappers register the elements while hydrating: no mismatch warning, model and icon applied', async () => {
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-switch'))).toBe(false);
  await h.page.evaluate(() => window.vueFixture.defineNested());
  await h.page.evaluate((markup) => window.vueFixture.hydrate(markup), html);
  await h.settle();
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-switch'))).toBe(true);
  expect(h.messages).toEqual([]);
  expect(await applied()).toEqual({ checked: true, motion: 'none', icon: 'shopping-cart', label: 'Save' });
});
