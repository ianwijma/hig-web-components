import { html } from 'lit';

class GlassSurface extends HTMLElement {}

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  static dependencies = [GlassSurface];

  render() {
    return html`<glass-surface></glass-surface>`;
  }
}
