import { LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';

class Controller {
  constructor(readonly host: object) {}
  motion = 1;
}

export class GlassButton extends LitElement {
  static readonly tagName = 'glass-button';
  // Fine: static, private, reactive (the setting itself) and other names.
  static motion = { press: 1 };
  readonly #motion = new Controller(this);
  @property() accessor renderer: string | undefined;
  readonly press = new Controller(this);
  // Not fine: a public name that is a setting.
  readonly motion = new Controller(this);
  accessor platform = 'auto';
  get focusRing(): number {
    return this.#motion.motion;
  }
}

export class GlassChip extends LitElement {
  static readonly tagName = 'glass-chip';
  // Not fine: `@state` is internal, it is not the setting, so it shadows it.
  @state() accessor motion = 'full';
}
