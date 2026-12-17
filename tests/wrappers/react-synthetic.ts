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

// A text field like the one the library will have: a native <input> in its shadow root. The browser fires
// the native \`input\` event itself (composed, so it reaches the host), outside any script. \`value\` is a
// property without an attribute and \`defaultValue\` is the \`value\` attribute (the pair the model reads as the
// form value). \`writes\` records what is assigned to \`value\`, which is how a wrapper that reverts and then
// sets again shows up.
export class GlassTestField extends Base {
  static tagName = 'glass-test-field';
  static formAssociated = true;
  static observedAttributes = ['value'];
  writes = [];
  constructor() {
    super();
    this.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<input>';
  }
  get #input() { return this.shadowRoot.querySelector('input'); }
  get value() { return this.#input.value; }
  set value(v) { this.writes.push(v); this.#input.value = v; }
  get defaultValue() { return this.getAttribute('value') ?? ''; }
  set defaultValue(v) { this.setAttribute('value', v); }
  attributeChangedCallback(name, _old, value) { if (name === 'value' && !this.#input.matches(':focus')) this.#input.defaultValue = value ?? ''; }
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

const field: ComponentModel = {
  tag: 'glass-test-field',
  className: 'GlassTestField',
  importPath: 'virtual:test-element',
  module: 'test',
  description: 'A text field: a form value that fires `input`.',
  summary: '',
  properties: [
    { name: 'defaultValue', attribute: 'value', type: t('string'), default: "''", description: 'The value attribute.', readonly: false, reflects: false, inheritedFrom: null },
    { name: 'value', attribute: null, type: t('string'), default: "''", description: 'The live value.', readonly: false, reflects: false, inheritedFrom: null },
  ],
  attributeOnly: [],
  events: [],
  slots: [],
  methods: [],
  form: { associated: true, value: { property: 'value', defaultProperty: 'defaultValue', attribute: 'value', type: t('string'), kind: 'value' }, firesInput: true, firesChange: true, firesInvalid: false },
};
export const syntheticModel: WrapperModel = { packageName: 'virtual:test-element', components: [component, field], problems: [] };

/** The generated wrapper module, its import of the runtime made absolute (it has no folder of its own). */
export async function wrapperSource(): Promise<string> {
  const [file] = await generator.generate(syntheticModel);
  return file!.contents.replace("from './runtime.js'", `from '${resolve(root, 'packages/react/src/runtime')}'`);
}
