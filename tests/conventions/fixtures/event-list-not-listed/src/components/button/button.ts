/**
 * @fires glass-a - Documented but not in the list.
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(): void {
    this.dispatchEvent(new CustomEvent('glass-a'));
  }
}
