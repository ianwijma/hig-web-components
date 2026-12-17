import { html } from 'lit';

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  render() {
    return html`<glass-surface></glass-surface><glass-surface></glass-surface>`;
  }
}
