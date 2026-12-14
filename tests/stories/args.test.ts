import { expect, test } from 'bun:test';
import { resolveArgs, type Manifest } from '../../stories/args';

// Shaped like the real manifest: no `attribute` on the fields (the analyzer does not read the
// decorators), but an `attributes` list from the `@attr` tags.
const manifest: Manifest = {
  modules: [
    {
      declarations: [
        {
          tagName: 'glass-demo',
          attributes: [{ name: 'control-size' }, { name: 'label' }, { name: 'disabled' }],
          members: [
            { kind: 'field', name: 'controlSize' },
            { kind: 'field', name: 'label' },
            { kind: 'field', name: 'disabled' },
            { kind: 'field', name: 'items' },
            { kind: 'field', name: 'sized', attribute: 'size-step' },
          ],
        },
      ],
    },
  ],
};

test('a camelCase arg becomes the real attribute', () => {
  const { attributes } = resolveArgs(manifest, 'glass-demo', { controlSize: 'large' });
  expect(attributes).toEqual({ 'control-size': 'large' });
});

test('a member attribute wins over the name', () => {
  expect(resolveArgs(manifest, 'glass-demo', { sized: 'x' }).attributes).toEqual({ 'size-step': 'x' });
});

test('a member without an attribute is set as property', () => {
  const result = resolveArgs(manifest, 'glass-demo', { items: [1, 2] });
  expect(result.properties).toEqual({ items: [1, 2] });
  expect(result.attributes).toEqual({});
});

test('plain names, booleans and empty values', () => {
  const result = resolveArgs(manifest, 'glass-demo', { label: 'Hi', disabled: true, controlSize: undefined, other: null });
  expect(result.attributes).toEqual({ label: 'Hi', disabled: true });
});

test('without a manifest the name is the attribute', () => {
  expect(resolveArgs(undefined, 'glass-demo', { label: 'Hi' }).attributes).toEqual({ label: 'Hi' });
});
