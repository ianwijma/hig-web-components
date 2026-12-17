// Props of the Vue wrappers in a real browser (G26 B1, B2, B3, B12): attributes, properties, fall-through, `el`.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

test('B1: a setting is an attribute, also when mounted before define()', async () => {
  await h.mount('Props');
  const before = await h.page.evaluate(() => {
    const el = document.querySelector('#sw')!;
    return { motion: el.getAttribute('motion'), size: el.getAttribute('control-size'), upgraded: customElements.get('glass-switch') !== undefined };
  });
  expect(before).toEqual({ motion: 'none', size: 'large', upgraded: false });

  await h.define();
  const after = await h.page.evaluate(() => {
    const el = document.querySelector('#sw')!;
    return {
      motion: el.getAttribute('motion'),
      size: el.getAttribute('control-size'),
      ownMotion: Object.hasOwn(el, 'motion'),
      ownSize: Object.hasOwn(el, 'controlSize'),
      upgraded: el.matches(':defined'),
    };
  });
  expect(after).toEqual({ motion: 'none', size: 'large', ownMotion: false, ownSize: false, upgraded: true });
});

test('B2: disabled true to false removes the attribute, and false is never written as a string', async () => {
  await h.mount('Props', {}, true);
  const attribute = () => h.page.evaluate(() => document.querySelector('#sw')!.getAttribute('disabled'));
  expect(await attribute()).toBeNull();
  await h.page.evaluate(() => (window.vueFixture.state.disabled = true));
  await h.settle();
  expect(await attribute()).toBe('');
  await h.page.evaluate(() => (window.vueFixture.state.disabled = false));
  await h.settle();
  expect(await attribute()).toBeNull();
  expect(await h.page.evaluate(() => (document.querySelector('#sw') as HTMLInputElement).disabled)).toBe(false);
});

test('B2: a boolean prop that is false is no attribute before define() ("false" would still switch it on)', async () => {
  await h.mount('Props');
  const attribute = () => h.page.evaluate(() => document.querySelector('#btn')!.getAttribute('loading'));
  expect(await attribute()).toBeNull();
  await h.page.evaluate(() => (window.vueFixture.state.loading = true));
  await h.settle();
  expect(await attribute()).toBe('');
  await h.page.evaluate(() => (window.vueFixture.state.loading = false));
  await h.settle();
  expect(await attribute()).toBeNull();
  await h.define();
  expect(await h.page.evaluate(() => (document.querySelector('#btn') as HTMLElement & { loading: boolean }).loading)).toBe(false);
});

test('B3: the tabler icon object is a property, also when mounted before define()', async () => {
  // Set after mount, element not defined: Vue writes an own property that Lit picks up on upgrade.
  await h.mount('Props');
  await h.page.evaluate(() => (window.vueFixture.state.icon = window.vueFixture.icon));
  await h.settle();
  expect(await h.page.evaluate(() => document.querySelector('#icon')!.hasAttribute('icon'))).toBe(false);
  await h.define();
  const drawn = () =>
    h.page.evaluate(() => {
      const el = document.querySelector('#icon') as HTMLElement & { icon?: { name: string } };
      return { name: el.icon?.name, paths: el.shadowRoot?.querySelectorAll('path').length };
    });
  expect(await drawn()).toEqual({ name: 'shopping-cart', paths: 4 });
});

test('B3: the icon is a property when mounted after define() too', async () => {
  await h.mount('Props', { icon: undefined }, true);
  await h.page.evaluate(() => (window.vueFixture.state.icon = window.vueFixture.icon));
  await h.settle();
  expect(await h.page.evaluate(() => (document.querySelector('#icon') as HTMLElement & { icon?: { name: string } }).icon?.name)).toBe('shopping-cart');
  expect(await h.page.evaluate(() => document.querySelector('#icon')!.hasAttribute('icon'))).toBe(false);
});

test('B12: class, style and other attributes reach the element, and the component exposes `el`', async () => {
  await h.mount('Props', {}, true);
  const result = await h.page.evaluate(() => {
    const el = document.querySelector('#sw') as HTMLElement;
    return {
      className: el.className,
      margin: el.style.marginLeft,
      note: el.getAttribute('data-note'),
      exposed: (globalThis as unknown as { exposedEl: unknown }).exposedEl === el,
      isElement: (globalThis as unknown as { exposedEl: unknown }).exposedEl instanceof HTMLElement,
    };
  });
  expect(result.className).toContain('extra');
  expect(result.margin).toBe('3px');
  expect(result.note).toBe('hello');
  expect(result.exposed).toBe(true);
  expect(result.isElement).toBe(true);
  expect(h.messages).toEqual([]);
});
