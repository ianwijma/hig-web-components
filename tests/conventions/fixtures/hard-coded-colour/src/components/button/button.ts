import { css } from 'lit';

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  static styles = css`
    :host {
      color: #0a84ff;
      background: rgba(0, 0, 0, 0.5);
      border-color: var(--glass-color-separator);
    }
  `;
}
