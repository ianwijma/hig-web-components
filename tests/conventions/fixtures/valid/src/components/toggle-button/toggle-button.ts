import { LitElement } from 'lit';
import { FocusMixin, HoverMixin } from '../../bases/focus-mixin';

// Calls in the extends clause (mixins) are allowed, also nested ones.
export class GlassToggleButton extends FocusMixin(HoverMixin(LitElement)) {
  static tagName = 'glass-toggle-button';
}
