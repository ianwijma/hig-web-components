import { css } from 'lit';

const styles = css`
  :host {
    border: var(--glass-width-separator) solid var(--glass-color-separator);
    outline-width: var(--glass-width-focus-ring);
  }
  .bad {
    border: 1px solid var(--glass-color-separator);
    outline-width: 2px;
  }
`;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  static styles = styles;
}
