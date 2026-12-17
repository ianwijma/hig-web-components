// define() registers the parts an element is made of, parts first (G26-e). Runs in plain Bun with a fake registry.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { define, type GlassElementClass } from '../../packages/core/src/define';

const registry = new Map<string, unknown>();
const order: string[] = [];
const original = (globalThis as { customElements?: unknown }).customElements;

beforeEach(() => {
  registry.clear();
  order.length = 0;
  (globalThis as { customElements?: unknown }).customElements = {
    get: (tag: string) => registry.get(tag),
    define: (tag: string, ctor: unknown) => {
      order.push(tag);
      registry.set(tag, ctor);
    },
  };
});
afterEach(() => {
  (globalThis as { customElements?: unknown }).customElements = original;
});

function element(tagName: string, dependencies?: GlassElementClass[]): GlassElementClass {
  const cls = class {} as unknown as GlassElementClass & { dependencies?: GlassElementClass[] };
  Object.defineProperty(cls, 'tagName', { value: tagName });
  if (dependencies) cls.dependencies = dependencies;
  return cls;
}

test('registers the parts first, then the element', () => {
  const surface = element('glass-surface');
  const spinner = element('glass-spinner');
  define(element('glass-button', [surface, spinner]));
  expect(order).toEqual(['glass-surface', 'glass-spinner', 'glass-button']);
});

test('follows parts of parts, and registers a shared part once', () => {
  const surface = element('glass-surface');
  const card = element('glass-card', [surface]);
  const button = element('glass-button', [surface]);
  define(card, button);
  expect(order).toEqual(['glass-surface', 'glass-card', 'glass-button']);
});

test('is safe to call twice and when the app registered a part already', () => {
  const surface = element('glass-surface');
  const sw = element('glass-switch', [surface]);
  define(surface);
  define(sw);
  define(sw);
  expect(order).toEqual(['glass-surface', 'glass-switch']);
});

test('is safe with a cycle', () => {
  const a = element('glass-a');
  const b = element('glass-b', [a]);
  (a as unknown as { dependencies: GlassElementClass[] }).dependencies = [b];
  define(a);
  expect(order.sort()).toEqual(['glass-a', 'glass-b']);
});

test('accepts a lazy `static get dependencies()`, also for a pair that needs each other', () => {
  const makeGetter = (tagName: string, other: () => GlassElementClass): GlassElementClass => {
    const cls = class {
      static get dependencies() {
        return [other()];
      }
    } as unknown as GlassElementClass;
    Object.defineProperty(cls, 'tagName', { value: tagName });
    return cls;
  };
  const a: GlassElementClass = makeGetter('glass-a', () => b);
  const b: GlassElementClass = makeGetter('glass-b', () => a);
  define(a);
  expect(order.sort()).toEqual(['glass-a', 'glass-b']);
});

test('a subclass inherits the parts of its parent', () => {
  const surface = element('glass-surface');
  const parent = element('glass-parent', [surface]);
  const child = class extends (parent as unknown as new () => object) {} as unknown as GlassElementClass;
  Object.defineProperty(child, 'tagName', { value: 'glass-child' });
  define(child);
  expect(order).toEqual(['glass-surface', 'glass-child']);
});
