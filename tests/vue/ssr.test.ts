// Server rendering of the Vue wrappers (G26 S1): the entry loads with no DOM, and renderToString writes plain
// attributes and light-DOM children. Properties (model, icon) are left to the client.
import { beforeAll, expect, test } from 'bun:test';
import { serverBundle } from './bundle';

type Entry = typeof import('./ssr-entry');
let entry: Entry;

beforeAll(async () => {
  expect(typeof document).toBe('undefined');
  expect(typeof window).toBe('undefined');
  // The import is the test: it must not throw without a DOM.
  entry = (await import(await serverBundle('./ssr-entry.ts'))) as Entry;
}, 120_000);

test('the wrapper entry loads with no DOM and exports the components', () => {
  expect(entry.GlassSwitch).toBeDefined();
  expect(entry.GlassButton).toBeDefined();
  expect(entry.GlassTablerIcon).toBeDefined();
});

test('a switch renders its attributes: model value left out, motion and disabled written, false left out', async () => {
  const html = await entry.render(entry.GlassSwitch, { modelValue: true, name: 'wifi', motion: 'none', disabled: true, required: false });
  expect(html).toBe('<glass-switch name="wifi" disabled motion="none"></glass-switch>');
});

test('a button renders its default slot as light DOM children', async () => {
  const html = await entry.render(entry.GlassButton, { name: 'action', value: 'save' }, 'Save');
  expect(html).toBe('<glass-button name="action" value="save">Save</glass-button>');
});

test('a tabler icon renders without its icon property', async () => {
  const html = await entry.render(entry.GlassTablerIcon, { icon: { name: 'x', filled: false, nodes: [] } });
  expect(html).toBe('<glass-tabler-icon></glass-tabler-icon>');
});
