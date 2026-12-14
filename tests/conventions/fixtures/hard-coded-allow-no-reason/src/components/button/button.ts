import { css } from 'lit';

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  static styles = css`
    :host {
      /* glass-allow-value: */
      outline-offset: 2px;
      /* glass-allow-value: hairline stays one device pixel */
      border-width: 1px;
      margin: 3px; /* glass-allow-value: optical nudge */
    }
  `;
}
