function register(): void {}

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}

customElements.define('glass-button', GlassButton);
register();
