import { css, html } from 'lit';

const styles = css`
  :host {
    padding: 12px;
    font-size: 17px;
    font-weight: 600;
    border-radius: 0;
    margin: calc(var(--glass-space-content) * 2);
  }
`;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  static styles = styles;
  render() {
    return html`<span style="height: 44px"></span>`;
  }
}
