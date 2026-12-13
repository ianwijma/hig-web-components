export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  send(name: string): void {
    this.dispatchEvent(new CustomEvent(name));
    this.dispatchEvent(new CustomEvent(`glass-${name}`));
  }
}
