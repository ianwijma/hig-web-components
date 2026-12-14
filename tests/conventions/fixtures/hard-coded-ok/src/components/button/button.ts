import { css, svg } from 'lit';

export const a = css`
  :host {
    border-radius: 50%;
  }
  .x {
    border-radius: 50% 10%;
  }
  #face {
    color: var(--glass-color-label);
  }
  :host #fade {
    opacity: 1;
  }
  #add,
  #bad {
    margin: 0;
  }
  .y {
    clip-path: url(#add);
  }
`;
export const b = svg`<use href="#add"></use>`;
export const c = css`
  .z {
    --_s: var(--glass-font-body-size);
    font-size: var(--_s);
    line-height: 1;
  }
`;
export const d = svg`<path d="M5q-.5 2q1 1 2 2" points="1px 2px" viewBox="0 0 5q 5q" transform="translate(5q)"></path>`;

export const e = css`
  :host {
    border: var(--glass-width-separator) solid var(--glass-color-separator);
    outline-width: var(--glass-width-focus-ring);
  }
`;

export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';
}
