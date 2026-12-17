// A test-only element and the wrapper the React generator makes for it from a synthetic model (G25). The
// element fires custom events, which no pilot component does yet. The source of both is served to the browser
// bundle (a Vite plugin) and to the server render (a Bun plugin) as the modules `virtual:test-element` and
// `virtual:test-wrapper`, so both sides run the same generated code.
import { resolve } from 'node:path';
import type { ComponentModel, WrapperModel } from '../../scripts/wrappers/model';
import { generator } from '../../scripts/wrappers/react';

const root = resolve(import.meta.dir, '../..');
const t = (text: string) => ({ text, imports: [] });

export const ELEMENT_SOURCE = `
const Base = globalThis.HTMLElement ?? class {};
export class GlassTestEvents extends Base {
  static tagName = 'glass-test-events';
  static observedAttributes = ['level'];
  level = 0;
  attributeChangedCallback(name, _old, value) { if (name === 'level') this.level = Number(value); }
  fire(name, detail) { this.dispatchEvent(new CustomEvent(name, { detail })); }
}
`;

const component: ComponentModel = {
  tag: 'glass-test-events',
  className: 'GlassTestEvents',
  importPath: 'virtual:test-element',
  module: 'test',
  description: 'Fires custom events when `fire()` is called.',
  summary: '',
  properties: [
    { name: 'level', attribute: 'level', type: t('number'), default: '0', description: 'A number.', readonly: false, reflects: false, inheritedFrom: null },
  ],
  attributeOnly: [],
  events: [
    { name: 'glass-foo', kind: 'custom', type: t('CustomEvent<number>'), detail: t('number'), bubbles: null, description: 'Foo.', inheritedFrom: null },
    { name: 'glass-bar-baz', kind: 'custom', type: t('CustomEvent<{ a: number }>'), detail: t('{ a: number }'), bubbles: null, description: 'Bar baz.', inheritedFrom: null },
    { name: 'click', kind: 'native', type: t('Event'), detail: null, bubbles: null, description: '', inheritedFrom: null },
  ],
  slots: [],
  methods: [],
  form: null,
};
export const syntheticModel: WrapperModel = { packageName: 'virtual:test-element', components: [component], problems: [] };

/** The generated wrapper module, its import of the runtime made absolute (it has no folder of its own). */
export async function wrapperSource(): Promise<string> {
  const [file] = await generator.generate(syntheticModel);
  return file!.contents.replace("from './runtime'", `from '${resolve(root, 'packages/react/src/runtime')}'`);
}
