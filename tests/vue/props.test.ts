// Props of the Vue wrappers in a real browser (G26 B1, B2, B3, B12): attributes, properties, fall-through, `el`.
// The wrappers register their elements when they are mounted, so every element here is upgraded at creation.
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

const settings = () =>
  h.page.evaluate(() => {
    const el = document.querySelector('#sw')!;
    return {
      motion: el.getAttribute('motion'),
      size: el.getAttribute('control-size'),
      platform: el.getAttribute('platform'),
      // `defaultChecked` and `defaultValue` are the attributes `checked` and `value`. With plain keys Vue would
      // write the live properties of those names instead, and no attribute.
      checkedAttribute: el.getAttribute('checked'),
      valueAttribute: el.getAttribute('value'),
      ownMotion: Object.hasOwn(el, 'motion'),
      ownSize: Object.hasOwn(el, 'controlSize'),
      ownPlatform: Object.hasOwn(el, 'platform'),
      upgraded: el.matches(':defined'),
    };
  });

// The element has properties of the same name as some attributes (`checked`, `value`). A plain Vue key on an
// upgraded element sets the property, which is the live state and not the default. So the wrapper forces attributes.
test('B1: a setting is an attribute and not a property, also when a property has the same name', async () => {
  await h.mount('Props');
  expect(await settings()).toEqual({
    motion: 'none',
    size: 'large',
    platform: 'ios',
    checkedAttribute: '',
    valueAttribute: 'yes',
    ownMotion: false,
    ownSize: false,
    ownPlatform: false,
    upgraded: true,
  });
});

test('B1: the same before the element is defined, and after it is upgraded', async () => {
  await h.page.evaluate(() => {
    window.vueFixture.hold();
    window.vueFixture.mount('Props');
  });
  expect(await settings()).toMatchObject({ motion: 'none', size: 'large', platform: 'ios', upgraded: false });
  await h.page.evaluate(() => window.vueFixture.release());
  await h.settle();
  expect(await settings()).toEqual({
    motion: 'none',
    size: 'large',
    platform: 'ios',
    checkedAttribute: '',
    valueAttribute: 'yes',
    ownMotion: false,
    ownSize: false,
    ownPlatform: false,
    upgraded: true,
  });
});

test('gestures: false writes off, true and an empty value write a present attribute, the strings go through', async () => {
  await h.mount('Props');
  const attribute = () => h.page.evaluate(() => document.querySelector('#sw')!.getAttribute('gestures'));
  expect(await attribute()).toBeNull();
  for (const [value, expected] of [[false, 'off'], [true, ''], ['on', 'on'], ['off', 'off'], [undefined, null]] as const) {
    await h.page.evaluate((v) => (window.vueFixture.state.gestures = v), value);
    await h.settle();
    expect(await attribute()).toBe(expected);
  }
  expect(h.messages).toEqual([]);
});

