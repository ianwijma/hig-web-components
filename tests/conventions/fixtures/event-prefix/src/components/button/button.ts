export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(): void {
    this.dispatchEvent(new CustomEvent('selected'));
    this.dispatchEvent(new CustomEvent('change'));
  }
}
