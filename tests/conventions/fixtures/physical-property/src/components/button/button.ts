import { css, html } from 'lit';

const styles = css`
  .bad {
    margin-left: var(--glass-space-1);
    padding-right: var(--glass-space-1);
    border-top-width: var(--glass-width-separator);
    border-bottom-left-radius: var(--glass-radius-s);
    left: 0;
    top: 0;
    text-align: left;
    float: right;
    clear: left;
  }
  .ok {
    margin-inline-start: var(--glass-space-1);
    padding-block-end: var(--glass-space-1);
    border-start-start-radius: var(--glass-radius-s);
    inset-inline-start: 0;
    text-align: center;
    text-align: start;
    float: inline-start;
    transform-origin: left top;
    margin: 0;
  }
  .left:hover {
    color: var(--glass-color-label);
  }
  .allowed {
    /* glass-allow-value: the arrow is drawn on the physical left edge */
    left: 0;
  }
  .allowed-same {
    right: 0; /* glass-allow-value: mirrored by the asset */
  }
  .four-bad {
    background-position: left center;
    background-position-x: right;
    padding: 0 var(--glass-space-1) 0 0;
    inset: 0 auto 0 0;
    border-radius: var(--glass-radius-s) 0 0 var(--glass-radius-s);
  }
  .four-ok {
    background-position: center;
    padding: 0 var(--glass-space-1) 0 var(--glass-space-1);
    margin: 0 auto 0 auto;
    padding: 0 var(--glass-space-1);
    border-radius: var(--glass-radius-s) var(--glass-radius-s) 0 0;
  }
`;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
  static styles = styles;
  render() {
    return html`<span style="padding: 0 var(--glass-space-1) 0 0; margin-inline-start: 0"></span>`;
  }
}
