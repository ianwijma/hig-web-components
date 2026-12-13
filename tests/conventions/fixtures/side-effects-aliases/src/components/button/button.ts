import { customElement as register } from 'lit/decorators.js';
import * as decorators from 'lit/decorators.js';

// Two decorator violations: a renamed import and a namespace import.
@register('glass-button')
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}

@decorators.customElement('glass-other')
export class Other extends HTMLElement {}

const registry = customElements;
const { define: def } = window.customElements;

// Each of these six is a top-level define with a non-glass tag.
registry.define('x-a', GlassButton);
def('x-b', GlassButton);
globalThis.customElements.define('x-c', GlassButton);
self.customElements?.define('x-d', GlassButton);
customElements['define']('x-e', GlassButton);
const { define } = customElements;
define('x-h', GlassButton);

export class Holder {
  static done = customElements.define('x-f', GlassButton);
}

// Inside a function: only the tag prefix is wrong.
export function later(): void {
  registry.define('x-g', GlassButton);
}