test('B2: disabled true to false removes the attribute, and false is never written as a string', async () => {
  await h.mount('Props');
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

test('B2: a boolean prop that is false is no attribute ("false" would still switch it on)', async () => {
  await h.mount('Props');
  const attribute = () => h.page.evaluate(() => document.querySelector('#btn')!.getAttribute('loading'));
  expect(await attribute()).toBeNull();
  await h.page.evaluate(() => (window.vueFixture.state.loading = true));
  await h.settle();
  expect(await attribute()).toBe('');
  await h.page.evaluate(() => (window.vueFixture.state.loading = false));
  await h.settle();
  expect(await attribute()).toBeNull();
  expect(await h.page.evaluate(() => (document.querySelector('#btn') as HTMLElement & { loading: boolean }).loading)).toBe(false);
});

test('B3: the tabler icon object is a property, set when it appears and when it is mounted with it', async () => {
  await h.mount('Props');
  const icon = () =>
    h.page.evaluate(() => {
      const el = document.querySelector('#icon') as HTMLElement & { icon?: { name: string } };
      return { name: el.icon?.name, attribute: el.hasAttribute('icon'), paths: el.shadowRoot?.querySelectorAll('path').length };
    });
  expect(await icon()).toMatchObject({ name: undefined, attribute: false });
  await h.page.evaluate(() => (window.vueFixture.state.icon = window.vueFixture.icon));
  await h.settle();
  expect(await icon()).toEqual({ name: 'shopping-cart', attribute: false, paths: 4 });
});

test('B3: a property set while the element is not defined yet is picked up when it is upgraded', async () => {
  await h.page.evaluate(() => {
    window.vueFixture.hold();
    window.vueFixture.mount('Props', { icon: window.vueFixture.icon });
  });
  // Not defined: Vue wrote a plain own property on the bare element, and it drew nothing.
  const before = await h.page.evaluate(() => {
    const el = document.querySelector('#icon') as HTMLElement & { icon?: { name: string } };
    return { defined: el.matches(':defined'), own: Object.hasOwn(el, 'icon'), name: el.icon?.name, shadow: el.shadowRoot !== null };
  });
  expect(before).toEqual({ defined: false, own: true, name: 'shopping-cart', shadow: false });
  await h.page.evaluate(() => window.vueFixture.release());
  await h.settle();
  const after = await h.page.evaluate(() => {
    const el = document.querySelector('#icon') as HTMLElement & { icon?: { name: string } };
    return { defined: el.matches(':defined'), own: Object.hasOwn(el, 'icon'), name: el.icon?.name, paths: el.shadowRoot?.querySelectorAll('path').length, attribute: el.hasAttribute('icon') };
  });
  expect(after).toEqual({ defined: true, own: false, name: 'shopping-cart', paths: 4, attribute: false });
  expect(h.messages).toEqual([]);
});

const GRADIENT = { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] };
const GRADIENT_2 = { type: 'radial', stops: [[0, 'white'], [1, 'black']] };

/** What the backdrop element holds: its `gradient` property (as JSON, so a Vue proxy does not matter) and attribute. */
const gradient = () =>
  h.page.evaluate(() => {
    const el = document.querySelector('#backdrop') as HTMLElement & { gradient: unknown };
    return { property: JSON.parse(JSON.stringify(el.gradient ?? null)), attribute: el.getAttribute('gradient') };
  });
const setGradient = async (value: unknown) => {
  await h.page.evaluate((v) => (window.vueFixture.state.gradient = v), value);
  await h.settle();
};

test('B3: an object for a prop that also has an attribute is a property (no "[object Object]"), through change and removal', async () => {
  await h.mount('Props');
  expect(await gradient()).toEqual({ property: null, attribute: null });
  await setGradient(GRADIENT);
  expect(await gradient()).toEqual({ property: GRADIENT, attribute: null });
  await setGradient(GRADIENT_2);
  expect(await gradient()).toEqual({ property: GRADIENT_2, attribute: null });
  await setGradient(undefined);
  expect(await gradient()).toEqual({ property: null, attribute: null });
  await setGradient(GRADIENT);
  await setGradient(null);
  expect(await gradient()).toEqual({ property: null, attribute: null });
  expect(h.messages).toEqual([]);
});

test('B3: the same prop switches between a text (attribute) and an object (property) and cleans up after itself', async () => {
  await h.mount('Props');
  await setGradient(JSON.stringify(GRADIENT));
  expect(await gradient()).toEqual({ property: GRADIENT, attribute: JSON.stringify(GRADIENT) });
  await setGradient(GRADIENT_2);
  expect(await gradient()).toEqual({ property: GRADIENT_2, attribute: null });
  await setGradient(JSON.stringify(GRADIENT));
  expect(await gradient()).toEqual({ property: GRADIENT, attribute: JSON.stringify(GRADIENT) });
  await setGradient(undefined);
  expect(await gradient()).toEqual({ property: null, attribute: null });
  expect(h.messages).toEqual([]);
});

test('B3: an object given at mount, also before the element is defined', async () => {
  await h.page.evaluate((g) => {
    window.vueFixture.hold();
    window.vueFixture.mount('Props', { gradient: g });
  }, GRADIENT);
  expect((await gradient()).attribute).toBeNull();
  await h.page.evaluate(() => window.vueFixture.release());
  await h.settle();
  expect(await gradient()).toEqual({ property: GRADIENT, attribute: null });
  expect(h.messages).toEqual([]);
});

test('B12: class, style and other attributes reach the element, and the component exposes `el`', async () => {
  await h.mount('Props');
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
