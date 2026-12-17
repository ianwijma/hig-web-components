// A server-rendered page hydrated in the browser (G26 B13): no mismatch warning, and the client then applies the
// properties the server left out (model, icon). Development Vue with mismatch details, and a `class` and a `style`
// on every wrapper: the elements write their own `style` once upgraded, which must not count as a mismatch, also
// when the wrappers register them in the middle of hydrating.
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
    '<form><glass-switch name="wifi" disabled motion="none" gestures="off" class="extra" style="margin-left:3px;"></glass-switch><glass-tabler-icon class="extra" style="color:red;"></glass-tabler-icon><glass-button name="action" value="save" class="extra" style="margin-left:3px;">Save</glass-button><glass-backdrop></glass-backdrop></form>',
  );
});

// Vue does not warn when a `^attr` differs, so compare the host's attributes for the props passed by hand.
const PROP_ATTRIBUTES = ['name', 'disabled', 'motion', 'gestures'];
const serverAttributes = (markup: string) =>
  Object.fromEntries(
    PROP_ATTRIBUTES.map((name) => {
      const match = new RegExp(`<glass-switch[^>]*?\\s${name}(?:="([^"]*)"|[\\s>])`).exec(markup);
      return [name, match ? (match[1] ?? '') : null];
    }),
  );

async function hostAttributes() {
  return h.page.evaluate((names) => {
    const sw = document.querySelector('glass-switch')!;
    return Object.fromEntries(names.map((name) => [name, sw.hasAttribute(name) ? sw.getAttribute(name) : null]));
  }, PROP_ATTRIBUTES);
}

async function applied() {
  return h.page.evaluate(() => {
    const sw = document.querySelector('glass-switch') as HTMLInputElement;
    const icon = document.querySelector('glass-tabler-icon') as HTMLElement & { icon?: { name: string } };
    return {
      checked: sw.checked,
      motion: sw.getAttribute('motion'),
      icon: icon.icon?.name,
      label: document.querySelector('glass-button')!.textContent,
      // An object for a prop with an attribute is set as a property, and the server left the attribute out.
      gradient: JSON.parse(JSON.stringify((document.querySelector('glass-backdrop') as HTMLElement & { gradient: unknown }).gradient)),
      gradientAttribute: document.querySelector('glass-backdrop')!.getAttribute('gradient'),
    };
  });
}

test('B13: the app defined the elements first: no mismatch warning, model and icon applied', async () => {
  await h.page.evaluate(() => window.vueFixture.defineApp());
  await h.page.evaluate((markup) => window.vueFixture.hydrate(markup), html);
  await h.settle();
  expect(h.messages).toEqual([]);
  expect(await applied()).toEqual({ checked: true, motion: 'none', icon: 'shopping-cart', label: 'Save', gradient: { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] }, gradientAttribute: null });
  expect(await hostAttributes()).toEqual(serverAttributes(html));
});

test('B13: the wrappers register the elements while hydrating: no mismatch warning, model and icon applied', async () => {
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-switch'))).toBe(false);
  await h.page.evaluate((markup) => window.vueFixture.hydrate(markup), html);
  await h.settle();
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-switch'))).toBe(true);
  expect(h.messages).toEqual([]);
  expect(await applied()).toEqual({ checked: true, motion: 'none', icon: 'shopping-cart', label: 'Save', gradient: { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] }, gradientAttribute: null });
  expect(await hostAttributes()).toEqual(serverAttributes(html));
});

// Proves: the server markup has no tab stop, hydration warns nothing, and the overflowing view has its tab stop after it.
// Does not prove the timing (that the tab stop waits for the first frame): Vue hydrates before the first report.
test('S04 W-4: an overflowing scroll view hydrates with no warning and has its tab stop afterwards', async () => {
  const scrollHtml = await ((await import(await serverBundle('./hydrate-scroll-ssr-entry.ts'))) as typeof import('./hydrate-scroll-ssr-entry')).html();
  expect(scrollHtml).toContain('<glass-scroll-view');
  expect(scrollHtml).toContain('<glass-separator inset="leading"></glass-separator>');
  expect(scrollHtml).not.toContain('tabindex');
  await h.page.evaluate((markup) => window.vueFixture.hydrateScroll(markup), scrollHtml);
  await h.settle();
  expect(h.messages).toEqual([]);
  // Measured after hydration (12 rows of 30px in 100px): the element adds the attribute itself.
  await h.page.waitForFunction(() => document.getElementById('sv')!.getAttribute('tabindex') === '0');
  expect(h.messages).toEqual([]);
  expect(await h.page.evaluate(() => window.vueFixture.registered('glass-scroll-view'))).toBe(true);
});

test('B13: the attributes of the props passed are the ones the server wrote', () => {
  expect(serverAttributes(html)).toEqual({ name: 'wifi', disabled: '', motion: 'none', gestures: 'off' });
});
