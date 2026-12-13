/**
 * @fires glass-a -
 * @event glass-b
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(): void {
    this.dispatchEvent(new CustomEvent('glass-a'));
  }
}
