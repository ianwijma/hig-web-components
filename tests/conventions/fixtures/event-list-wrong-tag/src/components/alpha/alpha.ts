/**
 * @fires glass-x - Belongs to alpha, but the list says beta.
 */
export class GlassAlpha extends HTMLElement {
  static tagName = 'glass-alpha';

  send(): void {
    this.dispatchEvent(new CustomEvent('glass-x'));
  }
}
