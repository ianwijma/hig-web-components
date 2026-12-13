import { css, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { define } from '../../define';

declare const maybe: (() => void) | undefined;
function setup(): number {
  return 1;
}

// Allowed: none of these are reported.
export const ok1 = Symbol('a');
export const ok2 = Symbol.for('b');
export const ok3 = Object.freeze({ a: 1 });
export const ok4 = css`a{${unsafeCSS('x')}}`;
export const ok5 = unsafeCSS('x');

// Reported, one each.
export const v1 = setup();
maybe?.();
if (ok1) {
  setup();
}
try {
  setup();
} catch {
  // ignored
}
for (const _item of [1]) setup();
switch (1) {
  case 1:
    setup();
}
export const v7 = new Map();
export const v8 = css`a{${setup()}}`;
await Promise.resolve();
export default setup();

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  // Reported: static field, static block, computed key.
  static field = setup();
  static {
    setup();
  }
  static {
    define(GlassButton);
  }
  static [setup()] = 1;
  // Fine: decorators, instance fields, methods.
  @property() label = 'x';
  instance = setup();
  method(): number {
    return setup();
  }
}
