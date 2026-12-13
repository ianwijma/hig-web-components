/**
 * @fires glass-reasonless
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(): void {
    this.dispatchEvent(new CustomEvent('glass-missing'));
    this.dispatchEvent(new CustomEvent('glass-reasonless'));
  }
}
